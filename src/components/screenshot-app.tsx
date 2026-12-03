"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BarChart, PieChart } from "@/components/charts";
import { ClipboardOffer } from "@/components/clipboard-offer";
import { Detail } from "@/components/detail";
import { SwipeRow } from "@/components/swipe-row";
import {
  api,
  isPushSubscribed,
  pushSupported,
  subscribePush,
  type Screenshot,
  type View,
} from "@/lib/api-client";
import { dailyCounts, formatWhen, reminderStatus, uploadMessage } from "@/lib/logic";
import { readTextFromImage } from "@/lib/ocr";
import { MAX_TEXT_CLIENT, normalizeOcr, summarize } from "@/lib/summarize";

type Toast = { message: string; undo?: () => void };

const HOUR = 3_600_000;
const SHARE_CACHE = "skshot-share-inbox";
const noop = () => () => {};

/** 共有メニュー経由の画像（Service Worker が一時的に置いたもの）を取り出す */
async function takeSharedFiles(): Promise<File[]> {
  if (!("caches" in window)) return [];
  const cache = await caches.open(SHARE_CACHE);
  const files: File[] = [];
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    if (res) {
      const blob = await res.blob();
      const name = decodeURIComponent(res.headers.get("x-file-name") ?? "shared");
      files.push(new File([blob], name, { type: blob.type, lastModified: Date.now() }));
    }
    await cache.delete(req);
  }
  return files;
}

export function ScreenshotApp({
  initialOpenId,
  sharedCount,
  sharePending,
}: {
  /** 通知から開いたとき（?open=id） */
  initialOpenId: string | null;
  /** Service Worker なしで共有メニューから保存した直後（?shared=n） */
  sharedCount: number | null;
  /** Service Worker が共有された画像を預かっている（?share=pending） */
  sharePending: boolean;
}) {
  // 日時の表示は端末の時刻で行うため、ブラウザで描くまで中身を出さない
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const [view, setView] = useState<View>("all");
  const [items, setItems] = useState<Screenshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [toast, setToast] = useState<Toast | null>(
    sharedCount !== null ? { message: uploadMessage(sharedCount, 0) } : null,
  );
  const [pushOn, setPushOn] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const analyzeBusy = useRef(false);
  const analyzeFailed = useRef(new Set<string>());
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
      setItems(await api.list());
    } catch {
      showToast({ message: "読み込みに失敗しました" });
    }
  }, [showToast]);

  useEffect(() => {
    let cancelled = false;
    api
      .list()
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

  // 時刻の表示（「今日」「期限」など）を1分ごとに更新し、通知済みかどうかも読み直す
  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(Date.now());
      void api
        .list()
        .then(setItems)
        .catch(() => {});
    }, 60_000);
    return () => window.clearInterval(t);
  }, []);

  const upload = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setUploading(true);
      try {
        const { saved, rejected } = await api.upload(files);
        showToast({ message: uploadMessage(saved.length, rejected.length) });
        if (saved.length) {
          setFresh(new Set(saved.map((x) => x.id)));
          setView("all");
          await reload();
          document.getElementById("list")?.scrollIntoView({ block: "start" });
        }
      } catch {
        showToast({ message: "保存に失敗しました。通信状態を確認して、もう一度お試しください" });
      } finally {
        setUploading(false);
      }
    },
    [reload, showToast],
  );

  // 共有メニューから届いた画像（Service Worker が預かったもの）を保存する
  useEffect(() => {
    if (!sharePending) return;
    void takeSharedFiles().then((files) => upload(files));
  }, [sharePending, upload]);

  // 貼り付け（Ctrl+V / ⌘V）とドラッグ&ドロップで保存
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        void upload(files);
      }
    };
    // ファイルを持ち込んだときだけ反応する（ページ内の文字や画像のドラッグは無視）
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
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
      // 初めてリマインドを設定したときに通知の許可を求める
      const notifiable = pushOn || (pushSupported() && (await enablePush(true)));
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

  // 画像の文字を読み取って要約し、保存する（端末の中で動く。料金はかからない）
  const analyze = useCallback(async (item: Screenshot) => {
    if (analyzeBusy.current) return;
    analyzeBusy.current = true;
    setAnalyzingId(item.id);
    try {
      const blob = await (await fetch(item.url)).blob();
      const raw = await readTextFromImage(blob);
      const text = normalizeOcr(raw).slice(0, MAX_TEXT_CLIENT);
      const { summary } = summarize(raw, item.createdAt);
      const updated = await api.update(item.id, { analysis: { text, summary } });
      setItems((xs) => xs.map((x) => (x.id === item.id ? updated : x)));
    } catch {
      analyzeFailed.current.add(item.id); // この画面を開いているあいだは、もう試さない
    } finally {
      analyzeBusy.current = false;
      setAnalyzingId(null);
    }
  }, []);

  // まだ要約していないスクショを、1枚ずつ順に要約する（ショートカットで保存したものも、開いたときにここで要約される）
  useEffect(() => {
    if (analyzingId) return;
    const next = items.find((x) => x.analyzedAt === null && !analyzeFailed.current.has(x.id));
    if (!next) return;
    const t = window.setTimeout(() => void analyze(next), 800);
    return () => window.clearTimeout(t);
  }, [items, analyzingId, analyze]);

  // 「新規」の印は数秒で消す
  useEffect(() => {
    if (fresh.size === 0) return;
    const t = window.setTimeout(() => setFresh(new Set()), 8000);
    return () => window.clearTimeout(t);
  }, [fresh]);

  if (!mounted) {
    return (
      <div className="app">
        <header className="titlebar">
          <div className="titlebar-inner">
            <div>
              <h1>SKshot</h1>
              <p className="subtitle">スクリーンショットの保存・管理・リマインド</p>
            </div>
          </div>
        </header>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="titlebar">
        <div className="titlebar-inner">
          <div>
            <h1>SKshot</h1>
            <p className="subtitle">スクリーンショットの保存・管理・リマインド</p>
          </div>
          <div className="titlebar-actions">
            <button className="btn" onClick={() => void api.logout()}>
              ログアウト
            </button>
            <button
              className="btn primary"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? "保存中…" : "＋ 追加"}
            </button>
          </div>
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
        <ClipboardOffer onAdd={upload} />
      </header>

      <main className="layout">
        {!pushOn && pushSupported() && (
          <div className="notice box">
            <p>
              <strong>通知がオフです。</strong>オンにすると、指定した日時に知らせます。
            </p>
            <button className="btn" onClick={() => void enablePush()}>
              通知をオンにする
            </button>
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

        <section className="list-section" id="list" aria-labelledby="listTitle">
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
                <li key={item.id} className={fresh.has(item.id) ? "fresh" : undefined}>
                  <SwipeRow
                    label={item.memo || "スクリーンショット"}
                    onOpen={() => setOpenId(item.id)}
                    onDelete={() => void remove(item.id)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- ログインが必要な画像のため、最適化サーバーを通さず直接読む */}
                    <img className="thumb" src={item.url} alt="" loading="lazy" draggable={false} />
                    <div className="meta">
                      <p className={`memo ${item.memo || item.summary ? "" : "none"}`}>
                        {fresh.has(item.id) && <span className="tag">新規</span>}
                        {/* メモがなければ、要約の1行目を見出しにする */}
                        {item.memo || item.summary.split("\n")[0] || "メモなし"}
                      </p>
                      {analyzingId === item.id ? (
                        <p className="summary-line muted">要約しています…</p>
                      ) : (
                        item.memo &&
                        item.summary && (
                          <p className="summary-line">{item.summary.split("\n")[0]}</p>
                        )
                      )}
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
      </main>

      {opened && (
        <Detail
          key={opened.id}
          item={opened}
          onClose={() => setOpenId(null)}
          onUpdate={(patch) => void update(opened.id, patch)}
          onDelete={() => void remove(opened.id)}
          analyzing={analyzingId === opened.id}
          onReanalyze={() => void analyze(opened)}
        />
      )}

      {dragging && (
        <div className="dropzone" aria-hidden="true">
          <div className="dropzone-box">
            <p className="dropzone-title">ここにドロップして保存</p>
            <p>PNG・JPEG・WebP・GIF（1枚20MBまで）</p>
          </div>
        </div>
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
