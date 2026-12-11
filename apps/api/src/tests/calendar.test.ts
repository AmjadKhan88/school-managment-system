import { describe, expect, it } from "vitest";
import {
  datesCovered,
  monthGrid,
  spanDays,
  timeLabel,
} from "../modules/calendar/calendar.calc";
import {
  eventSchema,
  listEventSchema,
} from "../modules/calendar/calendar.schema";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const base = {
  sessionId: "session-1",
  title: "Independence Day",
  type: "HOLIDAY",
  startDate: "2026-08-14",
  endDate: "2026-08-14",
  allDay: true,
  audience: "SCHOOL",
  isPublished: true,
};

describe("calendar events", () => {
  it("accepts a whole-school holiday and derives its duration", () => {
    const r = eventSchema.parse(base);
    expect(r.type).toBe("HOLIDAY");
    expect(spanDays(r.startDate, r.endDate)).toBe(1);
    expect(timeLabel({ ...r })).toBe("All day");
  });

  it("rejects an event that ends before it starts or covers more than a year", () => {
    expect(
      eventSchema.safeParse({ ...base, endDate: "2026-08-13" }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({ ...base, endDate: "2027-09-01" }).success,
    ).toBe(false);
  });

  it("ties a class or section event to the right target", () => {
    expect(
      eventSchema.safeParse({ ...base, audience: "CLASS" }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({
        ...base,
        audience: "CLASS",
        classId: "class-1",
      }).success,
    ).toBe(true);
    expect(
      eventSchema.safeParse({ ...base, audience: "SECTION" }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({
        ...base,
        audience: "SCHOOL",
        classId: "class-1",
      }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({
        ...base,
        audience: "SECTION",
        sectionId: "section-1",
      }).success,
    ).toBe(true);
  });

  it("needs a start and end time for a timed event, and end after start on one day", () => {
    expect(eventSchema.safeParse({ ...base, allDay: false }).success).toBe(
      false,
    );
    expect(
      eventSchema.safeParse({
        ...base,
        allDay: false,
        startTime: "09:00",
        endTime: "08:00",
      }).success,
    ).toBe(false);
    expect(
      eventSchema.parse({
        ...base,
        allDay: false,
        startTime: "09:00",
        endTime: "10:30",
      }).startTime,
    ).toBe("09:00");
  });

  it("limits a listing range to 400 days", () => {
    expect(
      listEventSchema.safeParse({
        from: "2026-01-01",
        to: "2026-12-31",
      }).success,
    ).toBe(true);
    expect(
      listEventSchema.safeParse({
        from: "2026-01-01",
        to: "2027-12-31",
      }).success,
    ).toBe(false);
  });
});

describe("calendar grid", () => {
  it("draws Monday-first weeks around the month", () => {
    const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(g.days[0].date).toBe("2026-11-30");
    expect(g.days.at(-1)!.date).toBe("2027-01-03");
    expect(g.days).toHaveLength(35);
    expect(g.days.filter((x) => x.inMonth)).toHaveLength(31);
  });

  it("lists every date a multi-day event covers", () => {
    expect(datesCovered(d("2026-12-20"), d("2026-12-22"))).toEqual([
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
    ]);
  });
});
