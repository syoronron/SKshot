import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { NewScreenshot, PushSubscriptionRecord, ScreenshotRow, Store } from "./types";

/**
 * 手元での開発用の保存先（Supabase を設定していないとき）。
 * データベースは SQLite（Node 標準の node:sqlite）、画像はフォルダにファイルで置く。
 * Vercel では使わない（サーバーのファイルは消えるため）。
 */
type Row = {
  id: string;
  mime: string;
  size: number;
  memo: string;
  created_at: number;
  remind_at: number | null;
  reminded_at: number | null;
  deleted_at: number | null;
  text: string;
  summary: string;
  analyzed_at: number | null;
};

const toRow = (r: Row): ScreenshotRow => ({
  id: r.id,
  mime: r.mime,
  size: r.size,
  memo: r.memo,
  createdAt: r.created_at,
  remindAt: r.remind_at,
  remindedAt: r.reminded_at,
  deletedAt: r.deleted_at,
  text: r.text,
  summary: r.summary,
  analyzedAt: r.analyzed_at,
});

export function createLocalStore(dataDir: string, Database: typeof DatabaseSync): Store {
  const uploadDir = path.join(dataDir, "uploads");
  mkdirSync(uploadDir, { recursive: true });
  const db = new Database(dataDir === ":memory:" ? ":memory:" : path.join(dataDir, "skshot.db"));
  db.exec(`
    CREATE TABLE IF NOT EXISTS screenshots (
      id TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      memo TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      remind_at INTEGER,
      reminded_at INTEGER,
      deleted_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
  // 後から足した欄（古い data/ でも動くように）
  const cols = new Set(
    (db.prepare("PRAGMA table_info(screenshots)").all() as { name: string }[]).map((c) => c.name),
  );
  if (!cols.has("text"))
    db.exec("ALTER TABLE screenshots ADD COLUMN text TEXT NOT NULL DEFAULT ''");
  if (!cols.has("summary"))
    db.exec("ALTER TABLE screenshots ADD COLUMN summary TEXT NOT NULL DEFAULT ''");
  if (!cols.has("analyzed_at")) db.exec("ALTER TABLE screenshots ADD COLUMN analyzed_at INTEGER");
  const file = (id: string) => path.join(uploadDir, id);
  const getRow = (id: string) =>
    (db.prepare("SELECT * FROM screenshots WHERE id = ?").get(id) as Row | undefined) ?? null;

  return {
    kind: "local",
    async list() {
      const rows = db
        .prepare("SELECT * FROM screenshots WHERE deleted_at IS NULL ORDER BY created_at DESC")
        .all() as Row[];
      return rows.map(toRow);
    },
    async get(id) {
      const r = getRow(id);
      return r ? toRow(r) : null;
    },
    async create(input: NewScreenshot) {
      writeFileSync(file(input.id), input.bytes);
      db.prepare("INSERT INTO screenshots (id, mime, size, created_at) VALUES (?, ?, ?, ?)").run(
        input.id,
        input.mime,
        input.size,
        input.createdAt,
      );
      return toRow(getRow(input.id)!);
    },
    async update(id, patch) {
      if (!getRow(id)) return null;
      if (patch.memo !== undefined)
        db.prepare("UPDATE screenshots SET memo = ? WHERE id = ?").run(patch.memo, id);
      if (patch.analysis !== undefined)
        db.prepare(
          "UPDATE screenshots SET text = ?, summary = ?, analyzed_at = ? WHERE id = ?",
        ).run(patch.analysis.text, patch.analysis.summary, Date.now(), id);
      if (patch.remindAt !== undefined)
        db.prepare("UPDATE screenshots SET remind_at = ?, reminded_at = NULL WHERE id = ?").run(
          patch.remindAt,
          id,
        );
      return toRow(getRow(id)!);
    },
    async setDeleted(id, deletedAt) {
      if (!getRow(id)) return null;
      db.prepare("UPDATE screenshots SET deleted_at = ? WHERE id = ?").run(deletedAt, id);
      return toRow(getRow(id)!);
    },
    async readFile(id) {
      return existsSync(file(id)) ? new Uint8Array(readFileSync(file(id))) : null;
    },
    async claimDueReminders(now) {
      const rows = db
        .prepare(
          `UPDATE screenshots SET reminded_at = ?
           WHERE remind_at IS NOT NULL AND remind_at <= ? AND reminded_at IS NULL AND deleted_at IS NULL
           RETURNING *`,
        )
        .all(now, now) as Row[];
      return rows.map(toRow).sort((a, b) => a.remindAt! - b.remindAt!);
    },
    async purgeTrash(before) {
      const rows = db
        .prepare("SELECT id FROM screenshots WHERE deleted_at IS NOT NULL AND deleted_at < ?")
        .all(before) as { id: string }[];
      for (const { id } of rows) {
        rmSync(file(id), { force: true });
        db.prepare("DELETE FROM screenshots WHERE id = ?").run(id);
      }
      return rows.length;
    },
    async listSubscriptions() {
      return db
        .prepare("SELECT endpoint, json FROM push_subscriptions")
        .all() as PushSubscriptionRecord[];
    },
    async saveSubscription(endpoint, json) {
      db.prepare(
        "INSERT OR REPLACE INTO push_subscriptions (endpoint, json, created_at) VALUES (?, ?, ?)",
      ).run(endpoint, json, Date.now());
    },
    async deleteSubscription(endpoint) {
      db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
    },
  };
}
