import { NextResponse, type NextRequest } from "next/server";
import { readPassword } from "@/lib/config";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * ログインしていないアクセスを止める。
 * - 画面はログイン画面へ移動（ログイン後に元の画面へ戻れるよう next を付ける）
 * - API は 401
 * 各ルートハンドラーの中でも、念のためもう一度ログインを確かめている。
 */
export async function proxy(request: NextRequest) {
  const ok = await verifySession(request.cookies.get(SESSION_COOKIE)?.value, readPassword());
  if (ok) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/") || pathname.startsWith("/files/")) {
    return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url, 303);
}

export const config = {
  // ログイン画面・設定の点検・定期実行・ショートカット（合言葉で確かめる）・PWA と文字読み取りのファイル・Next の内部ファイルは対象外
  matcher: [
    "/((?!login|setup|api/session|api/cron|api/shortcut|_next/static|_next/image|manifest.webmanifest|sw.js|ocr/|icon|apple-touch-icon|favicon).*)",
  ],
};
