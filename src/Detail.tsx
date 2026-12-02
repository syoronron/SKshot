import { useState } from "react";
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
  const now = new Date();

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
          <button className="ghost" onClick={onClose}>
            閉じる
          </button>
          <span className="muted">{formatWhen(item.createdAt, now)} に保存</span>
        </header>

        <a href={item.url} target="_blank" rel="noreferrer" className="sheet-image">
          <img src={item.url} alt={item.memo || "スクリーンショット"} />
        </a>

        <label className="field">
          <span>メモ</span>
          <textarea
            value={memo}
            rows={2}
            maxLength={2000}
            placeholder="何のスクショ？"
            onChange={(e) => setMemo(e.target.value)}
            onBlur={() => memo !== item.memo && onUpdate({ memo })}
          />
        </label>

        <div className="field">
          <span>
            リマインド
            {item.remindAt && (
              <strong className={item.remindedAt ? "muted" : ""}>
                {" "}
                {formatWhen(item.remindAt, now)}
                {item.remindedAt ? "（通知済み）" : ""}
              </strong>
            )}
          </span>
          <div className="chips">
            {reminderPresets(now).map((p) => (
              <button key={p.label} className="chip" onClick={() => onUpdate({ remindAt: p.at })}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="row">
            <input
              type="datetime-local"
              aria-label="日時を指定"
              value={item.remindAt ? toLocalInput(item.remindAt) : ""}
              onChange={(e) => {
                const at = fromLocalInput(e.target.value);
                if (at) onUpdate({ remindAt: at });
              }}
            />
            {item.remindAt && (
              <button className="ghost" onClick={() => onUpdate({ remindAt: null })}>
                解除
              </button>
            )}
          </div>
        </div>

        <button className="danger" onClick={onDelete}>
          削除
        </button>
      </section>
    </div>
  );
}
