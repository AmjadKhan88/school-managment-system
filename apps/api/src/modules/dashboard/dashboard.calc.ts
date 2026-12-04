/** Turns sparse "month -> count" rows into one entry per month, with 0 for months that had none. */
export function fillMonths(
  rows: { month: string; n: number }[],
  months: string[],
) {
  const byMonth = new Map(rows.map((r) => [r.month, r.n]));
  return months.map((month) => ({ month, count: byMonth.get(month) ?? 0 }));
}

/** Percentage rounded to one decimal; 0 when there is nothing to divide by. */
export const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;

/** Change from one period to the next, as a percentage. Null when there was nothing before to compare with. */
export const pctChange = (cur: number, prev: number): number | null =>
  prev > 0
    ? Math.round(((cur - prev) / prev) * 1000) / 10
    : cur === 0
      ? 0
      : null;

/**
 * The admission funnel from enquiry counts per status. Each step includes everyone who got at least that far,
 * so the steps can only shrink. Rejected enquiries stay in the first step only.
 */
export function funnelStages(c: Record<string, number>) {
  const n = (k: string) => c[k] ?? 0;
  const total = Object.values(c).reduce((t, x) => t + x, 0);
  const admitted = n("ADMITTED");
  const interested = n("INTERESTED") + n("ADMISSION_PENDING") + admitted;
  const contacted = n("CONTACTED") + interested;
  return [
    { key: "enquiries", label: "Enquiries", value: total },
    { key: "contacted", label: "Contacted", value: contacted },
    { key: "interested", label: "Interested", value: interested },
    { key: "admitted", label: "Admitted", value: admitted },
  ];
}
