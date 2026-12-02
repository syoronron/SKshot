import { describe, expect, it } from "vitest";
import { normalizeSupabaseUrl, secretKeyProblem } from "./config";

describe("normalizeSupabaseUrl", () => {
  it("よくある入力の揺れを直す", () => {
    expect(normalizeSupabaseUrl("abc.supabase.co")).toBe("https://abc.supabase.co");
    expect(normalizeSupabaseUrl("https://abc.supabase.co/")).toBe("https://abc.supabase.co");
    expect(normalizeSupabaseUrl("https://abc.supabase.co/rest/v1")).toBe("https://abc.supabase.co");
  });
  it("http（暗号化なし）や形の違うものは受け付けない", () => {
    expect(normalizeSupabaseUrl("http://abc.supabase.co")).toBeNull();
    expect(normalizeSupabaseUrl("abc")).toBeNull();
    expect(normalizeSupabaseUrl("")).toBeNull();
  });
});

describe("secretKeyProblem", () => {
  it("Secret key と旧形式の鍵は通す", () => {
    expect(secretKeyProblem("sb_secret_abc123")).toBeNull();
    expect(secretKeyProblem("eyJhbGciOi.eyJyb2xlIjoi.c2ln")).toBeNull();
  });
  it("公開用の鍵・URL・空白入りは理由を返す", () => {
    expect(secretKeyProblem("sb_publishable_abc")).toContain("Publishable");
    expect(secretKeyProblem("https://abc.supabase.co")).toContain("URL");
    expect(secretKeyProblem("sb_secret_ab c")).toContain("空白");
    expect(secretKeyProblem("")).toBe("未設定です");
  });
});
