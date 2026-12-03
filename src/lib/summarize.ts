/**
 * スクショから読み取った文字を、決まったルールで短く要約する（AI は使わない）。
 * - 種類（クーポン・チケットなど）をキーワードで推し量る
 * - 見出しになる1行、日付（期限かどうか）、金額を取り出す
 * 出力は2〜3行の日本語。
 */

export type SummaryResult = {
  kind: string | null;
  headline: string | null;
  dates: { at: number; label: string; deadline: boolean }[];
  prices: string[];
  /** 画面に出す要約（改行区切り） */
  summary: string;
};

export const NO_TEXT = "文字が読み取れませんでした";
/** サーバーの上限（MAX_TEXT）と同じ */
export const MAX_TEXT_CLIENT = 5000;

const JA = "\\u3040-\\u30ff\\u3400-\\u9fff\\uff66-\\uff9f\\u3000-\\u303f";

/** 文字認識の結果を整える：全角英数を半角に、日本語の文字のあいだの空白を消す、空行を消す */
export function normalizeOcr(text: string): string {
  return (
    text
      .normalize("NFKC")
      // 文字認識は「¥」を「\」と読むことが多い
      .replace(/\\(?=\s?\d)/g, "¥")
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(new RegExp(`(?<=[${JA}])[ \\t]+(?=[${JA}0-9])`, "g"), "")
          .replace(new RegExp(`(?<=[0-9])[ \\t]+(?=[${JA}])`, "g"), "")
          .replace(/[ \t]+/g, " ")
          .trim(),
      )
      .filter((l) => l.length > 0)
      .join("\n")
  );
}

/** ステータスバー（時刻・電波・電池）や、記号ばかりの行 */
function isNoise(line: string): boolean {
  if (line.length < 3) return true;
  if (/^\d{1,2}:\d{2}(\s|$)/.test(line) && line.length < 20) return true;
  if (/(\d{1,3}\s?%|LTE|5G|4G|Wi-?Fi)/i.test(line) && line.length < 16) return true;
  const meaningful = line.match(new RegExp(`[A-Za-z${JA}]`, "g"))?.length ?? 0;
  return meaningful / line.length < 0.4;
}

const KINDS: [string, RegExp][] = [
  [
    "クーポン",
    /クーポン|割引|値引|\d+\s?%\s?(オフ|OFF|off)|\d+円\s?(オフ|引き)|無料券|ポイント\d+倍/g,
  ],
  ["チケット", /チケット|入場|開場|開演|座席|整理番号|公演|ライブ/g],
  ["予約", /予約|受付番号|チェックイン|来店日/g],
  ["レシピ", /材料|大さじ|小さじ|作り方|レシピ|\d+人分/g],
  ["買い物", /税込|カートに|ご注文|注文番号|送料|購入|お届け/g],
  ["場所", /〒\s?\d{3}-?\d{4}|丁目|番地|徒歩\d+分|駅から|出口/g],
  ["お知らせ", /お知らせ|締切|締め切り|応募|申込|申し込み|募集/g],
];

function guessKind(text: string): string | null {
  let best: [string, number] | null = null;
  for (const [kind, re] of KINDS) {
    const n = text.match(re)?.length ?? 0;
    if (n > 0 && (!best || n > best[1])) best = [kind, n];
  }
  return best?.[0] ?? null;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const DEADLINE_AFTER = /^\s?\(?[日月火水木金土]?\)?\s?(\d{1,2}:\d{2})?\s?(まで|迄|締切|〆切|期限)/;
const DEADLINE_BEFORE = /(期限|締切|締め切り|有効期間|有効期限|〆切|まで)[:：\s]*$/;

/** 日付を取り出す。年がなければ、保存日に近い年（60日以上前になるなら翌年）とみなす */
function findDates(text: string, kind: string | null, savedAt: number) {
  const found: SummaryResult["dates"] = [];
  const base = new Date(savedAt);
  const re =
    /(?:(\d{4})\s?[\/年.-]\s?)?(\d{1,2})\s?[\/月]\s?(\d{1,2})\s?日?\s?(?:\(([日月火水木金土])\))?\s?(?:(\d{1,2}):(\d{2}))?/g;
  for (const m of text.matchAll(re)) {
    const before = text.slice(Math.max(0, m.index - 8), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
    // レシピの「1/2カップ」や分数、電話番号・日付以外の数字の並びを避ける
    if (kind === "レシピ" && !m[1] && !/月/.test(m[0])) continue;
    if (/[\d\/.-]$/.test(before) || /^[\d\/]/.test(after)) continue;
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    let year = m[1] ? Number(m[1]) : base.getFullYear();
    const hour = m[5] ? Number(m[5]) : null;
    const minute = m[6] ? Number(m[6]) : 0;
    if (hour !== null && hour > 23) continue;
    let d = new Date(year, month - 1, day, hour ?? 0, minute);
    if (d.getMonth() !== month - 1) continue; // 2/30 など
    if (!m[1] && d.getTime() < savedAt - 60 * 86_400_000) {
      year += 1;
      d = new Date(year, month - 1, day, hour ?? 0, minute);
    }
    const deadline = DEADLINE_AFTER.test(after) || DEADLINE_BEFORE.test(before);
    const label =
      `${year !== base.getFullYear() ? `${year}/` : ""}${month}/${day}(${WEEK[d.getDay()]})` +
      (hour !== null ? ` ${hour}:${String(minute).padStart(2, "0")}` : "");
    if (!found.some((f) => f.label === label)) found.push({ at: d.getTime(), label, deadline });
  }
  // 文字認識で「/」が抜けた期限（「有効期限 131まで」→ 1/31）。期限の言葉に挟まれたときだけ読む
  for (const m of text.matchAll(/(期限|締切|〆切)[:：\s]*(\d{3,4})\s?(まで|迄)/g)) {
    const digits = m[2];
    const month = Number(digits.length === 3 ? digits.slice(0, 1) : digits.slice(0, 2));
    const day = Number(digits.length === 3 ? digits.slice(1) : digits.slice(2));
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    let year = base.getFullYear();
    let d = new Date(year, month - 1, day);
    if (d.getMonth() !== month - 1) continue;
    if (d.getTime() < savedAt - 60 * 86_400_000) d = new Date(++year, month - 1, day);
    const label = `${year !== base.getFullYear() ? `${year}/` : ""}${month}/${day}(${WEEK[d.getDay()]})`;
    if (!found.some((f) => f.label === label))
      found.push({ at: d.getTime(), label, deadline: true });
  }
  return found;
}

function findPrices(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/[¥￥]\s?([\d,]{1,9})|([\d,]{1,9})\s?円/g)) {
    const digits = (m[1] ?? m[2]).replace(/,/g, "");
    if (!digits || Number(digits) === 0) continue;
    const label = `${Number(digits).toLocaleString("ja-JP")}円`;
    if (!out.includes(label)) out.push(label);
    if (out.length >= 2) break;
  }
  return out;
}

/** 見出し：雑音でなく、日付や金額だけでもない最初の行 */
function findHeadline(lines: string[]): string | null {
  for (const line of lines) {
    if (isNoise(line)) continue;
    const stripped = line.replace(/[\d\/:年月日()（）¥￥,円.\s-]/g, "");
    if (stripped.length < 3) continue;
    return line.length > 32 ? `${line.slice(0, 31)}…` : line;
  }
  return null;
}

export function summarize(rawText: string, savedAt: number): SummaryResult {
  const text = normalizeOcr(rawText);
  if (!text) return { kind: null, headline: null, dates: [], prices: [], summary: NO_TEXT };
  const lines = text.split("\n");
  const kind = guessKind(text);
  const headline = findHeadline(lines);
  const dates = findDates(text, kind, savedAt);
  const prices = findPrices(text);

  const out: string[] = [];
  if (kind && headline) out.push(`【${kind}】${headline}`);
  else if (headline) out.push(headline);
  else if (kind) out.push(`【${kind}】`);
  const deadline = dates.find((d) => d.deadline);
  if (deadline) out.push(`期限：${deadline.label}まで`);
  const others = dates.filter((d) => d !== deadline).slice(0, deadline ? 1 : 2);
  if (others.length) out.push(`日時：${others.map((d) => d.label).join("、")}`);
  if (prices.length) out.push(`金額：${prices.join("、")}`);
  if (out.length === 0) out.push(NO_TEXT);
  return { kind, headline, dates, prices, summary: out.join("\n") };
}
