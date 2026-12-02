import { describe, expect, it } from "vitest";
import { LIMIT, WINDOW_MIN, blockedFor, noteFailure, noteSuccess } from "./rate-limit";

describe("rate-limit", () => {
  it(`${LIMIT}回まちがえると受け付けず、時間が過ぎると戻る`, () => {
    const t = 1_000_000;
    for (let i = 0; i < LIMIT - 1; i++) noteFailure("a", t);
    expect(blockedFor("a", t)).toBeNull();
    noteFailure("a", t);
    expect(blockedFor("a", t)).toBe(WINDOW_MIN);
    expect(blockedFor("b", t)).toBeNull(); // 別の接続元には影響しない
    expect(blockedFor("a", t + WINDOW_MIN * 60_000)).toBeNull();
  });
  it("成功すると数え直し", () => {
    const t = 5_000_000;
    for (let i = 0; i < LIMIT - 1; i++) noteFailure("c", t);
    noteSuccess("c");
    noteFailure("c", t);
    expect(blockedFor("c", t)).toBeNull();
  });
});
