import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  parsePatch,
  savedAt,
  sniffImageType,
  uploadProblem,
} from "./screenshots";

describe("uploadProblem", () => {
  it("画像4種だけ、空でなく、上限まで", () => {
    expect(uploadProblem({ type: "image/png", size: 10 })).toBeNull();
    expect(uploadProblem({ type: "image/svg+xml", size: 10 })).toBe("type");
    expect(uploadProblem({ type: "application/pdf", size: 10 })).toBe("type");
    expect(uploadProblem({ type: "image/jpeg", size: 0 })).toBe("empty");
    expect(uploadProblem({ type: "image/webp", size: MAX_UPLOAD_BYTES + 1 })).toBe("size");
  });
});

describe("parsePatch", () => {
  it("メモと日時を受け取り、解除（null）もできる", () => {
    expect(parsePatch({ memo: "a", remindAt: 5 })).toEqual({
      ok: true,
      patch: { memo: "a", remindAt: 5 },
    });
    expect(parsePatch({ remindAt: null })).toEqual({ ok: true, patch: { remindAt: null } });
  });
  it("型や長さが違うものは断る", () => {
    expect(parsePatch({ remindAt: "tomorrow" }).ok).toBe(false);
    expect(parsePatch({ memo: 1 }).ok).toBe(false);
    expect(parsePatch({ memo: "x".repeat(2001) }).ok).toBe(false);
    expect(parsePatch(null).ok).toBe(false);
  });
});

describe("savedAt", () => {
  it("ファイルの日時を使い、未来や不明なら今", () => {
    expect(savedAt(100, 200)).toBe(100);
    expect(savedAt(300, 200)).toBe(200);
    expect(savedAt(0, 200)).toBe(200);
  });
});

describe("sniffImageType", () => {
  const b = (...xs: number[]) => new Uint8Array([...xs, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  it("中身から画像の種類を判定する", () => {
    expect(sniffImageType(b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffImageType(b(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffImageType(b(0x47, 0x49, 0x46, 0x38, 0x39, 0x61))).toBe("image/gif");
    expect(sniffImageType(b(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe(
      "image/webp",
    );
  });
  it("画像でないもの（SVG・PDF・空）は null", () => {
    expect(
      sniffImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")),
    ).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("%PDF-1.4"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("parsePatch（要約）", () => {
  it("要約と読み取った文字を受け取り、長すぎるものは断る", () => {
    expect(parsePatch({ analysis: { text: "a", summary: "b" } })).toEqual({
      ok: true,
      patch: { analysis: { text: "a", summary: "b" } },
    });
    expect(parsePatch({ analysis: { text: "a" } }).ok).toBe(false);
    expect(parsePatch({ analysis: { text: "a".repeat(5001), summary: "" } }).ok).toBe(false);
  });
});
