/** スワイプを離した位置から、削除するか戻すかを決める */
export function swipeOutcome(dx: number, rowWidth: number): "delete" | "reset" {
  const threshold = Math.max(80, rowWidth * 0.35);
  return dx <= -threshold ? "delete" : "reset";
}

export type Preset = { label: string; at: number };

function at(base: Date, dayOffset: number, hour: number): number {
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

/** リマインドの選択肢。今の時刻から見て過去になるものは出さない */
export function reminderPresets(now: Date): Preset[] {
  const presets: Preset[] = [{ label: "1時間後", at: now.getTime() + 60 * 60 * 1000 }];
  if (now.getHours() < 19) presets.push({ label: "今夜 20:00", at: at(now, 0, 20) });
  presets.push({ label: "明日 9:00", at: at(now, 1, 9) });
  const daysToSat = (6 - now.getDay() + 7) % 7 || 7;
  presets.push({ label: "週末 10:00", at: at(now, daysToSat, 10) });
  presets.push({ label: "1週間後", at: at(now, 7, 9) });
  return presets;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const hm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;

/** 例: 「今日 20:00」「明日 9:00」「12/5(土) 9:00」 */
export function formatWhen(ms: number, now: Date): string {
  const d = new Date(ms);
  const dayDiff = Math.round((at(d, 0, 0) - at(now, 0, 0)) / 86_400_000);
  if (dayDiff === 0) return `今日 ${hm(d)}`;
  if (dayDiff === 1) return `明日 ${hm(d)}`;
  if (dayDiff === -1) return `昨日 ${hm(d)}`;
  const md = `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})`;
  return d.getFullYear() === now.getFullYear()
    ? `${md} ${hm(d)}`
    : `${d.getFullYear()}/${md} ${hm(d)}`;
}

/** <input type="datetime-local"> の値 ⇔ ミリ秒（ローカル時刻） */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function fromLocalInput(value: string): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}
