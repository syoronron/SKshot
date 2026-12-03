import { describe, expect, it } from "vitest";
import { NO_TEXT, normalizeOcr, summarize } from "./summarize";

const SAVED = new Date(2026, 11, 3, 10, 0).getTime(); // 2026/12/3

describe("normalizeOcr", () => {
  it("日本語の文字のあいだの空白を消し、全角英数を半角にする", () => {
    expect(normalizeOcr("ド リ ン ク １ 杯 無 料\n\n  ＡＢＣ  ")).toBe("ドリンク1杯無料\nABC");
  });
});

describe("summarize", () => {
  it("クーポン：見出し・期限・金額", () => {
    const r = summarize(
      "9:41 LTE 80%\nカフェ SOKO\nドリンク1杯 無料クーポン\n有効期限 1/31(土)まで\n¥500相当",
      SAVED,
    );
    expect(r.kind).toBe("クーポン");
    expect(r.summary).toBe("【クーポン】カフェ SOKO\n期限：2027/1/31(日)まで\n金額：500円");
  });

  it("チケット：日時（年なしで保存日から近い日）と時刻", () => {
    const r = summarize("電子チケット\nSKshot LIVE 2026\n12/14(日) 17:00 開場\n座席 A-12", SAVED);
    expect(r.kind).toBe("チケット");
    expect(r.dates[0]).toMatchObject({ label: "12/14(月) 17:00", deadline: false });
    expect(r.summary.split("\n")[1]).toBe("日時：12/14(月) 17:00");
  });

  it("締切が日付の前にあるときも期限とみなす", () => {
    const r = summarize("イベント参加者募集\n申込締切：2027年1月10日\n定員20名", SAVED);
    expect(r.dates[0]).toMatchObject({ label: "2027/1/10(日)", deadline: true });
    expect(r.summary).toContain("期限：2027/1/10(日)まで");
  });

  it("レシピの分量（1/2）を日付と間違えない", () => {
    const r = summarize("無水カレー\n材料 4人分\n玉ねぎ 2個\n塩 小さじ1/2\nトマト缶 1缶", SAVED);
    expect(r.kind).toBe("レシピ");
    expect(r.dates).toEqual([]);
    expect(r.summary).toBe("【レシピ】無水カレー");
  });

  it("ありえない日付・電話番号は拾わない", () => {
    const r = summarize("お問い合わせ\n03-1234-5678\n2/30 13/1", SAVED);
    expect(r.dates).toEqual([]);
  });

  it("文字がない・雑音だけのとき", () => {
    expect(summarize("", SAVED).summary).toBe(NO_TEXT);
    expect(summarize("9:41\n|| -- ..", SAVED).summary).toBe(NO_TEXT);
  });
});

describe("文字認識の癖", () => {
  it("「/」が抜けた期限と「\\」と読まれた円記号を補う（実際の読み取り結果）", () => {
    const r = summarize("カフェ SOKO\nドリンク1杯無料クーポン\n有効期限131まで\n\\500相当", SAVED);
    expect(r.summary).toBe("【クーポン】カフェ SOKO\n期限：2027/1/31(日)まで\n金額：500円");
  });
  it("期限の言葉がなければ、3〜4桁の数字を日付とみなさない", () => {
    expect(summarize("会員番号 1231\n合計 500", SAVED).dates).toEqual([]);
  });
});
