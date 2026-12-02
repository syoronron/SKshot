import { demoApi } from "./demoApi.ts";

export type Screenshot = {
  id: string;
  url: string;
  mime: string;
  size: number;
  memo: string;
  createdAt: number;
  remindAt: number | null;
  remindedAt: number | null;
};

export type View = "all" | "reminders";

/** サーバーなしのデモ版（Artifact 用）としてビルドしたとき true */
export const DEMO = import.meta.env.VITE_DEMO === "1";

async function ok(res: Response): Promise<Response> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res;
}

const serverApi = {
  list: async (view: View): Promise<Screenshot[]> =>
    (
      await ok(await fetch(`/api/screenshots${view === "reminders" ? "?view=reminders" : ""}`))
    ).json(),

  upload: async (files: File[]): Promise<{ saved: Screenshot[]; rejected: string[] }> => {
    const form = new FormData();
    for (const f of files) form.append("files", f);
    const res = await fetch("/api/screenshots", { method: "POST", body: form });
    return res.json();
  },

  update: async (id: string, patch: { memo?: string; remindAt?: number | null }) =>
    (
      await ok(
        await fetch(`/api/screenshots/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }),
      )
    ).json() as Promise<Screenshot>,

  remove: async (id: string) => {
    await ok(await fetch(`/api/screenshots/${id}`, { method: "DELETE" }));
  },

  restore: async (id: string) => {
    await ok(await fetch(`/api/screenshots/${id}/restore`, { method: "POST" }));
  },
};

export const api: typeof serverApi & { tick?: (now: number) => Promise<Screenshot[]> } = DEMO
  ? demoApi
  : serverApi;

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

export const pushSupported = () =>
  !DEMO && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function isPushSubscribed(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) !== null;
}

/** 通知を許可してもらい、プッシュ購読をサーバーに登録する */
export async function subscribePush(): Promise<boolean> {
  if (!pushSupported()) return false;
  if ((await Notification.requestPermission()) !== "granted") return false;
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await (await ok(await fetch("/api/push/key"))).json();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  await ok(
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub),
    }),
  );
  return true;
}
