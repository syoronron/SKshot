import { mkdtempSync, existsSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { TRASH_DAYS, runScheduledWork, type ReminderPayload, type SendResult } from "../reminders";
import { createLocalStore } from "./local";
import type { Store } from "./types";

const NOW = 1_800_000_000_000;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
let store: Store;
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "skshot-"));
  store = createLocalStore(dir, DatabaseSync);
});

const add = (id: string, createdAt = NOW) =>
  store.create({ id, mime: "image/png", size: PNG.length, createdAt, bytes: PNG });

describe("local store", () => {
  it("保存・一覧（新しい順）・画像の読み出し", async () => {
    await add("a", NOW - 10);
    await add("b", NOW);
    expect((await store.list()).map((r) => r.id)).toEqual(["b", "a"]);
    expect(await store.readFile("a")).toEqual(PNG);
  });

  it("日時を変えると、もう一度通知の対象になる", async () => {
    await add("a");
    await store.update("a", { remindAt: NOW - 1, memo: "見る" });
    expect((await store.claimDueReminders(NOW)).map((r) => r.id)).toEqual(["a"]);
    expect(await store.claimDueReminders(NOW)).toEqual([]); // 2回目は返さない
    await store.update("a", { remindAt: NOW + 5 });
    expect((await store.get("a"))!.remindedAt).toBeNull();
    expect((await store.claimDueReminders(NOW + 10)).length).toBe(1);
  });

  it("ゴミ箱：一覧から消え、戻せる。期限の来たリマインドも通知しない", async () => {
    await add("a");
    await store.update("a", { remindAt: NOW });
    await store.setDeleted("a", NOW);
    expect(await store.list()).toEqual([]);
    expect(await store.claimDueReminders(NOW)).toEqual([]);
    await store.setDeleted("a", null);
    expect((await store.list()).length).toBe(1);
  });
});

describe("runScheduledWork", () => {
  it("期限の来たものを全通知先へ送り、無効な通知先を消す", async () => {
    await add("due");
    await add("later");
    await store.update("due", { remindAt: NOW - 1, memo: "クーポン" });
    await store.update("later", { remindAt: NOW + 60_000 });
    await store.saveSubscription(
      "https://push.example/ok",
      '{"endpoint":"https://push.example/ok"}',
    );
    await store.saveSubscription(
      "https://push.example/gone",
      '{"endpoint":"https://push.example/gone"}',
    );

    const sent: [string, ReminderPayload][] = [];
    const send = async (json: string, p: ReminderPayload): Promise<SendResult> => {
      sent.push([JSON.parse(json).endpoint, p]);
      return json.includes("gone") ? "gone" : "sent";
    };
    const r = await runScheduledWork(store, send, NOW);
    expect(r).toEqual({ reminded: 1, sent: 1, removedSubscriptions: 1, purged: 0 });
    expect(sent.map(([, p]) => p)).toContainEqual({
      title: "スクショのリマインド",
      body: "クーポン",
      url: "/?open=due",
      image: "/files/due",
    });
    expect((await store.listSubscriptions()).map((s) => s.endpoint)).toEqual([
      "https://push.example/ok",
    ]);
  });

  it("通知の鍵がなくても、通知済みの記録とゴミ箱の掃除はする", async () => {
    await add("a");
    await add("old");
    await store.update("a", { remindAt: NOW });
    await store.setDeleted("old", NOW - TRASH_DAYS * 86_400_000 - 1);
    const r = await runScheduledWork(store, null, NOW);
    expect(r).toEqual({ reminded: 1, sent: 0, removedSubscriptions: 0, purged: 1 });
    expect(existsSync(path.join(dir, "uploads", "old"))).toBe(false);
    expect(await store.get("old")).toBeNull();
  });
});

describe("要約の保存", () => {
  it("読み取った文字と要約を保存し、要約した日時を記録する", async () => {
    await add("a");
    expect((await store.get("a"))!.analyzedAt).toBeNull();
    await store.update("a", { analysis: { text: "ドリンク無料", summary: "【クーポン】ドリンク無料" } });
    const r = (await store.get("a"))!;
    expect(r).toMatchObject({ text: "ドリンク無料", summary: "【クーポン】ドリンク無料" });
    expect(r.analyzedAt).not.toBeNull();
    expect(r.remindAt).toBeNull(); // ほかの欄は変わらない
  });
});
