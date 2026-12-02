import { apiContext, serverError } from "@/lib/server";

/** 画像そのもの。ログインした人だけが見られる */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  try {
    const row = await ctx.store.get(id);
    const bytes = row ? await ctx.store.readFile(id) : null;
    if (!row || !bytes) return new Response("Not found", { status: 404 });
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": row.mime,
        "X-Content-Type-Options": "nosniff",
        // 同じ id の画像は変わらないので、端末に長く残してよい（他人の端末・共有キャッシュには残さない）
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (e) {
    return serverError(e);
  }
}
