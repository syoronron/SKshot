import { randomUUID } from "node:crypto";
import { apiContext } from "@/lib/server";
import { savedAt, uploadProblem } from "@/lib/screenshots";

/**
 * スマホの共有メニューから届いた画像（Service Worker が動いていないときの受け口）。
 * 通常は Service Worker（public/sw.js）が受け取り、画面側で保存する。
 */
export async function POST(request: Request) {
  const ctx = await apiContext();
  if ("response" in ctx) return Response.redirect(new URL("/login", request.url), 303);
  const form = await request.formData().catch(() => null);
  let count = 0;
  for (const file of form?.getAll("files") ?? []) {
    if (!(file instanceof File) || uploadProblem(file)) continue;
    await ctx.store.create({
      id: randomUUID(),
      mime: file.type,
      size: file.size,
      createdAt: savedAt(file.lastModified, Date.now()),
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    count++;
  }
  return Response.redirect(new URL(`/?shared=${count}`, request.url), 303);
}
