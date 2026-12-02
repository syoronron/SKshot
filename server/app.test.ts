import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp, filePath, type Screenshot } from "./app.ts";
import { openDb, type Db } from "./db.ts";
import { purgeTrash, runDueReminders, TRASH_RETENTION_MS, type PushPayload } from "./scheduler.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const NOW = 1_800_000_000_000;

let db: Db;
let uploadDir: string;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDb(":memory:");
  uploadDir = path.join(mkdtempSync(path.join(tmpdir(), "skshot-")), "uploads");
  app = createApp({ db, uploadDir, vapidPublicKey: "PUB", now: () => NOW });
});

function form(...files: File[]) {
  const f = new FormData();
  for (const file of files) f.append("files", file);
  return f;
}
const png = (name = "a.png", lastModified = NOW - 1000) =>
  new File([PNG], name, { type: "image/png", lastModified });

async function upload(...files: File[]) {
  const res = await app.request("/api/screenshots", { method: "POST", body: form(...files) });
  return { res, body: (await res.json()) as { saved: Screenshot[]; rejected: string[] } };
}
const list = async (view = "") =>
  (await (await app.request(`/api/screenshots${view}`)).json()) as Screenshot[];
const patch = (id: string, body: unknown) =>
  app.request(`/api/screenshots/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("保存", () => {
  it("画像を保存して一覧と /files で取得できる", async () => {
    const { res, body } = await upload(png("a.png"), png("b.png"));
    expect(res.status).toBe(201);
    expect(body.saved).toHaveLength(2);
    expect(await list()).toHaveLength(2);

    const file = await app.request(body.saved[0].url);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(PNG);
  });

  it("画像以外（SVG など）は拒否する", async () => {
    const svg = new File(["<svg/>"], "x.svg", { type: "image/svg+xml" });
    const { res, body } = await upload(svg);
    expect(res.status).toBe(400);
    expect(body.rejected).toEqual(["x.svg"]);
    expect(await list()).toHaveLength(0);
  });

  it("共有メニュー (/share) からの保存はトップへリダイレクトする", async () => {
    const res = await app.request("/share", { method: "POST", body: form(png()) });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/?shared=1");
    expect(await list()).toHaveLength(1);
  });
});

describe("リマインド", () => {
  it("日時とメモを設定でき、リマインド一覧に日時順で出る", async () => {
    const { body } = await upload(png("a.png"), png("b.png"));
    const [a, b] = body.saved;
    expect((await patch(a.id, { remindAt: NOW + 2000, memo: "締切" })).status).toBe(200);
    await patch(b.id, { remindAt: NOW + 1000 });
    const reminders = await list("?view=reminders");
    expect(reminders.map((s) => s.id)).toEqual([b.id, a.id]);
    expect(reminders[1].memo).toBe("締切");
  });

  it("不正な値は 400", async () => {
    const { body } = await upload(png());
    expect((await patch(body.saved[0].id, { remindAt: "tomorrow" })).status).toBe(400);
  });

  it("期限が来たものだけ1回通知し、日時を変えると再び通知対象になる", async () => {
    const { body } = await upload(png("a.png"), png("b.png"));
    const [due, later] = body.saved;
    await patch(due.id, { remindAt: NOW - 1, memo: "見る" });
    await patch(later.id, { remindAt: NOW + 60_000 });
    await app.request("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint: "https://push.example/1", keys: {} }),
    });

    const sent: PushPayload[] = [];
    const send = async (_: string, p: PushPayload) => (sent.push(p), true);

    expect(await runDueReminders(db, send, NOW)).toBe(1);
    expect(sent).toEqual([
      { title: "スクショのリマインド", body: "見る", url: `/?open=${due.id}`, image: due.url },
    ]);
    expect(await runDueReminders(db, send, NOW)).toBe(0); // 2回目は送らない

    await patch(due.id, { remindAt: NOW + 5 });
    expect(await runDueReminders(db, send, NOW + 10)).toBe(1);
  });

  it("無効になった購読は削除する", async () => {
    const { body } = await upload(png());
    await patch(body.saved[0].id, { remindAt: NOW });
    await app.request("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint: "https://push.example/gone" }),
    });
    await runDueReminders(db, async () => false, NOW);
    expect(db.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").get()).toEqual({ n: 0 });
  });

  it("削除済みの画像は通知しない", async () => {
    const { body } = await upload(png());
    await patch(body.saved[0].id, { remindAt: NOW });
    await app.request(`/api/screenshots/${body.saved[0].id}`, { method: "DELETE" });
    expect(await runDueReminders(db, async () => true, NOW)).toBe(0);
  });
});

describe("削除", () => {
  it("削除すると一覧から消え、元に戻せる", async () => {
    const { body } = await upload(png());
    const id = body.saved[0].id;
    expect((await app.request(`/api/screenshots/${id}`, { method: "DELETE" })).status).toBe(204);
    expect(await list()).toHaveLength(0);
    expect((await app.request(`/api/screenshots/${id}/restore`, { method: "POST" })).status).toBe(
      200,
    );
    expect(await list()).toHaveLength(1);
  });

  it("ゴミ箱に30日以上ある画像はファイルごと消える", async () => {
    const { body } = await upload(png());
    const id = body.saved[0].id;
    await app.request(`/api/screenshots/${id}`, { method: "DELETE" });
    expect(purgeTrash(db, uploadDir, NOW + TRASH_RETENTION_MS - 1)).toBe(0);
    expect(purgeTrash(db, uploadDir, NOW + TRASH_RETENTION_MS + 1)).toBe(1);
    expect(existsSync(filePath(uploadDir, id))).toBe(false);
  });
});
