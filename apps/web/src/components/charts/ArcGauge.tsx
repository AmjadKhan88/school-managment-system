import { useState } from "react";
import { C } from "./palette";
import { useWidth } from "./useWidth";

export interface Segment {
  label: string;
  value: number;
  color: string;
}

/** A half circle cut into rounded segments, like the reference "Browser Usage". */
export function ArcGauge({
  segments,
  centerValue,
  centerLabel,
  ariaLabel,
}: {
  segments: Segment[];
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const total = segments.reduce((t, s) => t + s.value, 0);
  const stroke = 44;
  const w = Math.max(width, 220);
  const r = Math.min(w / 2 - stroke / 2 - 8, 150);
  const cx = w / 2;
  const cy = r + stroke / 2 + 8;
  const h = cy + 8;
  const pt = (a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const arc = (a: number, b: number) => {
    const [x1, y1] = pt(a);
    const [x2, y2] = pt(b);
    return `M${x1},${y1} A${r},${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2},${y2}`;
  };
  const cap = stroke / 2 / r; // the angle a round end sticks out by
  const gap = 0.05;

  let acc = 0;
  const arcs = segments.map((s) => {
    const share = total ? s.value / total : 0;
    const a0 = Math.PI + acc * Math.PI;
    acc += share;
    const a1 = Math.PI + acc * Math.PI;
    let a = a0 + cap + gap / 2;
    let b = a1 - cap - gap / 2;
    if (b < a) {
      const m = (a0 + a1) / 2;
      a = m - 0.0005;
      b = m + 0.0005;
    } // a thin slice becomes a round dot
    return { ...s, share, d: share > 0 ? arc(a, b) : "", mid: (a0 + a1) / 2 };
  });
  const hs = hover === null ? null : arcs[hover];

  return (
    <div ref={ref} className="select-none">
      <div className="relative" style={{ height: h }}>
        {width > 0 && (
          <svg
            width={w}
            height={h}
            role="img"
            aria-label={ariaLabel}
            onPointerLeave={() => setHover(null)}
          >
            {total === 0 && (
              <path
                d={arc(Math.PI + cap, 2 * Math.PI - cap)}
                fill="none"
                stroke={C.track}
                strokeWidth={stroke}
                strokeLinecap="round"
              />
            )}
            {arcs.map(
              (s, i) =>
                s.d && (
                  <path
                    key={s.label}
                    d={s.d}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    opacity={hover === null || hover === i ? 1 : 0.35}
                    onPointerEnter={() => setHover(i)}
                  />
                ),
            )}
          </svg>
        )}
        <div
          className="pointer-events-none absolute inset-x-0 text-center"
          style={{ top: cy - 54 }}
        >
          <p className="text-3xl font-semibold leading-none text-ink-950">
            {centerValue}
          </p>
          <p className="mt-1.5 text-sm text-slate-500">{centerLabel}</p>
        </div>
        {hs && hover !== null && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-[#1B2430] px-3.5 py-2 text-center text-xs text-white shadow-lg"
            style={{ left: pt(hs.mid)[0], top: pt(hs.mid)[1] - stroke / 2 - 6 }}
          >
            <p className="text-white/70">{hs.label}</p>
            <p className="text-sm font-semibold">
              {hs.value}{" "}
              <span className="font-normal text-white/70">
                ({Math.round(hs.share * 100)}%)
              </span>
            </p>
            <span className="absolute left-1/2 top-full h-2 w-2 -translate-x-1/2 -translate-y-1 rotate-45 bg-[#1B2430]" />
          </div>
        )}
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2">
        {segments.map((s) => (
          <li
            key={s.label}
            className="flex items-center gap-2 text-sm text-ink-950"
          >
            <span
              className="h-3 w-3 rounded-full"
              style={{ background: s.color }}
            />
            {s.label}
            <span className="text-slate-400">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
