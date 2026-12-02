import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, parsePatch, savedAt, uploadProblem } from "./screenshots";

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
