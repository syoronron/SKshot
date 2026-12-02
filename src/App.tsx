import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  isPushSubscribed,
  pushSupported,
  subscribePush,
  type Screenshot,
  type View,
} from "./api.ts";
import { Detail } from "./Detail.tsx";
import { SwipeRow } from "./SwipeRow.tsx";
import { formatWhen } from "./logic.ts";

type Toast = { message: string; undo?: () => void };

// 共有メニューから保存した直後 (?shared=n) と通知から開いたとき (?open=id)
const initialParams = new URLSearchParams(location.search);
const sharedCount = initialParams.get("shared");
const initialToast: Toast | null =
  sharedCount !== null ? { message: `${sharedCount}件保存しました` } : null;
const initialOpenId = initialParams.get("open");

export function App() {
  const [view, setView] = useState<View>("all");
  const [items, setItems] = useState<Screenshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [toast, setToast] = useState<Toast | null>(initialToast);
  const [pushOn, setPushOn] = useState(true);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const showToast = setToast;

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const reload = useCallback(async () => {
    try {
      setItems(await api.list(view));
    } catch {
      showToast({ message: "読み込みに失敗しました" });
    }
  }, [view, showToast]);

  useEffect(() => {
    let cancelled = false;
    api
      .list(view)
      .then((xs) => !cancelled && setItems(xs))
      .catch(() => !cancelled && showToast({ message: "読み込みに失敗しました" }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [view, showToast]);

  useEffect(() => {
    if (location.search) history.replaceState(null, "", "/");
    void isPushSubscribed().then(setPushOn);
  }, []);

  const upload = useCallback(
    async (files: File[]) => {
      const images = files.filter((f) => f.type.startsWith("image/"));
      if (images.length === 0) return;
      try {
        const { saved, rejected } = await api.upload(images);
        showToast({
          message: `${saved.length}件保存しました${rejected.length ? `（${rejected.length}件は非対応の形式）` : ""}`,
        });
        await reload();
      } catch {
        showToast({ message: "保存に失敗しました" });
      }
    },
    [reload, showToast],
  );

  // 貼り付け（Ctrl+V / ⌘V）とドラッグ&ドロップで保存
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        void upload(files);
      }
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      void upload([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [upload]);

  const remove = async (id: string) => {
    setItems((xs) => xs.filter((x) => x.id !== id));
    setOpenId(null);
    try {
      await api.remove(id);
      showToast({
        message: "削除しました",
        undo: async () => {
          await api.restore(id);
          setToast(null);
          await reload();
        },
      });
    } catch {
      showToast({ message: "削除に失敗しました" });
      await reload();
    }
  };

  const update = async (id: string, patch: { memo?: string; remindAt?: number | null }) => {
    try {
      const updated = await api.update(id, patch);
      setItems((xs) => xs.map((x) => (x.id === id ? updated : x)));
      if (patch.remindAt !== undefined) {
        if (view === "reminders") await reload();
        if (!patch.remindAt) return showToast({ message: "リマインドを解除しました" });
        // 初めてリマインドを設定したときに通知の許可を求める
        const notifiable = pushOn || (pushSupported() && (await enablePush(true)));
        showToast({
          message: `${formatWhen(patch.remindAt, new Date())} にリマインドします${notifiable ? "" : "（通知はオフです）"}`,
        });
      }
    } catch {
      showToast({ message: "更新に失敗しました" });
    }
  };

  const enablePush = async (silent = false): Promise<boolean> => {
    const ok = await subscribePush().catch(() => false);
    setPushOn(ok);
    if (!ok && !silent)
      showToast({ message: "通知を有効にできませんでした。ブラウザの通知設定を確認してください" });
    return ok;
  };

  const now = new Date();
  const opened = items.find((x) => x.id === openId);

  return (
    <div className={`app ${dragging ? "dragging" : ""}`}>
      <header className="top">
        <h1 className="logo">
          SKshop <small>スクショップ</small>
        </h1>
        <button className="primary" onClick={() => fileInput.current?.click()}>
          ＋ 追加
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void upload([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </header>

      {!pushOn && pushSupported() && (
        <button className="banner" onClick={() => void enablePush()}>
          通知をオンにすると、リマインドが届きます
        </button>
      )}

      <nav className="tabs" role="tablist">
        {(["all", "reminders"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            className={view === v ? "active" : ""}
            onClick={() => setView(v)}
          >
            {v === "all" ? "すべて" : "リマインド"}
          </button>
        ))}
      </nav>

      <main>
        {!loading && items.length === 0 && (
          <div className="empty">
            {view === "all" ? (
              <>
                <span className="count" aria-hidden="true">
                  0
                </span>
                <p className="title">スクショを保存しましょう</p>
                <p className="muted">
                  「＋ 追加」、貼り付け、ドラッグ&ドロップ、スマホの共有メニューから保存できます
                </p>
              </>
            ) : (
              <>
                <p className="title">リマインド予定はありません</p>
                <p className="muted">スクショを開いて、思い出したい日時を選んでください</p>
              </>
            )}
          </div>
        )}
        <ul className="list">
          {items.map((item) => {
            const overdue = item.remindAt !== null && item.remindAt <= now.getTime();
            return (
              <li key={item.id}>
                <SwipeRow
                  label={item.memo || "スクリーンショット"}
                  onOpen={() => setOpenId(item.id)}
                  onDelete={() => void remove(item.id)}
                >
                  <img className="thumb" src={item.url} alt="" loading="lazy" draggable={false} />
                  <div className="meta">
                    <p className={`memo ${item.memo ? "" : "none"}`}>{item.memo || "メモなし"}</p>
                    <p className="date">{formatWhen(item.createdAt, now)} に保存</p>
                    {item.remindAt && (
                      <span className={`badge ${overdue ? "overdue" : ""}`}>
                        {formatWhen(item.remindAt, now)}
                      </span>
                    )}
                  </div>
                </SwipeRow>
              </li>
            );
          })}
        </ul>
        {items.length > 0 && <p className="hint muted small">左にスワイプで削除</p>}
      </main>

      {opened && (
        <Detail
          key={opened.id}
          item={opened}
          onClose={() => setOpenId(null)}
          onUpdate={(patch) => void update(opened.id, patch)}
          onDelete={() => void remove(opened.id)}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && (
            <button className="ghost" onClick={toast.undo}>
              元に戻す
            </button>
          )}
        </div>
      )}
    </div>
  );
}
