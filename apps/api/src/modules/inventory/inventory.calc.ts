import { Prisma } from "@prisma/client";

/** Low means a minimum is set and the stock has reached it. */
export const isLow = (stock: number, min: number) => min > 0 && stock <= min;
export const shortfall = (stock: number, min: number) =>
  Math.max(0, min - stock);
export const lineTotal = (qty: number, unitCost: Prisma.Decimal.Value) =>
  new Prisma.Decimal(unitCost).mul(qty).toDecimalPlaces(2);
/** How far a counted quantity is from the system's: positive when there is more than recorded. */
export const adjustDelta = (current: number, counted: number) =>
  counted - current;
export const stockValue = (stock: number, cost: Prisma.Decimal.Value | null) =>
  cost === null
    ? new Prisma.Decimal(0)
    : new Prisma.Decimal(cost).mul(stock).toDecimalPlaces(2);
