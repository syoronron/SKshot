import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readPassword } from "./config";
import { SESSION_COOKIE, verifySession } from "./session";
import { getStore, type Store } from "./store";

export async function isSignedIn(): Promise<boolean> {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value, readPassword());
}

/** 画面用：ログインしていなければログイン画面へ */
export async function requireSignedInPage(next = "/"): Promise<void> {
  if (!(await isSignedIn())) redirect(`/login?next=${encodeURIComponent(next)}`);
}

/**
 * API 用：ログインと保存先を確かめる。
 * 使えるなら store、使えないなら返すべき Response。
 */
export async function apiContext(): Promise<{ store: Store } | { response: Response }> {
  if (!(await isSignedIn())) {
    return { response: Response.json({ error: "ログインが必要です" }, { status: 401 }) };
  }
  const store = await getStore();
  if (!store) {
    return {
      response: Response.json(
        { error: "保存先（Supabase）が設定されていません。/setup で確認してください" },
        { status: 503 },
      ),
    };
  }
  return { store };
}

export const serverError = (e: unknown) => {
  console.error(e);
  return Response.json(
    { error: "サーバーで問題が起きました。時間をおいてもう一度お試しください" },
    { status: 500 },
  );
};
