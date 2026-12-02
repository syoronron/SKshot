/**
 * ログインの記録（セッション）。
 *
 * Cookie の中身は「発行日時.署名」。署名は APP_PASSWORD を鍵にした HMAC-SHA256。
 * - Cookie にパスワードは入らない
 * - 期限（90日）を過ぎた Cookie は無効
 * - APP_PASSWORD を変えると、すべての端末がログアウトされる
 * Web Crypto を使うので、proxy でもルートハンドラーでも同じコードで確かめられる。
 */
export const SESSION_COOKIE = "skshot.sid";
export const SESSION_DAYS = 90;
const SESSION_MS = SESSION_DAYS * 86_400_000;

const enc = new TextEncoder();

function toBase64Url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(secret: string, issuedAt: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, enc.encode(`skshot:${issuedAt}`)));
}

/** 長さが同じなら、どこで違っても同じ時間をかけて比べる */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function issueSession(secret: string, now = Date.now()): Promise<string> {
  return `${now}.${await sign(secret, now)}`;
}

export async function verifySession(
  value: string | undefined,
  secret: string | null,
  now = Date.now(),
): Promise<boolean> {
  if (!value || !secret) return false;
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const issuedAt = Number(value.slice(0, dot));
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now + 60_000 || now - issuedAt > SESSION_MS)
    return false;
  return sameText(value.slice(dot + 1), await sign(secret, issuedAt));
}

export function passwordMatches(input: string, password: string | null): boolean {
  return password !== null && sameText(input, password);
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 86_400,
  secure: process.env.NODE_ENV === "production",
};
