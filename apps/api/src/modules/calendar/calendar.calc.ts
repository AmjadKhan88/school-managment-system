const DAY = 86_400_000;

/** Midnight UTC of the date part, the form every @db.Date column is stored in. */
export const dayOf = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Inclusive number of calendar days an event covers. */
export const spanDays = (start: Date, end: Date) =>
  Math.round((dayOf(end).getTime() - dayOf(start).getTime()) / DAY) + 1;

/** Dates an event covers, used by the month grid and by tests. */
export function datesCovered(start: Date, end: Date): string[] {
  const out: string[] = [];
  for (
    let t = dayOf(start).getTime();
    t <= dayOf(end).getTime();
    t += DAY
  )
    out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** A holiday or other all-day event shows a whole-day badge; timed events show a range. */
export const timeLabel = (e: {
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
}) =>
  e.allDay
    ? "All day"
    : e.startTime && e.endTime
      ? `${e.startTime} – ${e.endTime}`
      : "";

/** The part of a month that the grid draws: whole weeks, Monday first. */
export function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(first.getTime() - offset * DAY);
  const last = new Date(Date.UTC(year, month + 1, 0));
  const tail = 6 - ((last.getUTCDay() + 6) % 7);
  const end = new Date(last.getTime() + tail * DAY);
  const days: { date: string; inMonth: boolean }[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += DAY) {
    const d = new Date(t);
    days.push({
      date: d.toISOString().slice(0, 10),
      inMonth: d.getUTCMonth() === month,
    });
  }
  return { start, end, days };
}
