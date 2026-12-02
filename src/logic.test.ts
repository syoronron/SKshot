import { describe, it, expect } from "vitest";
import {
  formatWhen,
  fromLocalInput,
  reminderPresets,
  swipeOutcome,
  toLocalInput,
} from "./logic.ts";

describe("swipeOutcome", () => {
  it("行幅の35%以上左へ動かしたら削除", () => {
    expect(swipeOutcome(-140, 400)).toBe("delete");
    expect(swipeOutcome(-139, 400)).toBe("reset");
  });
  it("狭い画面でも最低 80px は動かす必要がある", () => {
    expect(swipeOutcome(-79, 100)).toBe("reset");
  });
  it("右へのスワイプは削除しない", () => {
    expect(swipeOutcome(300, 400)).toBe("reset");
  });
});

describe("reminderPresets", () => {
  const labels = (d: Date) => reminderPresets(d).map((p) => p.label);
  it("昼は今夜を含む", () => {
    expect(labels(new Date(2026, 11, 2, 12, 0))).toContain("今夜 20:00"); // 水曜
  });
  it("19時以降は今夜を出さない", () => {
    expect(labels(new Date(2026, 11, 2, 19, 30))).not.toContain("今夜 20:00");
  });
  it("週末は次の土曜 10:00、土曜当日なら翌週", () => {
    const wed = reminderPresets(new Date(2026, 11, 2, 12)).find((p) => p.label === "週末 10:00")!;
    expect(new Date(wed.at)).toEqual(new Date(2026, 11, 5, 10));
    const sat = reminderPresets(new Date(2026, 11, 5, 12)).find((p) => p.label === "週末 10:00")!;
    expect(new Date(sat.at)).toEqual(new Date(2026, 11, 12, 10));
  });
  it("すべて未来の時刻", () => {
    const now = new Date(2026, 11, 2, 23, 59);
    for (const p of reminderPresets(now)) expect(p.at).toBeGreaterThan(now.getTime());
  });
});

describe("formatWhen", () => {
  const now = new Date(2026, 11, 2, 12, 0);
  it("今日・明日・それ以外", () => {
    expect(formatWhen(new Date(2026, 11, 2, 20, 0).getTime(), now)).toBe("今日 20:00");
    expect(formatWhen(new Date(2026, 11, 3, 9, 5).getTime(), now)).toBe("明日 9:05");
    expect(formatWhen(new Date(2026, 11, 5, 10, 0).getTime(), now)).toBe("12/5(土) 10:00");
    expect(formatWhen(new Date(2027, 0, 4, 9, 0).getTime(), now)).toBe("2027/1/4(月) 9:00");
  });
});

describe("datetime-local 変換", () => {
  it("往復で同じ値になる", () => {
    const ms = new Date(2026, 11, 2, 8, 7).getTime();
    expect(toLocalInput(ms)).toBe("2026-12-02T08:07");
    expect(fromLocalInput(toLocalInput(ms))).toBe(ms);
    expect(fromLocalInput("")).toBeNull();
  });
});
