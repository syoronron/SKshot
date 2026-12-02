import Link from "next/link";
import { redirect } from "next/navigation";
import { readPassword } from "@/lib/config";
import { LIMIT, WINDOW_MIN } from "@/lib/rate-limit";
import { isSignedIn } from "@/lib/server";

const MESSAGES: Record<string, string> = {
  wrong: "パスワードが違います。",
  locked: `続けて${LIMIT}回まちがえたため、${WINDOW_MIN}分ほどログインできません。時間をおいてお試しください。`,
  "not-configured": "パスワード（APP_PASSWORD）がまだ設定されていません。",
};

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const next = q.next?.startsWith("/") && !q.next.startsWith("//") ? q.next : "/";
  if (await isSignedIn()) redirect(next);
  const configured = readPassword() !== null;
  const error = q.error ? MESSAGES[q.error] : null;

  return (
    <div className="auth">
      <div className="auth-card">
        <h1>SKshot</h1>
        <p className="subtitle">スクリーンショットの保存・管理・リマインド</p>
        <hr />
        {configured ? (
          <form action="/api/session" method="post" className="auth-form">
            <input type="hidden" name="next" value={next} />
            <label htmlFor="password">パスワード</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary" type="submit">
              ログイン
            </button>
          </form>
        ) : (
          <div className="box">
            <p>
              <strong>まだ使える状態になっていません。</strong>
            </p>
            <p>環境変数 APP_PASSWORD（8文字以上）を設定してください。</p>
          </div>
        )}
        <p className="auth-foot">
          <Link href="/setup">設定の状態を確認する</Link>
        </p>
      </div>
    </div>
  );
}
