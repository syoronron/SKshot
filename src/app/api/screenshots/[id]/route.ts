import { apiContext, serverError } from "@/lib/server";
import { parsePatch, toDto } from "@/lib/screenshots";

const notFound = () => Response.json({ error: "見つかりません" }, { status: 404 });

/** メモ・リマインドの更新 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const parsed = parsePatch(await request.json().catch(() => null));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  try {
    const current = await ctx.store.get(id);
    if (!current || current.deletedAt !== null) return notFound();
    const row = await ctx.store.update(id, parsed.patch);
    return row ? Response.json(toDto(row)) : notFound();
  } catch (e) {
    return serverError(e);
  }
}

/** ゴミ箱へ（30日後に完全に消える。それまでは元に戻せる） */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  try {
    const current = await ctx.store.get(id);
    if (!current || current.deletedAt !== null) return notFound();
    await ctx.store.setDeleted(id, Date.now());
    return new Response(null, { status: 204 });
  } catch (e) {
    return serverError(e);
  }
}
