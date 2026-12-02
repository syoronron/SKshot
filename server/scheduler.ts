import { rmSync } from "node:fs";
import type { Db, ScreenshotRow } from "./db.ts";
import { filePath } from "./app.ts";

export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export type PushPayload = { title: string; body: string; url: string; image: string };
/** 送信に失敗し、購読が無効（404/410）なら false を返す */
export type SendPush = (subscriptionJson: string, payload: PushPayload) => Promise<boolean>;

/** 期限が来たリマインドを通知し、通知済みにする。通知した件数を返す。 */
export async function runDueReminders(db: Db, send: SendPush, now: number): Promise<number> {
  const due = db
    .prepare(
      `SELECT * FROM screenshots
       WHERE remind_at IS NOT NULL AND remind_at <= ? AND reminded_at IS NULL AND deleted_at IS NULL
       ORDER BY remind_at`,
    )
    .all(now) as ScreenshotRow[];
  if (due.length === 0) return 0;

  const subs = db.prepare("SELECT endpoint, json FROM push_subscriptions").all() as {
    endpoint: string;
    json: string;
  }[];

  for (const row of due) {
    const payload: PushPayload = {
      title: "スクショのリマインド",
      body: row.memo || "保存したスクショを確認しましょう",
      url: `/?open=${row.id}`,
      image: `/files/${row.id}`,
    };
    for (const sub of subs) {
      const ok = await send(sub.json, payload).catch(() => true);
      if (!ok) db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(sub.endpoint);
    }
    db.prepare("UPDATE screenshots SET reminded_at = ? WHERE id = ?").run(now, row.id);
  }
  return due.length;
}

/** ゴミ箱に30日以上ある画像を完全に削除する。削除した件数を返す。 */
export function purgeTrash(db: Db, uploadDir: string, now: number): number {
  const rows = db
    .prepare("SELECT id FROM screenshots WHERE deleted_at IS NOT NULL AND deleted_at < ?")
    .all(now - TRASH_RETENTION_MS) as { id: string }[];
  for (const { id } of rows) {
    rmSync(filePath(uploadDir, id), { force: true });
    db.prepare("DELETE FROM screenshots WHERE id = ?").run(id);
  }
  return rows.length;
}
