import { prisma } from "../../config/prisma";
import type { TReport } from "../transport/transport.reports";
import { isLow, shortfall, stockValue } from "./inventory.calc";
import type { InvReportType, ReportQuery } from "./inventory.schema";

type Row = Record<string, string | number | null>;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (d: Date | null) => (d ? iso(d) : "");
const todayUtc = () => new Date(iso(new Date()));
const money = (key: string, header: string) => ({
  key,
  header,
  kind: "money" as const,
  width: 14,
});
const round = (n: number) => Math.round(n * 100) / 100;
const label = (s: string) =>
  s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
const range = (q: ReportQuery) => {
  const to = q.to ?? todayUtc();
  return { from: q.from ?? new Date(to.getTime() - 29 * 86_400_000), to };
};

async function stock(q: ReportQuery): Promise<TReport> {
  const items = await prisma.inventoryItem.findMany({
    where: {
      isActive: true,
      ...(q.categoryId && { categoryId: q.categoryId }),
    },
    include: { category: { select: { name: true } } },
    orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    take: 5000,
  });
  const rows: Row[] = items.map((i) => ({
    code: i.code,
    item: i.name,
    category: i.category.name,
    unit: i.unit,
    stock: i.currentStock,
    min: i.minStock,
    state: isLow(i.currentStock, i.minStock) ? "Low" : "OK",
    cost: i.lastUnitCost ? Number(i.lastUnitCost.toFixed(2)) : 0,
    value: Number(stockValue(i.currentStock, i.lastUnitCost).toFixed(2)),
  }));
  if (rows.length)
    rows.push({
      code: "Total",
      item: "",
      category: "",
      unit: "",
      stock: rows.reduce((t, r) => t + Number(r.stock), 0),
      min: null,
      state: "",
      cost: 0,
      value: round(rows.reduce((t, r) => t + Number(r.value), 0)),
    });
  return {
    title: "Current stock",
    columns: [
      { key: "code", header: "Code", width: 11 },
      { key: "item", header: "Item", width: 30 },
      { key: "category", header: "Category", width: 18 },
      { key: "unit", header: "Unit", width: 8 },
      { key: "stock", header: "In stock", width: 10 },
      { key: "min", header: "Minimum", width: 10 },
      { key: "state", header: "Level", width: 8 },
      money("cost", "Last cost"),
      money("value", "Value"),
    ],
    rows,
    note: "Value is the quantity in stock at the last purchase price, so it is an estimate.",
  };
}

async function movements(q: ReportQuery): Promise<TReport> {
  const { from, to } = range(q);
  const list = await prisma.stockTransaction.findMany({
    where: {
      date: { gte: from, lte: to },
      ...(q.itemId && { itemId: q.itemId }),
      ...(q.categoryId && { item: { categoryId: q.categoryId } }),
    },
    include: { item: { select: { code: true, name: true, unit: true } } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    take: 10000,
  });
  return {
    title: `Stock movements ${day(from)} to ${day(to)}`,
    columns: [
      { key: "date", header: "Date", width: 12 },
      { key: "item", header: "Item", width: 28 },
      { key: "type", header: "Type", width: 16 },
      { key: "qty", header: "Change", width: 10 },
      { key: "balance", header: "Balance", width: 10 },
      { key: "ref", header: "Reference", width: 16 },
      { key: "note", header: "Reason or note", width: 30 },
    ],
    rows: list.map((t) => ({
      date: day(t.date),
      item: `${t.item.name} (${t.item.code})`,
      type: label(t.type),
      qty: t.quantity,
      balance: t.balanceAfter,
      ref: t.refNo ?? "",
      note: [t.reason ? label(t.reason) : "", t.note ?? ""]
        .filter(Boolean)
        .join(": "),
    })),
  };
}

async function purchases(q: ReportQuery): Promise<TReport> {
  const { from, to } = range(q);
  const list = await prisma.stockPurchase.findMany({
    where: {
      purchaseDate: { gte: from, lte: to },
      ...(q.supplierId && { supplierId: q.supplierId }),
    },
    orderBy: [{ purchaseDate: "asc" }, { purchaseNo: "asc" }],
    take: 5000,
    include: {
      supplier: { select: { name: true } },
      expense: { select: { expenseNo: true } },
      _count: { select: { lines: true } },
    },
  });
  const rows: Row[] = list.map((p) => ({
    no: p.purchaseNo,
    date: day(p.purchaseDate),
    supplier: p.supplier?.name ?? "",
    invoice: p.invoiceNo ?? "",
    items: p._count.lines,
    total: Number(p.totalAmount.toFixed(2)),
    status: label(p.status),
    expense: p.expense?.expenseNo ?? "Not recorded",
  }));
  if (rows.length)
    rows.push({
      no: "Total (active purchases)",
      date: "",
      supplier: "",
      invoice: "",
      items: null,
      total: round(
        list
          .filter((p) => p.status === "ACTIVE")
          .reduce((t, p) => t + Number(p.totalAmount), 0),
      ),
      status: "",
      expense: "",
    });
  return {
    title: `Stock purchases ${day(from)} to ${day(to)}`,
    columns: [
      { key: "no", header: "Purchase", width: 18 },
      { key: "date", header: "Date", width: 12 },
      { key: "supplier", header: "Supplier", width: 24 },
      { key: "invoice", header: "Invoice", width: 14 },
      { key: "items", header: "Items", width: 8 },
      money("total", "Total"),
      { key: "status", header: "Status", width: 12 },
      { key: "expense", header: "Expense", width: 16 },
    ],
    rows,
  };
}

async function issues(q: ReportQuery): Promise<TReport> {
  const { from, to } = range(q);
  const list = await prisma.stockIssue.findMany({
    where: {
      issueDate: { gte: from, lte: to },
      ...(q.itemId && { lines: { some: { itemId: q.itemId } } }),
    },
    orderBy: [{ issueDate: "asc" }, { issueNo: "asc" }],
    take: 5000,
    include: {
      lines: { include: { item: { select: { name: true, unit: true } } } },
    },
  });
  const rows: Row[] = list.flatMap((i) =>
    i.lines
      .filter((l) => !q.itemId || true)
      .map((l) => ({
        no: i.issueNo,
        date: day(i.issueDate),
        to: i.recipientName,
        type: label(i.recipientType),
        item: l.item.name,
        unit: l.item.unit,
        issued: l.quantity,
        returned: l.returnedQty,
        kept: l.quantity - l.returnedQty,
        purpose: i.purpose ?? "",
      })),
  );
  return {
    title: `Stock issued ${day(from)} to ${day(to)}`,
    columns: [
      { key: "no", header: "Issue", width: 16 },
      { key: "date", header: "Date", width: 12 },
      { key: "to", header: "Issued to", width: 24 },
      { key: "type", header: "Type", width: 12 },
      { key: "item", header: "Item", width: 26 },
      { key: "unit", header: "Unit", width: 8 },
      { key: "issued", header: "Issued", width: 9 },
      { key: "returned", header: "Returned", width: 10 },
      { key: "kept", header: "With recipient", width: 14 },
      { key: "purpose", header: "Purpose", width: 24 },
    ],
    rows,
  };
}

async function lowstock(q: ReportQuery): Promise<TReport> {
  const items = await prisma.inventoryItem.findMany({
    where: {
      isActive: true,
      minStock: { gt: 0 },
      ...(q.categoryId && { categoryId: q.categoryId }),
    },
    include: { category: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  const rows: Row[] = items
    .filter((i) => isLow(i.currentStock, i.minStock))
    .map((i) => ({
      code: i.code,
      item: i.name,
      category: i.category.name,
      unit: i.unit,
      stock: i.currentStock,
      min: i.minStock,
      short: shortfall(i.currentStock, i.minStock),
      cost: i.lastUnitCost ? Number(i.lastUnitCost.toFixed(2)) : 0,
    }));
  rows.sort((a, b) => Number(b.short) - Number(a.short));
  return {
    title: "Items at or below their minimum",
    columns: [
      { key: "code", header: "Code", width: 11 },
      { key: "item", header: "Item", width: 30 },
      { key: "category", header: "Category", width: 18 },
      { key: "unit", header: "Unit", width: 8 },
      { key: "stock", header: "In stock", width: 10 },
      { key: "min", header: "Minimum", width: 10 },
      { key: "short", header: "Short by", width: 10 },
      money("cost", "Last cost"),
    ],
    rows,
    note: rows.length ? undefined : "Everything is above its minimum.",
  };
}

export function buildInventoryReport(
  type: InvReportType,
  q: ReportQuery,
): Promise<TReport> {
  switch (type) {
    case "stock":
      return stock(q);
    case "movements":
      return movements(q);
    case "purchases":
      return purchases(q);
    case "issues":
      return issues(q);
    case "lowstock":
      return lowstock(q);
  }
}
