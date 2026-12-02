import { apiContext, serverError } from "@/lib/server";

/** この端末を通知先として登録する */
export async function POST(request: Request) {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  const sub = (await request.json().catch(() => null)) as {
    endpoint?: unknown;
    keys?: unknown;
  } | null;
  if (
    !sub ||
    typeof sub.endpoint !== "string" ||
    !sub.endpoint.startsWith("https://") ||
    !sub.keys
  ) {
    return Response.json({ error: "通知先の形式が正しくありません" }, { status: 400 });
  }
  try {
    await ctx.store.saveSubscription(sub.endpoint, JSON.stringify(sub));
    return new Response(null, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
