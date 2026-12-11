import { z } from "zod";
import { emptyToUndef, opt, optEnum, optId } from "../../utils/zodHelpers";
import { TIME_RE } from "../exams/exams.calc";
import { spanDays } from "./calendar.calc";

const id = z.string().min(1);
const nullableId = z
  .preprocess(
    (v) => (v === "" || v === null ? null : v),
    z.string().min(1).nullable().optional(),
  )
  .transform((v) => v ?? null);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);
const time = z.preprocess(
  emptyToUndef,
  z.string().regex(TIME_RE, "Use the format HH:MM").nullable().optional(),
).transform((v) => v ?? null);
const dateOnly = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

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
export const AUDIENCES = ["SCHOOL", "CLASS", "SECTION"] as const;

const eventObject = z.object({
  sessionId: id,
  title: z.string().trim().min(1, "Give the event a title").max(120),
  description: text(2000),
  type: z.enum(EVENT_TYPES).default("OTHER"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  allDay: z.boolean().default(true),
  startTime: time,
  endTime: time,
  location: text(150),
  audience: z.enum(AUDIENCES).default("SCHOOL"),
  classId: nullableId,
  sectionId: nullableId,
  isPublished: z.boolean().default(true),
});
type EventValues = Omit<z.infer<typeof eventObject>, "sessionId">;
const checkEvent = (v: EventValues, ctx: z.RefinementCtx) => {
  if (v.endDate < v.startDate)
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "The end date is before the start date",
    });
  else if (spanDays(v.startDate, v.endDate) > 366)
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "An event can cover at most 366 days",
    });
  if (v.audience === "SCHOOL" && (v.classId || v.sectionId))
    ctx.addIssue({
      code: "custom",
      path: ["classId"],
      message: "A whole-school event cannot be tied to a class",
    });
  if (v.audience === "CLASS" && !v.classId)
    ctx.addIssue({
      code: "custom",
      path: ["classId"],
      message: "Choose the class",
    });
  if (v.audience === "SECTION" && !v.sectionId)
    ctx.addIssue({
      code: "custom",
      path: ["sectionId"],
      message: "Choose the section",
    });
  if (!v.allDay) {
    if (!v.startTime)
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message: "Give the start time or tick all day",
      });
    if (!v.endTime)
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "Give the end time or tick all day",
      });
    if (
      v.startTime &&
      v.endTime &&
      dateOnly(v.startDate).getTime() === dateOnly(v.endDate).getTime() &&
      v.endTime <= v.startTime
    )
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "The end time is before the start time",
      });
  }
};

export const eventSchema = eventObject.superRefine(checkEvent);
export type CalendarEventInput = z.infer<typeof eventSchema>;
export const eventUpdateSchema = eventObject
  .omit({ sessionId: true })
  .superRefine(checkEvent);

export const listEventSchema = z
  .object({
    sessionId: optId,
    from: z.preprocess(emptyToUndef, z.coerce.date().optional()),
    to: z.preprocess(emptyToUndef, z.coerce.date().optional()),
    type: optEnum(EVENT_TYPES),
    audience: optEnum(AUDIENCES),
    classId: optId,
    q: opt(100),
  })
  .superRefine((v, ctx) => {
    if (v.from && v.to && v.to < v.from)
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "The end date is before the start date",
      });
    else if (v.from && v.to && spanDays(v.from, v.to) > 400)
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "Choose at most 400 days",
      });
  });
export type ListEventQuery = z.infer<typeof listEventSchema>;
