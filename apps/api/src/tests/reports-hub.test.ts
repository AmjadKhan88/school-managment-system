import { describe, expect, it } from "vitest";
import {
  csvCell,
  examStats,
  share,
  tally,
  toCsv,
} from "../modules/reports/hub.calc";
import { hubQuery, typeParam } from "../modules/reports/hub.schema";

describe("counting", () => {
  it("counts boys, girls and others per group", () => {
    const rows = [
      { k: "a", g: "MALE" },
      { k: "a", g: "FEMALE" },
      { k: "a", g: "MALE" },
      { k: "b", g: "OTHER" },
    ];
    const t = tally(
      rows,
      (r) => r.k,
      (r) => r.g,
    );
    expect(t.get("a")).toEqual({ boys: 2, girls: 1, other: 0 });
    expect(t.get("b")).toEqual({ boys: 0, girls: 0, other: 1 });
  });
  it("works out a share to one decimal and never divides by zero", () => {
    expect(share(1, 3)).toBe(33.3);
    expect(share(0, 0)).toBe(0);
  });
});

describe("exam statistics", () => {
  const rows = [
    { classId: "c1", name: "Ali", percentage: 80, result: "PASS" },
    { classId: "c1", name: "Sara", percentage: 92.5, result: "PASS" },
    { classId: "c1", name: "Omar", percentage: 30, result: "FAIL" },
    { classId: "c2", name: "Zain", percentage: null, result: "FAIL" },
  ];
  it("gives pass rate, average, highest and top student per class", () => {
    const s = examStats(rows);
    const c1 = s.find((x) => x.classId === "c1")!;
    expect(c1).toMatchObject({
      students: 3,
      passed: 2,
      failed: 1,
      passRate: 66.7,
      highest: 92.5,
      top: "Sara",
    });
    expect(c1.average).toBe(67.5);
  });
  it("copes with a class that has no scores", () =>
    expect(examStats(rows).find((x) => x.classId === "c2")).toMatchObject({
      average: 0,
      highest: 0,
      top: "",
      failed: 1,
    }));
});

describe("CSV output", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(12.5)).toBe("12.5");
  });
  it("makes text that starts like a formula harmless", () => {
    expect(csvCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("-5 off")).toBe("'-5 off");
    expect(csvCell(-5)).toBe("-5");
  });
  it("writes a header and one line per row", () => {
    expect(
      toCsv(
        [
          { key: "a", header: "A" },
          { key: "b", header: "B, two" },
        ],
        [
          { a: 1, b: "x" },
          { a: 2, b: null },
        ],
      ),
    ).toBe('A,"B, two"\r\n1,x\r\n2,');
  });
});

describe("payloads", () => {
  it("accepts only the four reports and known filters", () => {
    expect(typeParam.safeParse({ type: "admissions" }).success).toBe(true);
    expect(typeParam.safeParse({ type: "secrets" }).success).toBe(false);
    expect(hubQuery.safeParse({ view: "month", format: "csv" }).success).toBe(
      true,
    );
    expect(hubQuery.safeParse({ view: "year" }).success).toBe(false);
    expect(hubQuery.safeParse({ applicant: "PARENT" }).success).toBe(false);
  });
});
