import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEMO,
  api,
  isPushSubscribed,
  pushSupported,
  subscribePush,
  type Screenshot,
  type View,
} from "./api.ts";
import { BarChart, PieChart } from "./Charts.tsx";
import { Detail } from "./Detail.tsx";
import { SwipeRow } from "./SwipeRow.tsx";
import { dailyCounts, formatWhen, reminderStatus } from "./logic.ts";

type Toast = { message: string; undo?: () => void };

// 共有メニューから保存した直後 (?shared=n) と通知から開いたとき (?open=id)
const initialParams = new URLSearchParams(location.search);
const sharedCount = initialParams.get("shared");
const initialToast: Toast | null =
  sharedCount !== null ? { message: `${sharedCount}件保存しました` } : null;
const initialOpenId = initialParams.get("open");
const HOUR = 3_600_000;

export function App() {
  const [view, setView] = useState<View>("all");
  const [items, setItems] = useState<Screenshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [toast, setToast] = useState<Toast | null>(initialToast);
  const [pushOn, setPushOn] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const fileInput = useRef<HTMLInputElement>(null);
  const showToast = setToast;

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const reload = useCallback(async () => {
    try {
      setItems(await api.list("all"));
    } catch {
      showToast({ message: "読み込みに失敗しました" });
    }
  }, [showToast]);

  useEffect(() => {
    let cancelled = false;
    api
      .list("all")
      .then((xs) => !cancelled && setItems(xs))
      .catch(() => !cancelled && showToast({ message: "読み込みに失敗しました" }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  useEffect(() => {
    if (location.search) history.replaceState(null, "", location.pathname);
    void isPushSubscribed().then(setPushOn);
  }, []);

  // 時刻の表示を1分ごとに更新。デモ版は期限の来たリマインドをここで知らせる
  useEffect(() => {
    const tick = async () => {
      setNow(Date.now());
      if (!api.tick) return;
      const due = await api.tick(Date.now()).catch(() => []);
      if (due.length) {
        showToast({ message: `リマインド：${due[0].memo || "保存したスクショを確認しましょう"}` });
        await reload();
      }
    };
    void tick();
    const t = window.setInterval(tick, 30_000);
    return () => window.clearInterval(t);
  }, [reload, showToast]);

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

  const enablePush = async (silent = false): Promise<boolean> => {
    const ok = await subscribePush().catch(() => false);
    setPushOn(ok);
    if (!ok && !silent)
      showToast({ message: "通知を有効にできませんでした。ブラウザの通知設定を確認してください" });
    return ok;
  };

  const update = async (id: string, patch: { memo?: string; remindAt?: number | null }) => {
    try {
      const updated = await api.update(id, patch);
      setItems((xs) => xs.map((x) => (x.id === id ? updated : x)));
      if (patch.remindAt === undefined) return;
      if (!patch.remindAt) return showToast({ message: "リマインドを解除しました" });
      // 初めてリマインドを設定したときに通知の許可を求める（デモ版はアプリ内で知らせる）
      const notifiable = DEMO || pushOn || (pushSupported() && (await enablePush(true)));
      showToast({
        message: `${formatWhen(patch.remindAt, new Date())} にリマインドします${notifiable ? "" : "（通知はオフです）"}`,
      });
    } catch {
      showToast({ message: "更新に失敗しました" });
    }
  };

  const nowDate = new Date(now);
  const reminders = useMemo(
    () => items.filter((x) => x.remindAt !== null).sort((a, b) => a.remindAt! - b.remindAt!),
    [items],
  );
  const shown = view === "reminders" ? reminders : items;
  const status = reminderStatus(items);
  const soon = reminders.filter((x) => !x.remindedAt && x.remindAt! - now < 24 * HOUR).length;
  const opened = items.find((x) => x.id === openId);

  return (
    <div className={`app ${dragging ? "dragging" : ""}`}>
      <header className="titlebar">
        <div className="titlebar-inner">
          <div>
            <h1>スクショップ</h1>
            <p className="subtitle">スクリーンショットの保存・管理・リマインド</p>
          </div>
          <button className="btn primary" onClick={() => fileInput.current?.click()}>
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
        </div>
      </header>

      <div className="layout">
        {(DEMO || (!pushOn && pushSupported())) && (
          <div className="notice box">
            {DEMO ? (
              <p>
                <strong>デモ版です。</strong>
                データはこのブラウザにだけ保存されます。リマインドは通知の代わりに画面下に表示します。
              </p>
            ) : (
              <>
                <p>
                  <strong>通知がオフです。</strong>オンにすると、指定した日時に知らせます。
                </p>
                <button className="btn" onClick={() => void enablePush()}>
                  通知をオンにする
                </button>
              </>
            )}
          </div>
        )}

        <section className="kpis" aria-labelledby="kpiTitle">
          <h2 id="kpiTitle" className="section-title">
            保存の状況
          </h2>
          <dl className="box kpi-grid">
            <div>
              <dt>保存</dt>
              <dd>
                <b>{items.length}</b>件
              </dd>
            </div>
            <div>
              <dt>リマインド予定</dt>
              <dd>
                <b>{status.scheduled}</b>件
              </dd>
            </div>
            <div>
              <dt>通知済み</dt>
              <dd>
                <b>{status.notified}</b>件
              </dd>
            </div>
          </dl>
          {soon > 0 && (
            <p className="alert">
              <strong>
                <u>24時間以内のリマインドが{soon}件</u>
              </strong>
              あります。
            </p>
          )}
        </section>

        <section className="list-section" aria-labelledby="listTitle">
          <div className="list-head">
            <h2 id="listTitle" className="section-title">
              スクショ一覧
            </h2>
            <nav className="tabs" role="tablist" aria-label="表示の切り替え">
              {(["all", "reminders"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={view === v}
                  className={view === v ? "active" : ""}
                  onClick={() => setView(v)}
                >
                  {v === "all" ? `すべて（${items.length}）` : `リマインド（${reminders.length}）`}
                </button>
              ))}
            </nav>
          </div>

          {!loading && shown.length === 0 && (
            <div className="box empty">
              {view === "all" ? (
                <>
                  <h3>まだ保存がありません</h3>
                  <ul>
                    <li>右上の「追加」から画像を選ぶ</li>
                    <li>Ctrl+V（⌘V）で貼り付ける</li>
                    <li>画像をこの画面にドラッグする</li>
                  </ul>
                </>
              ) : (
                <>
                  <h3>リマインドの予定はありません</h3>
                  <ul>
                    <li>一覧からスクショを開く</li>
                    <li>「リマインド」で日時を選ぶ</li>
                  </ul>
                </>
              )}
            </div>
          )}

          <ul className="list">
            {shown.map((item) => {
              const due = item.remindAt !== null && !item.remindedAt && item.remindAt <= now;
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
                      <p className="date">{formatWhen(item.createdAt, nowDate)} に保存</p>
                      {item.remindAt && (
                        <p className="remind">
                          <span className="k">リマインド</span>
                          {due ? (
                            <strong className="due">
                              <u>{formatWhen(item.remindAt, nowDate)}（期限）</u>
                            </strong>
                          ) : item.remindedAt ? (
                            <span className="done">
                              {formatWhen(item.remindAt, nowDate)}・通知済み
                            </span>
                          ) : (
                            <strong>{formatWhen(item.remindAt, nowDate)}</strong>
                          )}
                        </p>
                      )}
                    </div>
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
          {shown.length > 0 && <p className="hint">行を左にスワイプすると削除できます</p>}
        </section>

        <section className="charts" aria-labelledby="chartTitle">
          <h2 id="chartTitle" className="section-title">
            グラフ
          </h2>
          <figure className="chart">
            <figcaption>直近7日の保存数（件）</figcaption>
            <BarChart
              data={dailyCounts(
                items.map((x) => x.createdAt),
                nowDate,
              )}
            />
          </figure>
          <figure className="chart">
            <figcaption>リマインドの状態</figcaption>
            <PieChart status={status} />
          </figure>
        </section>

        <section className="help" aria-labelledby="helpTitle">
          <div className="box">
            <h2 id="helpTitle" className="box-title">
              使い方
            </h2>
            <ul className="bullets">
              <li>
                <strong>保存</strong>：「追加」・貼り付け・ドラッグ
                <ul>
                  <li>スマホは共有メニューからも保存</li>
                </ul>
              </li>
              <li>
                <strong>整理</strong>：行を左にスワイプして削除
                <ul>
                  <li>削除後5秒間は元に戻せる</li>
                </ul>
              </li>
              <li>
                <strong>リマインド</strong>：詳細画面で日時を選ぶ
              </li>
            </ul>
          </div>
        </section>
      </div>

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
            <button className="toast-action" onClick={toast.undo}>
              元に戻す
            </button>
          )}
        </div>
      )}
    </div>
  );
}
