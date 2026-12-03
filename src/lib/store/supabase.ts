import { createClient } from "@supabase/supabase-js";
import type { SupabaseSettings } from "../config";
import type { NewScreenshot, PushSubscriptionRecord, ScreenshotRow, Store } from "./types";

/**
 * 本番用の保存先。表は Postgres（supabase/migrations）、画像は Storage の非公開バケットに置く。
 * サーバーからだけ、Secret key で読み書きする（ブラウザには鍵を渡さない）。
 */
/**
 * 名前はすべて skshot_ / skshot- 付き。
 * 同じ Supabase プロジェクトに別のアプリ（Zicci など）が同居しても、表や画像置き場がぶつからないように。
 */
export const TABLE = "skshot_screenshots";
export const SUBSCRIPTIONS = "skshot_push_subscriptions";
export const BUCKET = "skshot-screenshots";

type Row = {
  id: string;
  mime: string;
  size: number;
  memo: string;
  created_at: string;
  remind_at: string | null;
  reminded_at: string | null;
  deleted_at: string | null;
  text: string;
  summary: string;
  analyzed_at: string | null;
};

const ms = (v: string | null) => (v === null ? null : Date.parse(v));
const iso = (v: number | null) => (v === null ? null : new Date(v).toISOString());
const toRow = (r: Row): ScreenshotRow => ({
  id: r.id,
  mime: r.mime,
  size: r.size,
  memo: r.memo,
  createdAt: Date.parse(r.created_at),
  remindAt: ms(r.remind_at),
  remindedAt: ms(r.reminded_at),
  deletedAt: ms(r.deleted_at),
  text: r.text ?? "",
  summary: r.summary ?? "",
  analyzedAt: ms(r.analyzed_at ?? null),
});

class StoreError extends Error {
  constructor(what: string, cause: { message: string } | null) {
    super(`${what}: ${cause?.message ?? "不明なエラー"}`);
  }
}

export function createSupabaseStore(settings: SupabaseSettings): Store {
  const db = createClient(settings.url, settings.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const table = () => db.from(TABLE);
  const COLS =
    "id, mime, size, memo, created_at, remind_at, reminded_at, deleted_at, text, summary, analyzed_at";

  async function one(id: string): Promise<ScreenshotRow | null> {
    const { data, error } = await table().select(COLS).eq("id", id).maybeSingle<Row>();
    if (error) throw new StoreError("読み込みに失敗しました", error);
    return data ? toRow(data) : null;
  }

  return {
    kind: "supabase",

    async list() {
      const { data, error } = await table()
        .select(COLS)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .returns<Row[]>();
      if (error) throw new StoreError("一覧の読み込みに失敗しました", error);
      return data.map(toRow);
    },

    get: one,

    async create(input: NewScreenshot) {
      const up = await db.storage.from(BUCKET).upload(input.id, input.bytes, {
        contentType: input.mime,
        upsert: false,
      });
      if (up.error) throw new StoreError("画像の保存に失敗しました", up.error);
      const { data, error } = await table()
        .insert({
          id: input.id,
          mime: input.mime,
          size: input.size,
          created_at: iso(input.createdAt),
        })
        .select(COLS)
        .single<Row>();
      if (error) {
        await db.storage.from(BUCKET).remove([input.id]);
        throw new StoreError("記録に失敗しました", error);
      }
      return toRow(data);
    },

    async update(id, patch) {
      const values: Record<string, unknown> = {};
      if (patch.memo !== undefined) values.memo = patch.memo;
      if (patch.remindAt !== undefined) {
        values.remind_at = iso(patch.remindAt);
        values.reminded_at = null;
      }
      if (patch.analysis !== undefined) {
        values.text = patch.analysis.text;
        values.summary = patch.analysis.summary;
        values.analyzed_at = new Date().toISOString();
      }
      if (Object.keys(values).length === 0) return one(id);
      const { data, error } = await table()
        .update(values)
        .eq("id", id)
        .select(COLS)
        .maybeSingle<Row>();
      if (error) throw new StoreError("更新に失敗しました", error);
      return data ? toRow(data) : null;
    },

    async setDeleted(id, deletedAt) {
      const { data, error } = await table()
        .update({ deleted_at: iso(deletedAt) })
        .eq("id", id)
        .select(COLS)
        .maybeSingle<Row>();
      if (error) throw new StoreError("削除に失敗しました", error);
      return data ? toRow(data) : null;
    },

    async readFile(id) {
      const { data, error } = await db.storage.from(BUCKET).download(id);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },

    async claimDueReminders(now) {
      // 「未通知」の条件つきで更新し、更新できた行だけを受け取る（二重に通知しない）
      const { data, error } = await table()
        .update({ reminded_at: iso(now) })
        .lte("remind_at", iso(now))
        .is("reminded_at", null)
        .is("deleted_at", null)
        .select(COLS)
        .returns<Row[]>();
      if (error) throw new StoreError("リマインドの確認に失敗しました", error);
      return data.map(toRow).sort((a, b) => a.remindAt! - b.remindAt!);
    },

    async purgeTrash(before) {
      const { data, error } = await table()
        .select("id")
        .not("deleted_at", "is", null)
        .lt("deleted_at", iso(before))
        .returns<{ id: string }[]>();
      if (error) throw new StoreError("ゴミ箱の確認に失敗しました", error);
      if (data.length === 0) return 0;
      const ids = data.map((r) => r.id);
      const rm = await db.storage.from(BUCKET).remove(ids);
      if (rm.error) throw new StoreError("画像の削除に失敗しました", rm.error);
      const del = await table().delete().in("id", ids);
      if (del.error) throw new StoreError("記録の削除に失敗しました", del.error);
      return ids.length;
    },

    async listSubscriptions() {
      const { data, error } = await db
        .from(SUBSCRIPTIONS)
        .select("endpoint, subscription")
        .returns<{ endpoint: string; subscription: unknown }[]>();
      if (error) throw new StoreError("通知先の読み込みに失敗しました", error);
      return data.map((r): PushSubscriptionRecord => ({
        endpoint: r.endpoint,
        json: JSON.stringify(r.subscription),
      }));
    },

    async saveSubscription(endpoint, json) {
      const { error } = await db
        .from(SUBSCRIPTIONS)
        .upsert({ endpoint, subscription: JSON.parse(json) }, { onConflict: "endpoint" });
      if (error) throw new StoreError("通知先の登録に失敗しました", error);
    },

    async deleteSubscription(endpoint) {
      await db.from(SUBSCRIPTIONS).delete().eq("endpoint", endpoint);
    },
  };
}

/** 表とバケットが用意できているかを確かめる（設定画面用）。問題がなければ null */
export async function checkSupabase(settings: SupabaseSettings): Promise<string | null> {
  try {
    const db = createClient(settings.url, settings.secretKey, { auth: { persistSession: false } });
    const t = await db.from(TABLE).select("id", { head: true, count: "exact" });
    if (t.error) {
      if (/does not exist|could not find/i.test(t.error.message))
        return `表（${TABLE}）がありません。supabase/migrations の SQL を SQL Editor で実行してください`;
      if (/api key|jwt|unauthorized/i.test(t.error.message))
        return "鍵が受け付けられません。SUPABASE_SECRET_KEY を確認してください";
      return t.error.message;
    }
    const cols = await db
      .from(TABLE)
      .select("text, summary, analyzed_at", { head: true, count: "exact" });
    if (cols.error)
      return "要約用の欄がありません。supabase/migrations/20261203000000_summary.sql を SQL Editor で実行してください";
    const b = await db.storage.getBucket(BUCKET);
    if (b.error)
      return `画像の保存場所（${BUCKET}）がありません。SQL を最後まで実行したか確認してください`;
    if (b.data.public)
      return `画像の保存場所（${BUCKET}）が公開になっています。非公開に戻してください`;
    return null;
  } catch (e) {
    return `Supabase に接続できません。SUPABASE_URL を確認してください（${e instanceof Error ? e.message : e}）`;
  }
}
