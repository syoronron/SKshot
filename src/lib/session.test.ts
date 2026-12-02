import { describe, expect, it } from "vitest";
import { SESSION_DAYS, issueSession, passwordMatches, verifySession } from "./session";

const PW = "correct-horse";
const T = 1_800_000_000_000;

describe("session", () => {
  it("発行したものは通り、パスワードが変わると通らない", async () => {
    const s = await issueSession(PW, T);
    expect(await verifySession(s, PW, T + 1000)).toBe(true);
    expect(await verifySession(s, "other-password", T + 1000)).toBe(false);
    expect(await verifySession(s, null, T)).toBe(false);
  });
  it("期限切れ・書き換え・形の違うものは通らない", async () => {
    const s = await issueSession(PW, T);
    expect(await verifySession(s, PW, T + SESSION_DAYS * 86_400_000 + 1)).toBe(false);
    const [, sig] = s.split(".");
    expect(await verifySession(`${T + 5}.${sig}`, PW, T + 10)).toBe(false); // 発行日時の書き換え
    expect(await verifySession("garbage", PW, T)).toBe(false);
    expect(await verifySession(undefined, PW, T)).toBe(false);
  });
  it("パスワードの照合", () => {
    expect(passwordMatches(PW, PW)).toBe(true);
    expect(passwordMatches("correct-hors", PW)).toBe(false);
    expect(passwordMatches(PW, null)).toBe(false);
  });
});
