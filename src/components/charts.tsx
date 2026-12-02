import type { ReminderStatus } from "@/lib/logic";

type Day = { label: string; count: number; isToday: boolean };

/** 直近7日の保存数（1系列の棒グラフ） */
export function BarChart({ data }: { data: Day[] }) {
  const W = 320;
  const H = 168;
  const left = 28;
  const right = 8;
  const top = 18;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const max = Math.max(1, ...data.map((d) => d.count));
  const ticks = max >= 2 ? [0, Math.ceil(max / 2), max] : [0, max];
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const step = plotW / data.length;
  const bw = Math.min(28, step * 0.56);

  return (
    <svg
      className="chart-svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`直近7日の保存数。${data.map((d) => `${d.label} ${d.count}件`).join("、")}`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={left}
            x2={W - right}
            y1={y(t)}
            y2={y(t)}
            className={t === 0 ? "axis" : "grid"}
          />
          <text x={left - 6} y={y(t) + 4} textAnchor="end" className="tick">
            {t}
          </text>
        </g>
      ))}
      {data.map((d, i) => {
        const x = left + step * i + (step - bw) / 2;
        const h = (d.count / max) * plotH;
        return (
          <g key={d.label}>
            <rect x={x} y={y(d.count)} width={bw} height={h} className="bar">
              <title>{`${d.label}：${d.count}件`}</title>
            </rect>
            {d.count > 0 && (
              <text x={x + bw / 2} y={y(d.count) - 5} textAnchor="middle" className="value">
                {d.count}
              </text>
            )}
            <text
              x={x + bw / 2}
              y={H - 8}
              textAnchor="middle"
              className={`tick ${d.isToday ? "today" : ""}`}
            >
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const SLICES = [
  { key: "scheduled", label: "予定", cls: "s-scheduled" },
  { key: "notified", label: "通知済み", cls: "s-notified" },
  { key: "none", label: "未設定", cls: "s-none" },
] as const;

/** リマインドの状態（円グラフ＋件数つきの凡例） */
export function PieChart({ status }: { status: ReminderStatus }) {
  const total = status.scheduled + status.notified + status.none;
  const r = 54;
  const c = 60;
  let angle = -Math.PI / 2;
  const point = (a: number) => [c + r * Math.cos(a), c + r * Math.sin(a)];

  return (
    <div className="pie">
      <svg
        className="pie-svg"
        viewBox="0 0 120 120"
        role="img"
        aria-label={`リマインドの状態。${SLICES.map((s) => `${s.label} ${status[s.key]}件`).join("、")}`}
      >
        {total === 0 ? (
          <circle cx={c} cy={c} r={r} className="s-empty" />
        ) : (
          SLICES.map((s) => {
            const v = status[s.key];
            if (v === 0) return null;
            if (v === total)
              return (
                <circle key={s.key} cx={c} cy={c} r={r} className={`slice ${s.cls}`}>
                  <title>{`${s.label}：${v}件`}</title>
                </circle>
              );
            const a0 = angle;
            const a1 = angle + (v / total) * Math.PI * 2;
            angle = a1;
            const [x0, y0] = point(a0);
            const [x1, y1] = point(a1);
            const large = a1 - a0 > Math.PI ? 1 : 0;
            return (
              <path
                key={s.key}
                d={`M${c},${c} L${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} Z`}
                className={`slice ${s.cls}`}
              >
                <title>{`${s.label}：${v}件`}</title>
              </path>
            );
          })
        )}
      </svg>
      <table className="legend">
        <tbody>
          {SLICES.map((s) => (
            <tr key={s.key}>
              <td>
                <i className={`swatch ${s.cls}`} aria-hidden="true" />
                {s.label}
              </td>
              <td className="num">{status[s.key]}件</td>
              <td className="num muted">
                {total ? Math.round((status[s.key] / total) * 100) : 0}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
