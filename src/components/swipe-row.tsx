"use client";

import { useRef, useState, type ReactNode, type PointerEvent } from "react";
import { swipeOutcome } from "@/lib/logic";

type Drag = { x: number; y: number; axis: "h" | "v" | null };

/** 左へスワイプすると削除できる行。縦スクロールは妨げない（touch-action: pan-y）。 */
export function SwipeRow({
  onDelete,
  onOpen,
  label,
  children,
}: {
  onDelete: () => void;
  onOpen: () => void;
  label: string;
  children: ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const swiped = useRef(false);
  const [dx, setDx] = useState(0);
  const [animating, setAnimating] = useState(false);

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, axis: null };
    swiped.current = false;
    setAnimating(false);
  };

  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.axis && Math.hypot(mx, my) > 8) {
      d.axis = Math.abs(mx) > Math.abs(my) ? "h" : "v";
      if (d.axis === "h") (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }
    if (d.axis === "h") {
      swiped.current = true;
      setDx(Math.min(0, mx));
    }
  };

  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.axis !== "h") return;
    const width = rowRef.current?.offsetWidth ?? 360;
    setAnimating(true);
    if (swipeOutcome(dx, width) === "delete") {
      setDx(-width);
      setTimeout(onDelete, 180);
    } else {
      setDx(0);
    }
  };

  return (
    <div className="swipe" ref={rowRef}>
      <div className="swipe-bg" aria-hidden style={{ opacity: Math.min(1, -dx / 80) }}>
        削除
      </div>
      <div
        className="swipe-fg"
        role="button"
        tabIndex={0}
        aria-label={label}
        style={{
          transform: `translateX(${dx}px)`,
          transition: animating ? "transform 180ms ease-out" : "none",
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => !swiped.current && onOpen()}
        onKeyDown={(e) => {
          // preventDefault: 同じ Enter が開いた詳細画面のボタンを押してしまうのを防ぐ
          if (e.key === "Enter") {
            e.preventDefault();
            onOpen();
          }
          if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            onDelete();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
