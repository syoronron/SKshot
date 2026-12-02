import { readVapid } from "@/lib/config";
import { apiContext } from "@/lib/server";

/** 通知の購読に使う公開鍵。サーバーに鍵が設定されていなければ publicKey は null */
export async function GET() {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  return Response.json({ publicKey: readVapid()?.publicKey ?? null });
}
