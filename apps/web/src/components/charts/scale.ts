const round1 = (n: number) => Math.round(n * 10) / 10;

/** A rounded-up axis top and step, so ticks read 0, 1k, 2k, 3k, 4k rather than odd numbers. */
export function niceScale(max: number, ticks = 4) {
  if (!(max > 0)) return { max: ticks, step: 1 };
  const raw = max / ticks;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  const step =
    (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  return { max: step * ticks, step };
}

export const rangeTicks = (min: number, max: number, count = 4) =>
  Array.from({ length: count + 1 }, (_, i) => min + ((max - min) * i) / count);

/** 1200 becomes 1.2k and 2500000 becomes 2.5M. */
export const compact = (v: number) => {
  const a = Math.abs(v);
  const s =
    a >= 1e6
      ? `${round1(a / 1e6)}M`
      : a >= 1e3
        ? `${round1(a / 1e3)}k`
        : String(round1(a));
  return v < 0 ? `-${s}` : s;
};

export const pctChange = (cur: number, prev: number): number | null =>
  prev > 0 ? round1(((cur - prev) / prev) * 100) : cur === 0 ? 0 : null;
