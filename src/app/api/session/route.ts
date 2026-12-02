import { cookies, headers } from "next/headers";
import { readPassword } from "@/lib/config";
import { blockedFor, noteFailure, noteSuccess } from "@/lib/rate-limit";
import { SESSION_COOKIE, issueSession, passwordMatches, sessionCookieOptions } from "@/lib/session";

/** ログイン後の移動先は、このサイトの中だけにする */
function safeNext(value: FormDataEntryValue | null): string {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\\\") ? v : "/";
}

const back = (request: Request, error: string, next: string) =>
  Response.redirect(
    new URL(`/login?error=${error}&next=${encodeURIComponent(next)}`, request.url),
    303,
  );

/** ログイン（ログイン画面のフォームから送られる） */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const next = safeNext(form?.get("next") ?? null);
  const password = readPassword();
  if (!password) return back(request, "not-configured", next);

  const h = await headers();
  const client = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
  if (blockedFor(client)) return back(request, "locked", next);

  if (!passwordMatches(String(form?.get("password") ?? ""), password)) {
    noteFailure(client);
    await new Promise((r) => setTimeout(r, 600)); // 総当たりを遅くする
    return back(request, blockedFor(client) ? "locked" : "wrong", next);
  }
  noteSuccess(client);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await issueSession(password), sessionCookieOptions);
  return Response.redirect(new URL(next, request.url), 303);
}

/** ログアウト */
export async function DELETE() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  return new Response(null, { status: 204 });
}
