import { describe, expect, it } from "vitest";
import {
  canReviewPlan,
  canSubmit,
  dateInWeek,
  isEditable,
  reviewProblem,
  weekOf,
} from "../modules/lessonplans/lessonplan.calc";
import {
  planSchema,
  planUpdateSchema,
  reviewSchema,
} from "../modules/lessonplans/lessonplan.schema";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const base = {
  sessionId: "session-1",
  sectionId: "section-1",
  subjectId: "subject-1",
  title: "Week 12: Fractions",
  weekStart: "2026-11-23",
  weekEnd: "2026-11-27",
  items: [
    {
      date: "2026-11-23",
      topic: "Equivalent fractions",
      objectives: "Compare fractions",
    },
    { date: "2026-11-25", topic: "Adding fractions" },
  ],
};

describe("lesson plan rules", () => {
  it("only drafts and returned plans are editable", () => {
    expect(isEditable("DRAFT")).toBe(true);
    expect(isEditable("RETURNED")).toBe(true);
    expect(isEditable("SUBMITTED")).toBe(false);
    expect(isEditable("APPROVED")).toBe(false);
  });

  it("needs at least one lesson before it can be submitted", () => {
    expect(canSubmit("DRAFT", 0)).toMatch(/at least one/);
    expect(canSubmit("DRAFT", 2)).toBeNull();
    expect(canSubmit("RETURNED", 1)).toBeNull();
    expect(canSubmit("SUBMITTED", 2)).toMatch(/already submitted/);
    expect(canSubmit("APPROVED", 2)).toMatch(/already approved/);
  });

  it("reviews only submitted plans and explains a return", () => {
    expect(canReviewPlan("SUBMITTED")).toBeNull();
    expect(canReviewPlan("DRAFT")).toMatch(/submitted/);
    expect(reviewProblem("SUBMITTED", "APPROVED", null)).toBeNull();
    expect(reviewProblem("SUBMITTED", "RETURNED", null)).toMatch(/change/);
    expect(reviewProblem("SUBMITTED", "RETURNED", "Add an assessment")).toBeNull();
  });

  it("finds the Monday-to-Sunday week of a date", () => {
    const w = weekOf(d("2026-11-25"));
    expect(w.start.toISOString().slice(0, 10)).toBe("2026-11-23");
    expect(w.end.toISOString().slice(0, 10)).toBe("2026-11-29");
  });
});

describe("lesson plan schema", () => {
  it("accepts a weekly plan with lessons inside the week", () => {
    const r = planSchema.parse(base);
    expect(r.items).toHaveLength(2);
    expect(dateInWeek(d("2026-11-27"), r.weekStart, r.weekEnd)).toBe(true);
  });

  it("rejects a lesson outside the week, a backwards week and a topic without text", () => {
    expect(
      planSchema.safeParse({
        ...base,
        items: [{ date: "2026-11-30", topic: "Next week" }],
      }).success,
    ).toBe(false);
    expect(
      planSchema.safeParse({ ...base, weekEnd: "2026-11-20" }).success,
    ).toBe(false);
    expect(
      planSchema.safeParse({
        ...base,
        items: [{ date: "2026-11-24", topic: "" }],
      }).success,
    ).toBe(false);
  });

  it("rejects a plan that covers more than a month", () => {
    expect(
      planSchema.safeParse({ ...base, weekEnd: "2027-01-10" }).success,
    ).toBe(false);
  });

  it("validates edits and reviews, requiring a note to return", () => {
    expect(
      planUpdateSchema.safeParse({
        title: base.title,
        weekStart: base.weekStart,
        weekEnd: base.weekEnd,
        items: base.items,
      }).success,
    ).toBe(true);
    expect(
      reviewSchema.safeParse({ decision: "APPROVED" }).success,
    ).toBe(true);
    expect(
      reviewSchema.safeParse({ decision: "RETURNED" }).success,
    ).toBe(false);
    expect(
      reviewSchema.safeParse({
        decision: "RETURNED",
        note: "Add the assessment activity",
      }).success,
    ).toBe(true);
  });
});
