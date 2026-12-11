import { z } from "zod";
import { emptyToUndef, opt, optDate, optEnum, optId } from "../../utils/zodHelpers";
import { dateInWeek, spanDays } from "./lessonplan.calc";

const id = z.string().min(1);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);

export const PLAN_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "RETURNED",
] as const;

export const planItemSchema = z.object({
  date: z.coerce.date(),
  topic: z.string().trim().min(1, "Give the lesson a topic").max(150),
  objectives: text(1000),
  activities: text(1000),
  resources: text(500),
  assessment: text(500),
  homework: text(500),
});
export type PlanItemInput = z.infer<typeof planItemSchema>;

const items = z
  .array(planItemSchema)
  .max(40, "A weekly plan can have at most 40 lessons")
  .default([]);

const week = (v: { weekStart: Date; weekEnd: Date }) => {
  if (v.weekEnd < v.weekStart) return "The week ends before it starts";
  if (spanDays(v.weekStart, v.weekEnd) > 31)
    return "A plan can cover at most 31 days";
  return null;
};
const outsideWeek = (
  rows: PlanItemInput[],
  v: { weekStart: Date; weekEnd: Date },
) =>
  rows.some((r) => !dateInWeek(r.date, v.weekStart, v.weekEnd))
    ? { path: ["items"], message: "A lesson date is outside the plan week" }
    : null;

export const planSchema = z
  .object({
    sessionId: id,
    sectionId: id,
    subjectId: id,
    employeeId: optId,
    title: z.string().trim().min(3, "Give the plan a title").max(120),
    weekStart: z.coerce.date(),
    weekEnd: z.coerce.date(),
    objectives: text(2000),
    notes: text(2000),
    items,
  })
  .superRefine((v, ctx) => {
    const w = week(v);
    if (w)
      return ctx.addIssue({
        code: "custom",
        path: ["weekEnd"],
        message: w,
      });
    const o = outsideWeek(v.items, v);
    if (o) ctx.addIssue({ code: "custom", path: o.path, message: o.message });
  });
export type PlanInput = z.infer<typeof planSchema>;

export const planUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    weekStart: z.coerce.date(),
    weekEnd: z.coerce.date(),
    objectives: text(2000),
    notes: text(2000),
    items,
  })
  .superRefine((v, ctx) => {
    const w = week(v);
    if (w)
      return ctx.addIssue({
        code: "custom",
        path: ["weekEnd"],
        message: w,
      });
    const o = outsideWeek(v.items, v);
    if (o) ctx.addIssue({ code: "custom", path: o.path, message: o.message });
  });
export type PlanUpdate = z.infer<typeof planUpdateSchema>;

export const listPlanSchema = z.object({
  sessionId: optId,
  classId: optId,
  sectionId: optId,
  subjectId: optId,
  employeeId: optId,
  status: optEnum(PLAN_STATUSES),
  q: opt(100),
  from: optDate,
  to: optDate,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListPlanQuery = z.infer<typeof listPlanSchema>;

export const sessionQuerySchema = z.object({ sessionId: id });

export const reviewSchema = z
  .object({
    decision: z.enum(["APPROVED", "RETURNED"]),
    note: text(1000),
  })
  .superRefine((v, ctx) => {
    if (v.decision === "RETURNED" && !v.note)
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Tell the teacher what needs to change",
      });
  });
export type ReviewInput = z.infer<typeof reviewSchema>;
