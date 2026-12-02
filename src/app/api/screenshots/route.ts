import { randomUUID } from "node:crypto";
import { apiContext, serverError } from "@/lib/server";
import { savedAt, toDto, uploadProblem, type ScreenshotDto } from "@/lib/screenshots";

/** 一覧（削除していないもの・新しい順） */
export async function GET() {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  try {
    return Response.json((await ctx.store.list()).map(toDto));
  } catch (e) {
    return serverError(e);
  }
}

/** 保存（multipart の files。1回に何枚でも送れるが、ブラウザは1枚ずつ送る） */
export async function POST(request: Request) {
  const ctx = await apiContext();
  if ("response" in ctx) return ctx.response;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json(
      { saved: [], rejected: [], error: "送られた内容が読み取れません" },
      { status: 400 },
    );
  }
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const saved: ScreenshotDto[] = [];
  const rejected: string[] = [];
  try {
    for (const file of files) {
      if (uploadProblem(file)) {
        rejected.push(file.name);
        continue;
      }
      const row = await ctx.store.create({
        id: randomUUID(),
        mime: file.type,
        size: file.size,
        createdAt: savedAt(file.lastModified, Date.now()),
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      saved.push(toDto(row));
    }
  } catch (e) {
    return serverError(e);
  }
  return Response.json({ saved, rejected }, { status: saved.length ? 201 : 400 });
}
