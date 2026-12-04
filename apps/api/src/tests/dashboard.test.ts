import { describe, expect, it } from "vitest";
import {
  fillMonths,
  percent,
  funnelStages,
  pctChange,
} from "../modules/dashboard/dashboard.calc";

describe("fillMonths", () => {
  it("returns every month with zeros for gaps", () => {
    const r = fillMonths(
      [
        { month: "2026-09", n: 4 },
        { month: "2026-11", n: 2 },
      ],
      ["2026-09", "2026-10", "2026-11"],
    );
    expect(r).toEqual([
      { month: "2026-09", count: 4 },
      { month: "2026-10", count: 0 },
      { month: "2026-11", count: 2 },
    ]);
  });
  it("ignores months outside the list", () => {
    expect(fillMonths([{ month: "2025-01", n: 9 }], ["2026-11"])).toEqual([
      { month: "2026-11", count: 0 },
    ]);
  });
});

describe("percent", () => {
  it("rounds to one decimal", () => expect(percent(1, 3)).toBe(33.3));
  it("is 0 when there is nothing to divide by", () =>
    expect(percent(5, 0)).toBe(0));
});

describe("change between periods", () => {
  it("works out the percentage, to one decimal", () => {
    expect(pctChange(110, 100)).toBe(10);
    expect(pctChange(90, 100)).toBe(-10);
    expect(pctChange(103.95, 100)).toBe(4);
    expect(pctChange(1, 3)).toBe(-66.7);
  });
  it("has no percentage when there was nothing before", () => {
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(0, 0)).toBe(0);
  });
});

describe("admission funnel", () => {
  it("counts everyone who got at least that far, so the steps only shrink", () => {
    const s = funnelStages({
      NEW: 4,
      CONTACTED: 3,
      INTERESTED: 2,
      ADMISSION_PENDING: 1,
      ADMITTED: 5,
      REJECTED: 2,
    });
    expect(s.map((x) => x.value)).toEqual([17, 11, 8, 5]);
    expect(s.map((x) => x.label)).toEqual([
      "Enquiries",
      "Contacted",
      "Interested",
      "Admitted",
    ]);
  });
  it("is all zeros with no enquiries", () =>
    expect(funnelStages({}).map((x) => x.value)).toEqual([0, 0, 0, 0]));
});
