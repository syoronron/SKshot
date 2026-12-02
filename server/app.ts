import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { Db, ScreenshotRow } from "./db.ts";

export const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export type Screenshot = {
  id: string;
  url: string;
  mime: string;
  size: number;
  memo: string;
  createdAt: number;
  remindAt: number | null;
  remindedAt: number | null;
};

export type AppDeps = {
  db: Db;
  uploadDir: string;
  vapidPublicKey: string;
  now?: () => number;
};

function toDto(r: ScreenshotRow): Screenshot {
  return {
    id: r.id,
    url: `/files/${r.id}`,
    mime: r.mime,
    size: r.size,
    memo: r.memo,
    createdAt: r.created_at,
    remindAt: r.remind_at,
    remindedAt: r.reminded_at,
  };
}

export function filePath(uploadDir: string, id: string): string {
  return path.join(uploadDir, id);
}

export function createApp({ db, uploadDir, vapidPublicKey, now = Date.now }: AppDeps) {
  mkdirSync(uploadDir, { recursive: true });
  const app = new Hono();

  const getRow = (id: string) =>
    db.prepare("SELECT * FROM screenshots WHERE id = ?").get(id) as ScreenshotRow | undefined;

  async function saveFiles(form: FormData): Promise<{ saved: Screenshot[]; rejected: string[] }> {
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    const saved: Screenshot[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      if (!ALLOWED_MIME.has(file.type) || file.size === 0 || file.size > MAX_BYTES) {
        rejected.push(file.name);
        continue;
      }
      const id = randomUUID();
      writeFileSync(filePath(uploadDir, id), Buffer.from(await file.arrayBuffer()));
      const createdAt = file.lastModified > 0 ? Math.min(file.lastModified, now()) : now();
      db.prepare("INSERT INTO screenshots (id, mime, size, created_at) VALUES (?, ?, ?, ?)").run(
        id,
        file.type,
        file.size,
        createdAt,
      );
      saved.push(toDto(getRow(id)!));
    }
    return { saved, rejected };
  }

  app.get("/api/screenshots", (c) => {
    const view = c.req.query("view");
    const sql =
      view === "reminders"
        ? "SELECT * FROM screenshots WHERE deleted_at IS NULL AND remind_at IS NOT NULL ORDER BY remind_at ASC"
        : "SELECT * FROM screenshots WHERE deleted_at IS NULL ORDER BY created_at DESC";
    const rows = db.prepare(sql).all() as ScreenshotRow[];
    return c.json(rows.map(toDto));
  });

  app.post("/api/screenshots", async (c) => {
    const result = await saveFiles(await c.req.formData());
    return c.json(result, result.saved.length ? 201 : 400);
  });

  app.patch("/api/screenshots/:id", async (c) => {
    const row = getRow(c.req.param("id"));
    if (!row || row.deleted_at) return c.json({ error: "not found" }, 404);
    const body = (await c.req.json().catch(() => null)) as {
      memo?: unknown;
      remindAt?: unknown;
    } | null;
    if (!body) return c.json({ error: "invalid json" }, 400);

    if (body.memo !== undefined) {
      if (typeof body.memo !== "string" || body.memo.length > 2000)
        return c.json({ error: "invalid memo" }, 400);
      db.prepare("UPDATE screenshots SET memo = ? WHERE id = ?").run(body.memo, row.id);
    }
    if (body.remindAt !== undefined) {
      const r = body.remindAt;
      if (r !== null && (typeof r !== "number" || !Number.isFinite(r)))
        return c.json({ error: "invalid remindAt" }, 400);
      // 新しい日時を設定したら、再び通知対象にする
      db.prepare("UPDATE screenshots SET remind_at = ?, reminded_at = NULL WHERE id = ?").run(
        r,
        row.id,
      );
    }
    return c.json(toDto(getRow(row.id)!));
  });

  app.delete("/api/screenshots/:id", (c) => {
    const row = getRow(c.req.param("id"));
    if (!row || row.deleted_at) return c.json({ error: "not found" }, 404);
    db.prepare("UPDATE screenshots SET deleted_at = ? WHERE id = ?").run(now(), row.id);
    return c.body(null, 204);
  });

  app.post("/api/screenshots/:id/restore", (c) => {
    const row = getRow(c.req.param("id"));
    if (!row) return c.json({ error: "not found" }, 404);
    db.prepare("UPDATE screenshots SET deleted_at = NULL WHERE id = ?").run(row.id);
    return c.json(toDto(getRow(row.id)!));
  });

  app.get("/files/:id", (c) => {
    const row = getRow(c.req.param("id"));
    const file = row && filePath(uploadDir, row.id);
    if (!row || !file || !existsSync(file)) return c.notFound();
    return c.body(readFileSync(file), 200, {
      "Content-Type": row.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    });
  });

  // PWA の Share Target（スマホの共有メニュー）から届く画像
  app.post("/share", async (c) => {
    const { saved } = await saveFiles(await c.req.formData());
    return c.redirect(`/?shared=${saved.length}`, 303);
  });

  app.get("/api/push/key", (c) => c.json({ publicKey: vapidPublicKey }));

  app.post("/api/push/subscribe", async (c) => {
    const sub = (await c.req.json().catch(() => null)) as { endpoint?: unknown } | null;
    if (!sub || typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://"))
      return c.json({ error: "invalid subscription" }, 400);
    db.prepare(
      "INSERT OR REPLACE INTO push_subscriptions (endpoint, json, created_at) VALUES (?, ?, ?)",
    ).run(sub.endpoint, JSON.stringify(sub), now());
    return c.body(null, 201);
  });

  return app;
}
