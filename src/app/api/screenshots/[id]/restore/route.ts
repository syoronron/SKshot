import { apiContext, serverError } from "@/lib/server";
import { toDto } from "@/lib/screenshots";

/** ゴミ箱から戻す */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  try {
    const row = await ctx.store.setDeleted(id, null);
    return row
      ? Response.json(toDto(row))
      : Response.json({ error: "見つかりません" }, { status: 404 });
  } catch (e) {
    return serverError(e);
  }
}
