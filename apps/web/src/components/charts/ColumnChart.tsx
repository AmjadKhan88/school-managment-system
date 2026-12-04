import { useState } from "react";
import { C } from "./palette";
import { compact, niceScale } from "./scale";
import { useWidth } from "./useWidth";

export interface Series {
  name: string;
  color: string;
  values: number[];
}

/** Rounded columns on pale tracks, like the reference "Revenue Summary". More than one series are drawn side by side. */
export function ColumnChart({
  categories,
  titles,
  series,
  format = (v) => String(v),
  tickFormat = compact,
  height = 250,
  ariaLabel,
}: {
  categories: string[];
  titles?: string[];
  series: Series[];
  format?: (v: number) => string;
  tickFormat?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 42,
    padR = 6,
    padT = 12,
    padB = 32;
  const w = Math.max(width, 240);
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const band = innerW / Math.max(categories.length, 1);
  const { max, step } = niceScale(
    Math.max(0, ...series.flatMap((s) => s.values)),
    4,
  );
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const n = series.length;
  const gap = n > 1 ? 4 : 0;
  const trackW = Math.min(band * 0.82, n > 1 ? 84 : 58);
  const barW = Math.max(6, Math.min(38, (trackW - 10 - gap * (n - 1)) / n));
  const cx = (i: number) => padL + band * (i + 0.5);
  const tallest = (i: number) =>
    Math.max(...series.map((s) => s.values[i] ?? 0));

  return (
    <div ref={ref} className="relative select-none">
      {width > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={padL}
                x2={w - padR}
                y1={y(t)}
                y2={y(t)}
                stroke={C.grid}
                strokeDasharray="4 5"
              />
              <text
                x={padL - 10}
                y={y(t) + 4}
                textAnchor="end"
                fontSize="12"
                fill={C.muted}
              >
                {tickFormat(t)}
              </text>
            </g>
          ))}
          {categories.map((c, i) => {
            const groupW = n * barW + gap * (n - 1);
            return (
              <g key={i} onPointerEnter={() => setHover(i)}>
                <rect
                  x={cx(i) - trackW / 2}
                  y={padT}
                  width={trackW}
                  height={innerH}
                  rx={Math.min(14, trackW / 2)}
                  fill={hover === i ? C.trackHover : C.track}
                />
                {series.map((s, j) => {
                  const v = s.values[i] ?? 0;
                  if (v <= 0) return null;
                  const h = Math.max(6, (v / max) * innerH);
                  return (
                    <rect
                      key={s.name}
                      x={cx(i) - groupW / 2 + j * (barW + gap)}
                      y={padT + innerH - h}
                      width={barW}
                      height={h}
                      rx={Math.min(barW / 2, 12, h / 2)}
                      fill={s.color}
                    />
                  );
                })}
                <text
                  x={cx(i)}
                  y={height - 9}
                  textAnchor="middle"
                  fontSize="12"
                  fill={C.muted}
                >
                  {c}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-[#1B2430] px-3.5 py-2 text-xs text-white shadow-lg"
          style={{
            left: Math.min(Math.max(cx(hover), 70), w - 70),
            top: Math.max(0, y(tallest(hover))) - 8,
          }}
        >
          <p className="mb-0.5 text-center text-white/70">
            {titles?.[hover] ?? categories[hover]}
          </p>
          {series.map((s) => (
            <p
              key={s.name}
              className="flex items-center justify-between gap-4 whitespace-nowrap"
            >
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: s.color }}
                />
                {n > 1 ? s.name : ""}
              </span>
              <span className="text-sm font-semibold">
                {format(s.values[hover] ?? 0)}
              </span>
            </p>
          ))}
          <span className="absolute left-1/2 top-full h-2 w-2 -translate-x-1/2 -translate-y-1 rotate-45 bg-[#1B2430]" />
        </div>
      )}
    </div>
  );
}
