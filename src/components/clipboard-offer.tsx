"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * コピー中の画像（スクショなど）を見つけて「SKshotに追加しますか？」と提案するバナー。
 * - SKshot を開いたとき・画面に戻ったときに、クリップボードを確かめる
 * - 読み取りにはブラウザの許可が必要。許可前は「有効にする」バナーを一度だけ出す
 * - 同じ画像は二度提案しない（追加・閉じる・貼り付けた画像は覚えておく）
 * - クリップボードの許可の仕組みがないブラウザ（iPhone の Safari など）では何も出さない
 */
const LAST_KEY = "skshot.clipboard.last";
const ASK_KEY = "skshot.clipboard.ask-dismissed";

type Mode = "none" | "ask" | "auto";
type Offer = { file: File; url: string; hash: string };

const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 保存できなくても、同じ画像をもう一度提案するだけ */
    }
  },
};

async function hashOf(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** クリップボードの画像を1枚読む。なければ null */
async function readClipboardImage(): Promise<Blob | null> {
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith("image/"));
    if (type) return item.getType(type);
  }
  return null;
}

export function ClipboardOffer({ onAdd }: { onAdd: (files: File[]) => Promise<void> }) {
  const [mode, setMode] = useState<Mode>("none");
  const [offer, setOffer] = useState<Offer | null>(null);
  const checking = useRef(false);

  const check = useCallback(async () => {
    if (checking.current || document.visibilityState !== "visible") return;
    checking.current = true;
    try {
      const blob = await readClipboardImage();
      if (!blob) return;
      const hash = await hashOf(blob);
      if (hash === storage.get(LAST_KEY)) return;
      const ext = blob.type.split("/")[1] || "png";
      const file = new File([blob], `clipboard-${Date.now()}.${ext}`, {
        type: blob.type,
        lastModified: Date.now(),
      });
      setOffer((prev) => {
        if (prev?.hash === hash) return prev;
        if (prev) URL.revokeObjectURL(prev.url);
        return { file, url: URL.createObjectURL(file), hash };
      });
    } catch {
      // 許可がない・画像以外・別の画面にいる、などは何もしない
    } finally {
      checking.current = false;
    }
  }, []);

  // 許可の状態を調べる
  useEffect(() => {
    if (!navigator.clipboard?.read || !navigator.permissions?.query) return;
    let status: PermissionStatus | null = null;
    const apply = () => {
      if (!status) return;
      if (status.state === "granted") setMode("auto");
      else if (status.state === "prompt" && !storage.get(ASK_KEY)) setMode("ask");
      else setMode("none");
    };
    navigator.permissions
      .query({ name: "clipboard-read" as PermissionName })
      .then((s) => {
        status = s;
        apply();
        s.addEventListener("change", apply);
      })
      .catch(() => {});
    return () => status?.removeEventListener("change", apply);
  }, []);

  // 許可されていれば、開いたとき・戻ったときに確かめる
  useEffect(() => {
    if (mode !== "auto") return;
    const onVisible = () => void check();
    const first = window.setTimeout(onVisible, 0);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [mode, check]);

  // 自分で貼り付けた画像は、もう提案しない
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) void hashOf(file).then((h) => storage.set(LAST_KEY, h));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const close = (remember: boolean) => {
    if (offer) {
      if (remember) storage.set(LAST_KEY, offer.hash);
      URL.revokeObjectURL(offer.url);
    }
    setOffer(null);
  };

  if (offer) {
    return (
      <div className="offer box" role="region" aria-label="コピーした画像の追加">
        {/* eslint-disable-next-line @next/next/no-img-element -- 端末内の一時的な画像（blob:）を表示するため */}
        <img className="offer-thumb" src={offer.url} alt="コピーした画像" />
        <div className="offer-body">
          <p>
            <strong>コピーした画像があります。</strong>
          </p>
          <p>SKshotに追加しますか？</p>
        </div>
        <div className="offer-actions">
          <button className="btn" onClick={() => close(true)}>
            閉じる
          </button>
          <button
            className="btn primary"
            onClick={() => {
              const file = offer.file;
              close(true);
              void onAdd([file]);
            }}
          >
            追加
          </button>
        </div>
      </div>
    );
  }

  if (mode === "ask") {
    return (
      <div className="offer box" role="region" aria-label="コピーした画像の提案">
        <div className="offer-body">
          <p>
            <strong>スクショをコピーしたら、追加を提案できます。</strong>
          </p>
          <p>有効にすると、SKshot を開いたときにコピー中の画像を確かめます。</p>
        </div>
        <div className="offer-actions">
          <button
            className="btn"
            onClick={() => {
              storage.set(ASK_KEY, "1");
              setMode("none");
            }}
          >
            今はしない
          </button>
          <button
            className="btn primary"
            onClick={() => {
              // ボタンを押したときに読むと、ブラウザが許可を求める
              void readClipboardImage()
                .then(() => setMode("auto"))
                .catch(() => {
                  storage.set(ASK_KEY, "1");
                  setMode("none");
                });
            }}
          >
            有効にする
          </button>
        </div>
      </div>
    );
  }

  return null;
}
