import Link from "next/link";
import { connection } from "next/server";
import { isHosted, readSupabaseSettings, setupItems } from "@/lib/config";
import { checkSupabase } from "@/lib/store/supabase";

const LABEL = { ok: "設定済み", missing: "未設定", invalid: "要確認" } as const;

/** 設定の点検（値そのものは表示しない） */
export default async function Setup() {
  await connection(); // 毎回、今の状態を確かめる
  const items = setupItems();
  const settings = readSupabaseSettings();
  const db = settings ? await checkSupabase(settings) : null;
  const local = !settings && !isHosted();

  return (
    <div className="auth">
      <div className="auth-card wide">
        <h1>設定の状態</h1>
        <p className="subtitle">環境変数とデータベースの点検。値そのものは表示しません。</p>
        <hr />
        <table className="setup-table">
          <thead>
            <tr>
              <th>項目</th>
              <th>状態</th>
              <th>内容</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.name}>
                <td className="mono">
                  {it.name}
                  {!it.required && <span className="muted">（任意）</span>}
                </td>
                <td>
                  <span className={`state ${it.state}`}>{LABEL[it.state]}</span>
                </td>
                <td>{it.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="box">
          <p>
            <strong>データベース：</strong>
            {settings
              ? db
                ? db
                : "接続できました。表と画像の保存場所も用意できています。"
              : local
                ? "Supabase が未設定のため、この端末の data/ フォルダに保存します（手元での開発用）。"
                : "Supabase が未設定です。公開した環境では Supabase が必要です。"}
          </p>
        </div>
        <p className="auth-foot">
          <Link href="/">アプリへ</Link>
        </p>
      </div>
    </div>
  );
}
