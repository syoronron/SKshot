// ブラウザからサーバーの API を呼ぶ（ログイン済みの Cookie が自動で付く）
export type Screenshot = {
  id: string;
  url: string;
  mime: string;
  size: number;
  memo: string;
  createdAt: number;
  remindAt: number | null;
  remindedAt: number | null;
  text: string;
  summary: string;
  analyzedAt: number | null;
};

export type View = "all" | "reminders";

/** サーバー側の上限（src/lib/screenshots.ts の MAX_UPLOAD_BYTES）と合わせる */
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

async function ok(res: Response): Promise<Response> {
  if (res.status === 401) {
    // ログインの期限切れなど。ログイン画面へ戻す
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- ログイン状態が変わったので、画面を読み込み直す
    location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    throw new Error("ログインが必要です");
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res;
}

const json = (body: unknown): RequestInit => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** 上限を超える画像は、JPEG に描き直して小さくする（縦横を少しずつ縮める） */
async function shrink(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_BYTES || !/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    let scale = 1;
    for (let i = 0; i < 6; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
      if (blob && blob.size <= MAX_UPLOAD_BYTES)
        return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
          type: "image/jpeg",
          lastModified: file.lastModified,
        });
      scale *= 0.8;
    }
  } catch {
    // 読めない画像はそのまま送り、サーバーの判定に任せる
  }
  return file;
}

export const api = {
  list: async (): Promise<Screenshot[]> => (await ok(await fetch("/api/screenshots"))).json(),

  /** 1枚ずつ送る（1回の送信を小さく保つため） */
  upload: async (files: File[]): Promise<{ saved: Screenshot[]; rejected: string[] }> => {
    const saved: Screenshot[] = [];
    const rejected: string[] = [];
    for (const original of files) {
      const file = await shrink(original);
      const form = new FormData();
      form.append("files", file);
      const res = await fetch("/api/screenshots", { method: "POST", body: form });
      if (res.status === 401 || res.status >= 500) await ok(res);
      const body = (await res.json()) as { saved: Screenshot[]; rejected: string[] };
      saved.push(...body.saved);
      rejected.push(...body.rejected);
    }
    return { saved, rejected };
  },

  update: async (
    id: string,
    patch: {
      memo?: string;
      remindAt?: number | null;
      analysis?: { text: string; summary: string };
    },
  ) =>
    (
      await ok(await fetch(`/api/screenshots/${id}`, { method: "PATCH", ...json(patch) }))
    ).json() as Promise<Screenshot>,

  remove: async (id: string) => {
    await ok(await fetch(`/api/screenshots/${id}`, { method: "DELETE" }));
  },

  restore: async (id: string) => {
    await ok(await fetch(`/api/screenshots/${id}/restore`, { method: "POST" }));
  },

  logout: async () => {
    await fetch("/api/session", { method: "DELETE" });
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- ログイン状態が変わったので、画面を読み込み直す
    location.href = "/login";
  },
};

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

export const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export async function isPushSubscribed(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) !== null;
}

/** 通知を許可してもらい、プッシュ購読をサーバーに登録する */
export async function subscribePush(): Promise<boolean> {
  if (!pushSupported()) return false;
  const { publicKey } = (await (await ok(await fetch("/api/push/key"))).json()) as {
    publicKey: string | null;
  };
  if (!publicKey) return false; // サーバーに通知の鍵が設定されていない
  if ((await Notification.requestPermission()) !== "granted") return false;
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  await ok(await fetch("/api/push/subscribe", { method: "POST", ...json(sub) }));
  return true;
}
