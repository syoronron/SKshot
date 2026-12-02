import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as webpush from "web-push";
import { createApp } from "./app.ts";
import { getSetting, openDb, setSetting } from "./db.ts";
import { purgeTrash, runDueReminders, type SendPush } from "./scheduler.ts";

const DATA_DIR = path.resolve(process.env.DATA_DIR ?? "data");
const PORT = Number(process.env.PORT ?? 8787);
const TICK_MS = 30_000;

mkdirSync(DATA_DIR, { recursive: true });
const db = openDb(path.join(DATA_DIR, "skshot.db"));
const uploadDir = path.join(DATA_DIR, "uploads");

// VAPID 鍵は初回起動時に作って DB に保存する
let vapid = getSetting(db, "vapid");
if (!vapid) {
  vapid = JSON.stringify(webpush.generateVAPIDKeys());
  setSetting(db, "vapid", vapid);
}
const { publicKey, privateKey } = JSON.parse(vapid) as { publicKey: string; privateKey: string };
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT ?? "mailto:admin@example.com",
  publicKey,
  privateKey,
);

const sendPush: SendPush = async (json, payload) => {
  try {
    await webpush.sendNotification(JSON.parse(json), JSON.stringify(payload), { TTL: 86_400 });
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return false;
    console.error("push failed", status ?? e);
    return true;
  }
};

const app = createApp({ db, uploadDir, vapidPublicKey: publicKey });
if (process.env.NODE_ENV === "production") {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("*", serveStatic({ path: "./dist/index.html" }));
}

async function tick() {
  try {
    const n = await runDueReminders(db, sendPush, Date.now());
    if (n) console.log(`reminded ${n}`);
    purgeTrash(db, uploadDir, Date.now());
  } catch (e) {
    console.error("scheduler error", e);
  }
}
setInterval(tick, TICK_MS);
void tick();

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`SKshot server on http://localhost:${info.port}`);
});
