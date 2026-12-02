/**
 * ログインの試行回数の制限。
 * 同じ接続元から WINDOW_MIN 分のあいだに LIMIT 回まちがえると、その時間が終わるまで受け付けない。
 * サーバーのメモリに置く簡易版（サーバーが入れ替わると数え直しになる）。
 */
export const LIMIT = 8;
export const WINDOW_MIN = 15;

type Bucket = { start: number; failures: number };
const buckets = new Map<string, Bucket>();

function current(key: string, now: number): Bucket {
  const b = buckets.get(key);
  if (b && now - b.start < WINDOW_MIN * 60_000) return b;
  const fresh = { start: now, failures: 0 };
  buckets.set(key, fresh);
  return fresh;
}

/** 受け付けないなら、あと何分待てばよいか */
export function blockedFor(key: string, now = Date.now()): number | null {
  const b = current(key, now);
  if (b.failures < LIMIT) return null;
  return Math.max(1, Math.ceil((b.start + WINDOW_MIN * 60_000 - now) / 60_000));
}

export function noteFailure(key: string, now = Date.now()): void {
  current(key, now).failures++;
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (now - b.start >= WINDOW_MIN * 60_000) buckets.delete(k);
  }
}

export function noteSuccess(key: string): void {
  buckets.delete(key);
}
