import { randomUUID, timingSafeEqual } from "node:crypto";
import { readShortcutToken } from "@/lib/config";
import { MAX_UPLOAD_BYTES, sniffImageType } from "@/lib/screenshots";
import { getStore } from "@/lib/store";

/**
 * iPhone のショートカット（「URL の内容を取得」）から画像を1枚保存する入口。
 * - Authorization: Bearer <SHORTCUT_TOKEN> で確かめる（ログインの Cookie は使わない）
 * - 本文は画像そのもの（ショートカットの「本文を要求：ファイル」）か、multipart の file
 * - 画像の種類は中身の先頭バイトで判定する
 * 返事は短い文。ショートカットの「通知を表示」でそのまま見せられる。
 */
const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

function authorized(request: Request): boolean {
  const token = readShortcutToken();
  if (!token) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function readImage(request: Request): Promise<Uint8Array | null> {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file") ?? form?.get("files");
    return file instanceof File ? new Uint8Array(await file.arrayBuffer()) : null;
  }
  return new Uint8Array(await request.arrayBuffer());
}

export async function POST(request: Request) {
  if (!readShortcutToken()) return text("SHORTCUT_TOKEN が設定されていません", 503);
  if (!authorized(request)) return text("合言葉が違います", 401);
  const store = await getStore();
  if (!store) return text("保存先（Supabase）が設定されていません", 503);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024)
    return text("画像が大きすぎます。ショートカットで JPEG に変換してから送ってください", 413);

  const bytes = await readImage(request);
  if (!bytes || bytes.length === 0) return text("画像が届いていません", 400);
  if (bytes.length > MAX_UPLOAD_BYTES)
    return text("画像が大きすぎます。ショートカットで JPEG に変換してから送ってください", 413);
  const mime = sniffImageType(bytes);
  if (!mime) return text("PNG・JPEG・WebP・GIF の画像だけ保存できます", 415);

  try {
    await store.create({ id: randomUUID(), mime, size: bytes.length, createdAt: Date.now(), bytes });
    return text("SKshot に保存しました", 201);
  } catch (e) {
    console.error(e);
    return text("保存に失敗しました。時間をおいてもう一度お試しください", 500);
  }
}
