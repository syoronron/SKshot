import type { ScreenshotRow } from "./store/types";

/** ブラウザに返す形（api-client.ts の Screenshot と同じ） */
export type ScreenshotDto = {
  id: string;
  url: string;
  mime: string;
  size: number;
  memo: string;
  createdAt: number;
  remindAt: number | null;
  remindedAt: number | null;
  text: string;
  summary: string;
  analyzedAt: number | null;
};

export const toDto = (r: ScreenshotRow): ScreenshotDto => ({
  id: r.id,
  url: `/files/${r.id}`,
  mime: r.mime,
  size: r.size,
  memo: r.memo,
  createdAt: r.createdAt,
  remindAt: r.remindAt,
  remindedAt: r.remindedAt,
  text: r.text,
  summary: r.summary,
  analyzedAt: r.analyzedAt,
});

/** 受け付ける画像。SVG はスクリプトを含められるので受け付けない */
export const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
/** 1枚の上限。Vercel の1リクエストの上限（4.5MB）に収まるように。大きい画像はブラウザ側で縮める */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_MEMO = 2000;
export const MAX_TEXT = 5000;
export const MAX_SUMMARY = 500;

export function uploadProblem(file: { type: string; size: number }): string | null {
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size === 0) return "empty";
  if (file.size > MAX_UPLOAD_BYTES) return "size";
  return null;
}

/** PATCH の中身を確かめる。正しければ更新内容、だめなら理由 */
export function parsePatch(
  body: unknown,
):
  | {
      ok: true;
      patch: {
        memo?: string;
        remindAt?: number | null;
        analysis?: { text: string; summary: string };
      };
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "内容が読み取れません" };
  const b = body as Record<string, unknown>;
  const patch: {
    memo?: string;
    remindAt?: number | null;
    analysis?: { text: string; summary: string };
  } = {};
  if (b.memo !== undefined) {
    if (typeof b.memo !== "string" || b.memo.length > MAX_MEMO)
      return { ok: false, error: `メモは${MAX_MEMO}文字までの文字列にしてください` };
    patch.memo = b.memo;
  }
  if (b.remindAt !== undefined) {
    const r = b.remindAt;
    if (r !== null && (typeof r !== "number" || !Number.isFinite(r) || r < 0))
      return { ok: false, error: "リマインドの日時が正しくありません" };
    patch.remindAt = r;
  }
  if (b.analysis !== undefined) {
    const a = b.analysis as Record<string, unknown> | null;
    if (
      !a ||
      typeof a.text !== "string" ||
      typeof a.summary !== "string" ||
      a.text.length > MAX_TEXT ||
      a.summary.length > MAX_SUMMARY
    )
      return {
        ok: false,
        error: `要約は${MAX_SUMMARY}文字、読み取った文字は${MAX_TEXT}文字までにしてください`,
      };
    patch.analysis = { text: a.text, summary: a.summary };
  }
  return { ok: true, patch };
}

/** ファイルの更新日時を保存日時に使う（未来の日時は今に丸める） */
export const savedAt = (lastModified: number, now: number) =>
  lastModified > 0 && lastModified <= now ? lastModified : now;

/**
 * 先頭の数バイトから画像の種類を判定する（送り手の Content-Type を信用しないため）。
 * 対応外なら null
 */
export function sniffImageType(bytes: Uint8Array): (typeof ALLOWED_TYPES)[number] | null {
  const starts = (sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}
