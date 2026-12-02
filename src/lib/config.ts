/**
 * 環境変数の読み取りと、設定画面（/setup）に出す点検結果。
 * 値そのもの（キーやパスワード）は点検結果に含めない。
 */

export type SupabaseSettings = { url: string; secretKey: string };

export type SetupItem = {
  name: string;
  required: boolean;
  state: "ok" | "missing" | "invalid";
  /** 何のための設定か／どう直すか（値は含めない） */
  note: string;
};

const env = (name: string) => (process.env[name] ?? "").trim().replace(/^["']|["']$/g, "");

/** Supabase の URL として使える形か。末尾の / や /rest/v1 は取り除く */
export function normalizeSupabaseUrl(raw: string): string | null {
  if (!raw) return null;
  let value = raw.replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1")
      return null;
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** サーバー用の秘密鍵として使えるか。間違えやすい鍵は理由を返す */
export function secretKeyProblem(key: string): string | null {
  if (!key) return "未設定です";
  if (/\s/.test(key)) return "空白や改行が入っています。キーだけを貼り直してください";
  if (key.startsWith("sb_publishable_"))
    return "公開用の Publishable key です。Secret key（sb_secret_…）を使ってください";
  if (key.startsWith("http"))
    return "URL が入っています。SUPABASE_URL と取り違えていないか確認してください";
  if (key.startsWith("sb_secret_") || key.split(".").length === 3) return null;
  return "Supabase の Secret key の形ではありません";
}

export function readSupabaseSettings(): SupabaseSettings | null {
  const url = normalizeSupabaseUrl(env("SUPABASE_URL"));
  const secretKey = env("SUPABASE_SECRET_KEY");
  if (!url || secretKeyProblem(secretKey)) return null;
  return { url, secretKey };
}

export const MIN_PASSWORD = 8;
export const MIN_CRON_SECRET = 24;

export function readPassword(): string | null {
  const p = env("APP_PASSWORD");
  return p.length >= MIN_PASSWORD ? p : null;
}

/** iPhone のショートカットから保存するときの合言葉（任意。未設定ならその入口は使えない） */
export function readShortcutToken(): string | null {
  const t = env("SHORTCUT_TOKEN");
  return t.length >= MIN_CRON_SECRET ? t : null;
}

export function readCronSecret(): string | null {
  const s = env("CRON_SECRET");
  return s.length >= MIN_CRON_SECRET ? s : null;
}

export function readVapid(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = env("VAPID_PUBLIC_KEY");
  const privateKey = env("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) return null;
  const subject = env("VAPID_SUBJECT") || "mailto:admin@example.com";
  return { publicKey, privateKey, subject };
}

/** Vercel など、手元以外で動いているか（手元用の保存先を使わないため） */
export const isHosted = () => !!process.env.VERCEL;

export function setupItems(): SetupItem[] {
  const urlRaw = env("SUPABASE_URL");
  const key = env("SUPABASE_SECRET_KEY");
  const keyProblem = secretKeyProblem(key);
  const pw = env("APP_PASSWORD");
  const cron = env("CRON_SECRET");
  const vapidPub = env("VAPID_PUBLIC_KEY");
  const vapidPriv = env("VAPID_PRIVATE_KEY");
  return [
    {
      name: "SUPABASE_URL",
      required: true,
      state: !urlRaw ? "missing" : normalizeSupabaseUrl(urlRaw) ? "ok" : "invalid",
      note: "Supabase の Project URL（https://○○○.supabase.co）",
    },
    {
      name: "SUPABASE_SECRET_KEY",
      required: true,
      state: !key ? "missing" : keyProblem ? "invalid" : "ok",
      note:
        keyProblem && key ? keyProblem : "Supabase の Secret key（sb_secret_…）。公開しないこと",
    },
    {
      name: "APP_PASSWORD",
      required: true,
      state: !pw ? "missing" : pw.length >= MIN_PASSWORD ? "ok" : "invalid",
      note: `ログインのパスワード（${MIN_PASSWORD}文字以上）`,
    },
    {
      name: "CRON_SECRET",
      required: true,
      state: !cron ? "missing" : cron.length >= MIN_CRON_SECRET ? "ok" : "invalid",
      note: `リマインドの定期実行を確かめる合言葉（${MIN_CRON_SECRET}文字以上のランダムな文字列）`,
    },
    {
      name: "SHORTCUT_TOKEN",
      required: false,
      state: !env("SHORTCUT_TOKEN") ? "missing" : readShortcutToken() ? "ok" : "invalid",
      note: `iPhone のショートカットから保存するときの合言葉（${MIN_CRON_SECRET}文字以上）。未設定ならショートカットは使えない`,
    },
    {
      name: "VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY",
      required: false,
      state: vapidPub && vapidPriv ? "ok" : "missing",
      note: "プッシュ通知の鍵。未設定だと通知は届かない（リマインドの記録はされる）",
    },
  ];
}
