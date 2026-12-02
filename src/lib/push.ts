import "server-only";

import * as webpush from "web-push";
import { readVapid } from "./config";
import type { Sender } from "./reminders";

/** VAPID の鍵が設定されていれば、Web プッシュの送り手を返す */
export function getSender(): Sender | null {
  const vapid = readVapid();
  if (!vapid) return null;
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  return async (json, payload) => {
    try {
      await webpush.sendNotification(JSON.parse(json), JSON.stringify(payload), { TTL: 86_400 });
      return "sent";
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      return status === 404 || status === 410 ? "gone" : "failed";
    }
  };
}
