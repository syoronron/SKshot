"use client";

import { useEffect, useRef, useState } from "react";
import type { Screenshot } from "@/lib/api-client";
import { formatWhen, fromLocalInput, reminderPresets, toLocalInput } from "@/lib/logic";

export function Detail({
  item,
  onClose,
  onUpdate,
  onDelete,
}: {
  item: Screenshot;
  onClose: () => void;
  onUpdate: (patch: { memo?: string; remindAt?: number | null }) => void;
  onDelete: () => void;
}) {
  const [memo, setMemo] = useState(item.memo);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const now = new Date();
  const due = item.remindAt !== null && !item.remindedAt && item.remindAt <= now.getTime();

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // 開いたときだけフォーカスを移す（再描画のたびに奪わない）
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onCloseRef.current();
      // Tab で詳細画面の外へフォーカスが出ないようにする
      if (e.key !== "Tab" || !dialogRef.current) return;
      const els = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, [tabindex]:not([tabindex="-1"])',
      );
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const saveMemo = () => memo !== item.memo && onUpdate({ memo });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detailTitle"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="detailTitle">スクショの詳細</h2>
          <button ref={closeRef} className="btn" onClick={onClose}>
            閉じる
          </button>
        </div>

        <div className="modal-body">
          <figure className="detail-image">
            <a href={item.url} target="_blank" rel="noreferrer" aria-label="元のサイズで開く">
              {/* eslint-disable-next-line @next/next/no-img-element -- ログインが必要な画像のため、最適化サーバーを通さず直接読む */}
              <img src={item.url} alt={item.memo || "スクリーンショット"} />
            </a>
            <figcaption>{formatWhen(item.createdAt, now)} に保存</figcaption>
          </figure>

          <div className="detail-form">
            <div className="field">
              <label className="field-title" htmlFor="memo">
                メモ
              </label>
              <textarea
                id="memo"
                value={memo}
                rows={3}
                maxLength={2000}
                placeholder="例：1/31まで使えるクーポン"
                onChange={(e) => setMemo(e.target.value)}
                onBlur={saveMemo}
              />
            </div>

            <div className="field" role="group" aria-labelledby="remindTitle">
              <span className="field-title" id="remindTitle">
                リマインド
              </span>
              <p className="box current" aria-live="polite">
                現在の設定：
                {item.remindAt ? (
                  due ? (
                    <strong className="due">
                      <u>{formatWhen(item.remindAt, now)}（期限）</u>
                    </strong>
                  ) : (
                    <strong>
                      {formatWhen(item.remindAt, now)}
                      {item.remindedAt ? "・通知済み" : ""}
                    </strong>
                  )
                ) : (
                  <strong>未設定</strong>
                )}
              </p>
              <div className="presets">
                {reminderPresets(now).map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="preset"
                    aria-pressed={item.remindAt === p.at}
                    onClick={() => onUpdate({ remindAt: p.at })}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="custom">
                <label htmlFor="remindAt">日時を指定</label>
                <input
                  id="remindAt"
                  type="datetime-local"
                  value={item.remindAt ? toLocalInput(item.remindAt) : ""}
                  onChange={(e) => {
                    const at = fromLocalInput(e.target.value);
                    if (at) onUpdate({ remindAt: at });
                  }}
                />
                {item.remindAt && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onUpdate({ remindAt: null })}
                  >
                    解除
                  </button>
                )}
              </div>
            </div>

            <hr />
            <button type="button" className="btn danger" onClick={onDelete}>
              このスクショを削除
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
