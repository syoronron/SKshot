import type { Store } from "./store/types";

export const TRASH_DAYS = 30;

export type ReminderPayload = { title: string; body: string; url: string; image: string };
/** 送れたら "sent"、通知先がもう無効なら "gone"、一時的な失敗は "failed" */
export type SendResult = "sent" | "gone" | "failed";
export type Sender = (subscriptionJson: string, payload: ReminderPayload) => Promise<SendResult>;

export type RunResult = {
  reminded: number;
  sent: number;
  removedSubscriptions: number;
  purged: number;
};

/** 期限が来たリマインドを通知し、ゴミ箱の古いものを消す（定期実行から呼ぶ） */
export async function runScheduledWork(
  store: Store,
  send: Sender | null,
  now: number,
): Promise<RunResult> {
  const due = await store.claimDueReminders(now);
  let sent = 0;
  let removedSubscriptions = 0;
  if (due.length && send) {
    const subs = await store.listSubscriptions();
    const gone = new Set<string>();
    for (const row of due) {
      const payload: ReminderPayload = {
        title: "スクショのリマインド",
        body: row.memo || "保存したスクショを確認しましょう",
        url: `/?open=${row.id}`,
        image: `/files/${row.id}`,
      };
      for (const sub of subs) {
        if (gone.has(sub.endpoint)) continue;
        const r = await send(sub.json, payload).catch((): SendResult => "failed");
        if (r === "sent") sent++;
        if (r === "gone") gone.add(sub.endpoint);
      }
    }
    for (const endpoint of gone) await store.deleteSubscription(endpoint);
    removedSubscriptions = gone.size;
  }
  const purged = await store.purgeTrash(now - TRASH_DAYS * 86_400_000);
  return { reminded: due.length, sent, removedSubscriptions, purged };
}
