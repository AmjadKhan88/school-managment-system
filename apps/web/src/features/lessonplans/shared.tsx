import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type PlanStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "RETURNED";

export const STATUS_LABEL: Record<PlanStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Awaiting review",
  APPROVED: "Approved",
  RETURNED: "Returned",
};

export const STATUS_STYLE: Record<PlanStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  SUBMITTED: "bg-amber-100 text-amber-700",
  APPROVED: "bg-emerald-100 text-emerald-700",
  RETURNED: "bg-rose-100 text-rose-700",
};

export const StatusBadge = ({ status }: { status: PlanStatus }) => (
  <span
    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}
  >
    {STATUS_LABEL[status]}
  </span>
);

export interface PlanRow {
  id: string;
  planNo: string;
  title: string;
  status: PlanStatus;
  weekStart: string;
  weekEnd: string;
  className: string;
  sectionName: string;
  subject: string;
  teacher: string;
  teacherNo: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  lessons: number;
}

export interface PlanItem {
  id?: string;
  date: string;
  topic: string;
  objectives: string | null;
  activities: string | null;
  resources: string | null;
  assessment: string | null;
  homework: string | null;
}

export interface PlanDetail extends Omit<PlanRow, "lessons"> {
  sessionId: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  employeeId: string;
  objectives: string | null;
  notes: string | null;
  items: PlanItem[];
  permissions: {
    canEdit: boolean;
    canSubmit: boolean;
    canReview: boolean;
    canDelete: boolean;
  };
}

export interface Combo {
  classId: string;
  className: string;
  level: number;
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  teacher: { id: string; name: string } | null;
}

export interface Options {
  restricted: boolean;
  combos: Combo[];
  teachers: { id: string; employeeNo: string; fullName: string }[];
}

export const usePlanOptions = (sessionId: string) =>
  useQuery({
    queryKey: ["lesson-plans", "options", sessionId],
    enabled: !!sessionId,
    queryFn: async () =>
      (
        await api.get<{ data: Options }>("/lesson-plans/options", {
          params: { sessionId },
        })
      ).data.data,
  });

export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Monday of the week containing this date. */
export function mondayOf(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

export const addDaysIso = (iso: string, n: number) =>
  new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

export const fmtWeek = (from: string, to: string) =>
  `${new Date(`${from.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })} – ${new Date(`${to.slice(0, 10)}T00:00:00Z`).toLocaleDateString(
    undefined,
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  )}`;

export const emptyItem = (date: string): PlanItem => ({
  date,
  topic: "",
  objectives: "",
  activities: "",
  resources: "",
  assessment: "",
  homework: "",
});
