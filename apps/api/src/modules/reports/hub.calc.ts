export const share = (n: number, total: number) =>
  total > 0 ? Math.round((n / total) * 1000) / 10 : 0;

export interface GenderCount {
  boys: number;
  girls: number;
  other: number;
}
const bucket = (g: string): keyof GenderCount =>
  g === "MALE" ? "boys" : g === "FEMALE" ? "girls" : "other";

/** Counts boys, girls and others for each group. */
export function tally<T>(
  items: T[],
  keyOf: (t: T) => string,
  genderOf: (t: T) => string,
) {
  const out = new Map<string, GenderCount>();
  for (const it of items) {
    const k = keyOf(it);
    const c = out.get(k) ?? { boys: 0, girls: 0, other: 0 };
    c[bucket(genderOf(it))]++;
    out.set(k, c);
  }
  return out;
}

export interface ExamRow {
  classId: string;
  name: string;
  percentage: number | null;
  result: string;
}

/** Pass rate, average, highest and top student for each class. */
export function examStats(rows: ExamRow[]) {
  const by = new Map<string, ExamRow[]>();
  rows.forEach((r) => by.set(r.classId, [...(by.get(r.classId) ?? []), r]));
  return [...by.entries()].map(([classId, list]) => {
    const scored = list.filter(
      (r): r is ExamRow & { percentage: number } => r.percentage !== null,
    );
    const best = scored.reduce<(ExamRow & { percentage: number }) | null>(
      (b, r) => (!b || r.percentage > b.percentage ? r : b),
      null,
    );
    const passed = list.filter((r) => r.result === "PASS").length;
    return {
      classId,
      students: list.length,
      passed,
      failed: list.length - passed,
      passRate: share(passed, list.length),
      average: scored.length
        ? Math.round(
            (scored.reduce((t, r) => t + r.percentage, 0) / scored.length) * 10,
          ) / 10
        : 0,
      highest: best?.percentage ?? 0,
      top: best?.name ?? "",
    };
  });
}

/** A spreadsheet treats text starting with = + - or @ as a formula, so such text is made harmless. */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(
  columns: { key: string; header: string }[],
  rows: Record<string, string | number | null>[],
) {
  return [
    columns.map((c) => csvCell(c.header)).join(","),
    ...rows.map((r) => columns.map((c) => csvCell(r[c.key])).join(",")),
  ].join("\r\n");
}
