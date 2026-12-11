const DAY = 86_400_000;
const dayOf = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Only drafts and returned plans may be edited. */
export const isEditable = (status: string) =>
  status === "DRAFT" || status === "RETURNED";

export const canSubmit = (status: string, itemCount: number): string | null => {
  if (status === "SUBMITTED") return "This plan is already submitted";
  if (status === "APPROVED") return "This plan is already approved";
  if (!isEditable(status)) return "This plan cannot be submitted";
  if (itemCount === 0)
    return "Add at least one lesson before submitting the plan";
  return null;
};

/** A review is only possible while the plan is waiting for one. */
export const canReviewPlan = (status: string): string | null =>
  status === "SUBMITTED" ? null : "Only submitted plans can be reviewed";

export const reviewProblem = (
  status: string,
  decision: "APPROVED" | "RETURNED",
  note: string | null,
): string | null => {
  const gate = canReviewPlan(status);
  if (gate) return gate;
  if (decision === "RETURNED" && !note)
    return "Tell the teacher what needs to change";
  return null;
};

export const spanDays = (start: Date, end: Date) =>
  Math.round((dayOf(end).getTime() - dayOf(start).getTime()) / DAY) + 1;

export const dateInWeek = (date: Date, start: Date, end: Date) => {
  const t = dayOf(date).getTime();
  return t >= dayOf(start).getTime() && t <= dayOf(end).getTime();
};

/** Monday to Sunday containing the date, used by the create form. */
export function weekOf(date: Date) {
  const d = dayOf(date);
  const offset = (d.getUTCDay() + 6) % 7;
  const start = new Date(d.getTime() - offset * DAY);
  const end = new Date(start.getTime() + 6 * DAY);
  return { start, end };
}
