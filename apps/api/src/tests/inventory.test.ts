import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  adjustDelta,
  isLow,
  lineTotal,
  shortfall,
  stockValue,
} from "../modules/inventory/inventory.calc";
import {
  adjustSchema,
  issueSchema,
  newItemSchema,
  purchaseSchema,
  returnSchema,
  supplierSchema,
} from "../modules/inventory/inventory.schema";

describe("stock rules", () => {
  it("is low only when a minimum is set and reached", () => {
    expect(isLow(5, 10)).toBe(true);
    expect(isLow(10, 10)).toBe(true);
    expect(isLow(11, 10)).toBe(false);
    expect(isLow(0, 0)).toBe(false);
  });
  it("works out the shortfall and the count difference", () => {
    expect(shortfall(4, 10)).toBe(6);
    expect(shortfall(12, 10)).toBe(0);
    expect(adjustDelta(20, 17)).toBe(-3);
    expect(adjustDelta(20, 25)).toBe(5);
  });
  it("rounds money to two decimals", () => {
    expect(lineTotal(3, 12.345).toFixed(2)).toBe("37.04");
    expect(stockValue(10, new Prisma.Decimal("2.50")).toFixed(2)).toBe("25.00");
    expect(stockValue(10, null).toFixed(2)).toBe("0.00");
  });
});

describe("payloads", () => {
  const line = { itemId: "a", quantity: 2, unitCost: 100 };
  const base = { purchaseDate: "2026-11-20", lines: [line] };
  it("defaults a new item and clears empty boxes", () => {
    const r = newItemSchema.parse({
      name: "A4 paper",
      categoryId: "c",
      openingStock: "",
    });
    expect(r.unit).toBe("pcs");
    expect(r.minStock).toBe(0);
    expect(r.openingStock).toBe(0);
    expect(r.location).toBeNull();
  });
  it("needs items, rejects duplicates and bad quantities in a purchase", () => {
    expect(purchaseSchema.safeParse(base).success).toBe(true);
    expect(purchaseSchema.safeParse({ ...base, lines: [] }).success).toBe(
      false,
    );
    expect(
      purchaseSchema.safeParse({ ...base, lines: [line, line] }).success,
    ).toBe(false);
    expect(
      purchaseSchema.safeParse({ ...base, lines: [{ ...line, quantity: 0 }] })
        .success,
    ).toBe(false);
    expect(
      purchaseSchema.safeParse({ ...base, lines: [{ ...line, unitCost: -1 }] })
        .success,
    ).toBe(false);
    expect(
      purchaseSchema.safeParse({ ...base, purchaseDate: "2999-01-01" }).success,
    ).toBe(false);
  });
  it("accepts a payment to record as an expense", () => {
    expect(
      purchaseSchema.safeParse({
        ...base,
        post: { categoryId: "e", method: "CASH", paidOn: "2026-11-20" },
      }).success,
    ).toBe(true);
    expect(
      purchaseSchema.safeParse({
        ...base,
        post: { categoryId: "e", method: "GOLD", paidOn: "2026-11-20" },
      }).success,
    ).toBe(false);
  });
  it("needs a recipient and items to issue, and a quantity to return", () => {
    const issue = {
      recipientType: "STAFF",
      recipientName: "Ali Khan",
      issueDate: "2026-11-20",
      lines: [{ itemId: "a", quantity: 1 }],
    };
    expect(issueSchema.safeParse(issue).success).toBe(true);
    expect(issueSchema.safeParse({ ...issue, recipientName: "" }).success).toBe(
      false,
    );
    expect(issueSchema.safeParse({ ...issue, lines: [] }).success).toBe(false);
    expect(
      returnSchema.safeParse({ lines: [{ lineId: "l", quantity: 1 }] }).success,
    ).toBe(true);
    expect(returnSchema.safeParse({ lines: [] }).success).toBe(false);
  });
  it("needs an explanation when the adjustment reason is Other", () => {
    expect(
      adjustSchema.safeParse({ itemId: "a", countedQty: 3, reason: "COUNT" })
        .success,
    ).toBe(true);
    expect(
      adjustSchema.safeParse({ itemId: "a", countedQty: 3, reason: "OTHER" })
        .success,
    ).toBe(false);
    expect(
      adjustSchema.safeParse({
        itemId: "a",
        countedQty: 3,
        reason: "OTHER",
        note: "Flood damage",
      }).success,
    ).toBe(true);
    expect(
      adjustSchema.safeParse({ itemId: "a", countedQty: -1, reason: "COUNT" })
        .success,
    ).toBe(false);
  });
  it("clears an empty supplier email and rejects a bad one", () => {
    expect(
      supplierSchema.parse({ name: "City Stationers", email: "" }).email,
    ).toBeNull();
    expect(
      supplierSchema.safeParse({ name: "City Stationers", email: "nope" })
        .success,
    ).toBe(false);
  });
});
