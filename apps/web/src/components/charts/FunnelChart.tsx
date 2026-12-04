import { useId } from "react";
import { C } from "./palette";
import { useWidth } from "./useWidth";

export interface Stage {
  label: string;
  value: number;
}

/** Stepped columns with a rounded outline, like the reference "Sales Funnel". Each step shows its share of the first. */
export function FunnelChart({
  stages,
  height = 170,
  ariaLabel,
}: {
  stages: Stage[];
  height?: number;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const uid = useId().replace(/:/g, "");
  const n = stages.length;
  const max = Math.max(1, ...stages.map((s) => s.value));
  const first = stages[0]?.value ?? 0;
  const base = height - 2;
  const colW = width / n;
  const ys = stages.map(
    (s) => base - Math.max(6, (s.value / max) * (height - 16)),
  );
  const r = 12;

  let d = `M0,${ys[0]}`;
  for (let i = 0; i < n - 1; i++) {
    const xe = colW * (i + 1);
    const y0 = ys[i];
    const y1 = ys[i + 1];
    const dy = y1 - y0;
    const rr = Math.min(r, Math.abs(dy) / 2, colW / 4);
    if (rr < 0.5) {
      d += ` H${xe} V${y1}`;
      continue;
    }
    const s = dy > 0 ? 1 : -1;
    d += ` H${xe - rr} Q${xe},${y0} ${xe},${y0 + s * rr} V${y1 - s * rr} Q${xe},${y1} ${xe + rr},${y1}`;
  }
  d += ` H${width}`;

  return (
    <div ref={ref}>
      <div
        className="grid"
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
      >
        {stages.map((s, i) => (
          <div key={s.label} className={i ? "border-l border-line pl-4" : ""}>
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-0.5 text-2xl font-normal text-ink-950">
              {s.value.toLocaleString()}
            </p>
            <p className="mb-3 text-xs text-slate-400">
              {i === 0
                ? "in the last 6 months"
                : first > 0
                  ? `${Math.round((s.value / first) * 100)}% of enquiries`
                  : "—"}
            </p>
          </div>
        ))}
      </div>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          <defs>
            <clipPath id={uid}>
              <rect x="0" y="0" width={width} height={height} rx={10} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${uid})`}>
            {stages.map((s, i) => (
              <rect
                key={s.label}
                x={colW * i}
                y={ys[i]}
                width={colW + 1}
                height={base - ys[i] + 2}
                fill={C.funnel[Math.min(i, C.funnel.length - 1)]}
              />
            ))}
          </g>
          {stages.slice(1).map((s, i) => (
            <line
              key={s.label}
              x1={colW * (i + 1)}
              x2={colW * (i + 1)}
              y1={0}
              y2={height}
              stroke={C.grid}
            />
          ))}
          <path
            d={d}
            fill="none"
            stroke={C.indigo}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}
