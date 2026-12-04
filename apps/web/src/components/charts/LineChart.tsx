import { useState } from "react";
import { C } from "./palette";
import { useWidth } from "./useWidth";

export interface LinePoint {
  label: string;
  value: number | null;
  title: string;
  sub?: string;
}

/** A line with a flat soft fill and a hover highlight, like the reference "Order Summary". */
export function LineChart({
  data,
  color = C.orange,
  min,
  max,
  ticks,
  tickFormat = String,
  height = 250,
  ariaLabel,
}: {
  data: LinePoint[];
  color?: string;
  min: number;
  max: number;
  ticks: number[];
  tickFormat?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 42,
    padR = 10,
    padT = 14,
    padB = 32;
  const w = Math.max(width, 240);
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const band = innerW / Math.max(data.length, 1);
  const x = (i: number) => padL + band * (i + 0.5);
  const y = (v: number) =>
    padT +
    innerH -
    ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * innerH;

  const pts = data.flatMap((d, i) =>
    d.value === null ? [] : [{ i, x: x(i), y: y(d.value) }],
  );
  const line = pts.map((p, k) => `${k ? "L" : "M"}${p.x},${p.y}`).join(" ");
  const area =
    pts.length > 1
      ? `${line} L${pts[pts.length - 1].x},${padT + innerH} L${pts[0].x},${padT + innerH} Z`
      : "";
  const every = Math.max(1, Math.ceil(48 / band));
  const hp = hover === null ? null : (pts.find((p) => p.i === hover) ?? null);
  const bw = Math.min(band * 0.7, 38);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const i = Math.floor(
      (e.clientX - e.currentTarget.getBoundingClientRect().left - padL) / band,
    );
    setHover(i >= 0 && i < data.length && data[i].value !== null ? i : null);
  };

  return (
    <div ref={ref} className="relative select-none">
      {width > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={onMove}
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
          {hp && (
            <rect
              x={hp.x - bw / 2}
              y={padT}
              width={bw}
              height={innerH}
              rx={bw / 2}
              fill={color}
              fillOpacity={0.2}
            />
          )}
          {area && <path d={area} fill={color} fillOpacity={0.1} />}
          {pts.length > 1 && (
            <path
              d={line}
              fill="none"
              stroke={color}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {pts.length === 1 && (
            <circle cx={pts[0].x} cy={pts[0].y} r={5} fill={color} />
          )}
          {hp && (
            <circle
              cx={hp.x}
              cy={hp.y}
              r={6}
              fill={color}
              stroke="#fff"
              strokeWidth={2.5}
            />
          )}
          {data.map((d, i) =>
            i % every === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={height - 9}
                textAnchor="middle"
                fontSize="12"
                fill={C.muted}
              >
                {d.label}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {hp && hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-[#1B2430] px-3.5 py-2 text-center text-xs text-white shadow-lg"
          style={{ left: Math.min(Math.max(hp.x, 64), w - 64), top: hp.y - 14 }}
        >
          <p className="text-sm font-semibold">{data[hover].title}</p>
          {data[hover].sub && (
            <p className="text-white/70">{data[hover].sub}</p>
          )}
          <span className="absolute left-1/2 top-full h-2 w-2 -translate-x-1/2 -translate-y-1 rotate-45 bg-[#1B2430]" />
        </div>
      )}
    </div>
  );
}
