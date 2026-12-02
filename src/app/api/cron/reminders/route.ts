import { timingSafeEqual } from "node:crypto";
import { readCronSecret } from "@/lib/config";
import { getSender } from "@/lib/push";
import { runScheduledWork } from "@/lib/reminders";
import { getStore } from "@/lib/store";

/**
 * 定期実行の入口。Supabase の pg_cron が1分ごとに、Vercel Cron が1日1回呼ぶ。
 * Authorization: Bearer <CRON_SECRET> がないと動かない。
 */
function authorized(request: Request): boolean {
  const secret = readCronSecret();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function handle(request: Request) {
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const store = await getStore();
  if (!store) return Response.json({ error: "保存先が設定されていません" }, { status: 503 });
  try {
    const result = await runScheduledWork(store, getSender(), Date.now());
    return Response.json(result);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "定期実行に失敗しました" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
