import { describe, it, expect } from "vitest";
import {
  dailyCounts,
  formatWhen,
  fromLocalInput,
  reminderPresets,
  reminderStatus,
  swipeOutcome,
  toLocalInput,
  uploadMessage,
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

describe("dailyCounts", () => {
  it("直近7日を古い順に数え、範囲外は数えない", () => {
    const now = new Date(2026, 11, 2, 12);
    const t = (d: number, h = 10) => new Date(2026, 11, d, h).getTime();
    const nov = (d: number) => new Date(2026, 10, d, 9).getTime();
    const r = dailyCounts([t(2), t(2, 0), t(1), nov(26), nov(25), t(3)], now);
    expect(r.map((x) => x.label)).toEqual([
      "11/26",
      "11/27",
      "11/28",
      "11/29",
      "11/30",
      "12/1",
      "今日",
    ]);
    expect(r.at(-1)!.count).toBe(2);
    expect(r.at(-2)!.count).toBe(1);
    expect(r[0].count).toBe(1);
    expect(r.reduce((a, x) => a + x.count, 0)).toBe(4); // 11/25 と 12/3 は範囲外
  });
});

describe("reminderStatus", () => {
  it("予定・通知済み・未設定に分ける", () => {
    expect(
      reminderStatus([
        { remindAt: 1, remindedAt: null },
        { remindAt: 1, remindedAt: 2 },
        { remindAt: null, remindedAt: null },
        { remindAt: null, remindedAt: null },
      ]),
    ).toEqual({ scheduled: 1, notified: 1, none: 2 });
  });
});

describe("uploadMessage", () => {
  it("全部保存・一部だけ・保存なしを言い分ける", () => {
    expect(uploadMessage(2, 0)).toBe("2件保存しました");
    expect(uploadMessage(1, 1)).toContain("1件は形式かサイズが対応外");
    expect(uploadMessage(0, 3)).toContain("保存できませんでした");
  });
});
