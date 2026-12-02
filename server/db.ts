import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export type ScreenshotRow = {
  id: string;
  mime: string;
  size: number;
  memo: string;
  created_at: number;
  remind_at: number | null;
  reminded_at: number | null;
  deleted_at: number | null;
};

export function openDb(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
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
    CREATE INDEX IF NOT EXISTS idx_screenshots_remind ON screenshots (remind_at)
      WHERE reminded_at IS NULL AND deleted_at IS NULL;
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  return db;
}

export function getSetting(db: Db, key: string): string | undefined {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    { value: string } | undefined;
  return row?.value;
}

export function setSetting(db: Db, key: string, value: string): void {
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, value);
}
