import { useEffect, useRef, useState } from "react";
import type { Screenshot } from "./api.ts";
import { formatWhen, fromLocalInput, reminderPresets, toLocalInput } from "./logic.ts";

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
  const now = new Date();
  const overdue = item.remindAt !== null && item.remindAt <= now.getTime();

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // 開いたときだけフォーカスを移す（再描画のたびに奪わない）
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const saveMemo = () => memo !== item.memo && onUpdate({ memo });

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="スクショの詳細"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <button ref={closeRef} className="ghost" onClick={onClose}>
            ← 一覧へ
          </button>
          <span className="sheet-date">{formatWhen(item.createdAt, now)} に保存</span>
        </header>

        <figure className="sheet-image">
          <a href={item.url} target="_blank" rel="noreferrer" aria-label="元のサイズで開く">
            <img src={item.url} alt={item.memo || "スクリーンショット"} />
          </a>
          <i className="joint tl" aria-hidden="true" />
          <i className="joint br" aria-hidden="true" />
        </figure>

        <div className="block">
          <label className="block-title" htmlFor="memo">
            メモ
          </label>
          <textarea
            id="memo"
            value={memo}
            rows={2}
            maxLength={2000}
            placeholder="何のスクショ？　例：1/31まで使えるクーポン"
            onChange={(e) => setMemo(e.target.value)}
            onBlur={saveMemo}
          />
        </div>

        <div className="block" role="group" aria-labelledby="remindTitle">
          <div className="block-head">
            <span className="block-title" id="remindTitle">
              リマインド
            </span>
            <span
              className={`remind-state ${item.remindAt ? (overdue ? "past" : "set") : ""}`}
              aria-live="polite"
            >
              {item.remindAt
                ? `${formatWhen(item.remindAt, now)}${item.remindedAt ? "　通知済み" : ""}`
                : "未設定"}
            </span>
          </div>
          <div className="slots">
            {reminderPresets(now).map((p) => {
              const [name] = p.label.split(" ");
              const selected = item.remindAt === p.at;
              return (
                <button
                  key={p.label}
                  type="button"
                  className="slot"
                  aria-pressed={selected}
                  aria-label={p.label}
                  onClick={() => onUpdate({ remindAt: p.at })}
                >
                  <b>{name}</b>
                  <span>{formatWhen(p.at, now)}</span>
                </button>
              );
            })}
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
              <button type="button" className="ghost" onClick={() => onUpdate({ remindAt: null })}>
                解除
              </button>
            )}
          </div>
        </div>

        <button type="button" className="danger" onClick={onDelete}>
          このスクショを削除
        </button>
      </section>
    </div>
  );
}
