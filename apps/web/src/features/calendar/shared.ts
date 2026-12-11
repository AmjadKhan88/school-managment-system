import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const EVENT_TYPES = [
  "HOLIDAY",
  "EXAM",
  "MEETING",
  "ACTIVITY",
  "SPORTS",
  "CULTURAL",
  "PTM",
  "OTHER",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const TYPE_LABEL: Record<EventType, string> = {
  HOLIDAY: "Holiday",
  EXAM: "Exam",
  MEETING: "Meeting",
  ACTIVITY: "Activity",
  SPORTS: "Sports",
  CULTURAL: "Cultural",
  PTM: "Parent meeting",
  OTHER: "Other",
};

export const TYPE_STYLE: Record<
  EventType,
  { dot: string; chip: string; soft: string }
> = {
  HOLIDAY: {
    dot: "bg-rose-500",
    chip: "bg-rose-50 text-rose-700 border-rose-200",
    soft: "bg-rose-100 text-rose-700",
  },
  EXAM: {
    dot: "bg-violet-500",
    chip: "bg-violet-50 text-violet-700 border-violet-200",
    soft: "bg-violet-100 text-violet-700",
  },
  MEETING: {
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700 border-sky-200",
    soft: "bg-sky-100 text-sky-700",
  },
  ACTIVITY: {
    dot: "bg-emerald-500",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
    soft: "bg-emerald-100 text-emerald-700",
  },
  SPORTS: {
    dot: "bg-orange-500",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
    soft: "bg-orange-100 text-orange-700",
  },
  CULTURAL: {
    dot: "bg-pink-500",
    chip: "bg-pink-50 text-pink-700 border-pink-200",
    soft: "bg-pink-100 text-pink-700",
  },
  PTM: {
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-700 border-amber-200",
    soft: "bg-amber-100 text-amber-700",
  },
  OTHER: {
    dot: "bg-slate-500",
    chip: "bg-slate-50 text-slate-700 border-slate-200",
    soft: "bg-slate-100 text-slate-700",
  },
};

export const AUDIENCE_LABEL: Record<string, string> = {
  SCHOOL: "Whole school",
  CLASS: "One class",
  SECTION: "One section",
};

export interface CalendarEvent {
  id: string;
  sessionId: string;
  title: string;
  description: string | null;
  type: EventType;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  audience: "SCHOOL" | "CLASS" | "SECTION";
  class: { id: string; name: string } | null;
  section: { id: string; name: string } | null;
  isPublished: boolean;
  durationDays: number;
  createdAt: string;
}

export interface CalendarList {
  session: { id: string; name: string } | null;
  from: string | null;
  to: string | null;
  items: CalendarEvent[];
}

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) =>
  new Date(d.getTime() + n * 86_400_000);

/** Monday-first month grid, matching the API's calendar.calc helper. */
export function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(first.getTime() - offset * 86_400_000);
  const last = new Date(Date.UTC(year, month + 1, 0));
  const tail = 6 - ((last.getUTCDay() + 6) % 7);
  const end = new Date(last.getTime() + tail * 86_400_000);
  const days: { date: string; inMonth: boolean; day: number }[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    const d = new Date(t);
    days.push({
      date: isoDay(d),
      inMonth: d.getUTCMonth() === month,
      day: d.getUTCDate(),
    });
  }
  return { start, end, days };
}

export function datesCovered(start: string, end: string) {
  const out: string[] = [];
  for (
    let t = new Date(`${start}T00:00:00Z`).getTime();
    t <= new Date(`${end}T00:00:00Z`).getTime();
    t += 86_400_000
  )
    out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export const fmtDay = (
  iso: string,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    ...opts,
    timeZone: "UTC",
  });

export const dateRange = (start: string, end: string) => {
  const a = start.slice(0, 10);
  const b = end.slice(0, 10);
  return a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`;
};

export const eventTime = (e: CalendarEvent) =>
  e.allDay
    ? "All day"
    : e.startTime && e.endTime
      ? `${e.startTime} – ${e.endTime}`
      : "";

export const useSections = (classId: string) =>
  useQuery({
    queryKey: ["/academics/sections", classId],
    enabled: !!classId,
    queryFn: async () =>
      (
        await api.get<{ data: { id: string; name: string; isActive: boolean }[] }>(
          "/academics/sections",
          { params: { classId } },
        )
      ).data.data,
  });
