import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { nextNo } from "../finance/finance.service";
import {
  adjustDelta,
  isLow,
  lineTotal,
  shortfall,
  stockValue,
} from "./inventory.calc";
import type {
  AdjustInput,
  IssueInput,
  IssueListQuery,
  ItemInput,
  ItemListQuery,
  NewItemInput,
  PostInput,
  PurchaseInput,
  PurchaseListQuery,
  ReturnInput,
  TxListQuery,
} from "./inventory.schema";

type Tx = Prisma.TransactionClient;
const OPTS = { timeout: 30_000, maxWait: 10_000 };
const D = (n: Prisma.Decimal.Value) => new Prisma.Decimal(n);
const f2 = (d: Prisma.Decimal) => d.toFixed(2);
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10));
const isUnique = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ---------------- Stock movement: the only way stock changes ----------------
/** Applies a change to an item's stock and returns the new balance. A decrease is refused if it would go below zero. */
async function moveStock(
  tx: Tx,
  item: { id: string; name: string },
  delta: number,
): Promise<number> {
  try {
    const row = await tx.inventoryItem.update({
      where:
        delta < 0
          ? { id: item.id, currentStock: { gte: -delta } }
          : { id: item.id },
      data: { currentStock: { increment: delta } },
      select: { currentStock: true },
    });
    return row.currentStock;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      throw ApiError.conflict(`Not enough stock of ${item.name}`);
    throw e;
  }
}

async function activeItems(tx: Tx, ids: string[]) {
  const rows = await tx.inventoryItem.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, isActive: true, lastUnitCost: true },
  });
  const by = new Map(rows.map((r) => [r.id, r]));
  for (const id of ids) {
    const r = by.get(id);
    if (!r) throw ApiError.badRequest("An item in the list was not found");
    if (!r.isActive) throw ApiError.conflict(`${r.name} is inactive`);
  }
  return by;
}

async function checkCategory(categoryId: string) {
  if (
    !(await prisma.inventoryCategory.findFirst({
      where: { id: categoryId, isActive: true },
      select: { id: true },
    }))
  )
    throw ApiError.badRequest("Choose an active category");
}

// ---------------- Items ----------------
async function nextItemCode(tx: Tx) {
  const c = await tx.counter.upsert({
    where: { key: "ITM" },
    create: { key: "ITM", value: 1 },
    update: { value: { increment: 1 } },
  });
  return `ITM-${String(c.value).padStart(4, "0")}`;
}

export async function createItem(userId: string, input: NewItemInput) {
  await checkCategory(input.categoryId);
  const { openingStock, openingCost, ...data } = input;
  return prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.create({
      data: {
        ...data,
        code: await nextItemCode(tx),
        currentStock: openingStock,
        lastUnitCost: openingCost ?? null,
      },
      select: { id: true, code: true },
    });
    if (openingStock > 0) {
      await tx.stockTransaction.create({
        data: {
          itemId: item.id,
          type: "OPENING",
          quantity: openingStock,
          balanceAfter: openingStock,
          unitCost: openingCost ?? null,
          date: todayUtc(),
          refNo: item.code,
          note: "Opening stock",
          createdById: userId,
        },
      });
    }
    return item;
  }, OPTS);
}

export async function updateItem(id: string, input: ItemInput) {
  const it = await prisma.inventoryItem.findUnique({
    where: { id },
    select: { categoryId: true },
  });
  if (!it) throw ApiError.notFound("Item not found");
  if (input.categoryId !== it.categoryId) await checkCategory(input.categoryId);
  await prisma.inventoryItem.update({ where: { id }, data: input });
  return { id };
}

const itemShape = (
  i: Prisma.InventoryItemGetPayload<{
    include: { category: { select: { id: true; name: true } } };
  }>,
) => ({
  id: i.id,
  code: i.code,
  name: i.name,
  category: i.category,
  unit: i.unit,
  minStock: i.minStock,
  currentStock: i.currentStock,
  lastUnitCost: i.lastUnitCost ? f2(i.lastUnitCost) : null,
  location: i.location,
  description: i.description,
  isActive: i.isActive,
  low: isLow(i.currentStock, i.minStock),
});

export async function listItems(q: ItemListQuery) {
  const where: Prisma.InventoryItemWhereInput = {
    ...(q.categoryId && { categoryId: q.categoryId }),
    ...(q.status && { isActive: q.status === "ACTIVE" }),
    ...(q.low && { minStock: { gt: 0 } }),
    ...(q.q && {
      OR: [
        { name: { contains: q.q, mode: "insensitive" } },
        { code: { contains: q.q, mode: "insensitive" } },
        { location: { contains: q.q, mode: "insensitive" } },
      ],
    }),
  };
  const include = { category: { select: { id: true, name: true } } } as const;
  if (q.low) {
    // Comparing two columns is not possible in the query, so low items are filtered here.
    const all = (
      await prisma.inventoryItem.findMany({
        where,
        include,
        orderBy: { name: "asc" },
        take: 5000,
      })
    ).filter((i) => isLow(i.currentStock, i.minStock));
    return {
      page: q.page,
      pageSize: q.pageSize,
      total: all.length,
      items: all
        .slice((q.page - 1) * q.pageSize, q.page * q.pageSize)
        .map(itemShape),
    };
  }
  const [rows, total] = await prisma.$transaction([
    prisma.inventoryItem.findMany({
      where,
      include,
      orderBy: { name: "asc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.inventoryItem.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map(itemShape),
  };
}

export async function summary() {
  const rows = await prisma.inventoryItem.findMany({
    where: { isActive: true },
    select: { currentStock: true, minStock: true, lastUnitCost: true },
  });
  return {
    items: rows.length,
    lowStock: rows.filter((r) => isLow(r.currentStock, r.minStock)).length,
    stockValue: f2(
      rows.reduce(
        (t, r) => t.plus(stockValue(r.currentStock, r.lastUnitCost)),
        D(0),
      ),
    ),
  };
}

export async function lowStock() {
  const rows = await prisma.inventoryItem.findMany({
    where: { isActive: true, minStock: { gt: 0 } },
    include: { category: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  return rows
    .filter((r) => isLow(r.currentStock, r.minStock))
    .map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category.name,
      unit: r.unit,
      currentStock: r.currentStock,
      minStock: r.minStock,
      shortfall: shortfall(r.currentStock, r.minStock),
      lastUnitCost: r.lastUnitCost ? f2(r.lastUnitCost) : null,
    }))
    .sort((a, b) => b.shortfall - a.shortfall || a.name.localeCompare(b.name));
}

// ---------------- Ledger ----------------
const txShape = (
  t: Prisma.StockTransactionGetPayload<{
    include: { item: { select: { name: true; code: true; unit: true } } };
  }>,
) => ({
  id: t.id,
  type: t.type,
  quantity: t.quantity,
  balanceAfter: t.balanceAfter,
  unitCost: t.unitCost ? f2(t.unitCost) : null,
  date: t.date,
  refNo: t.refNo,
  reason: t.reason,
  note: t.note,
  item: { name: t.item.name, code: t.item.code, unit: t.item.unit },
});
const txInclude = {
  item: { select: { name: true, code: true, unit: true } },
} as const;

export async function itemLedger(itemId: string) {
  return (
    await prisma.stockTransaction.findMany({
      where: { itemId },
      include: txInclude,
      orderBy: [{ createdAt: "desc" }],
      take: 100,
    })
  ).map(txShape);
}
export async function listTransactions(q: TxListQuery) {
  const where: Prisma.StockTransactionWhereInput = {
    ...(q.type && { type: q.type }),
    ...(q.itemId && { itemId: q.itemId }),
    ...((q.from || q.to) && {
      date: { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) },
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.stockTransaction.findMany({
      where,
      include: txInclude,
      orderBy: [{ createdAt: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.stockTransaction.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map(txShape),
  };
}

// ---------------- Purchases ----------------
async function createExpenseFor(
  tx: Tx,
  p: {
    purchaseNo: string;
    supplierName: string | null;
    invoiceNo: string | null;
    total: Prisma.Decimal;
    post: PostInput;
    userId: string;
    canApprove: boolean;
  },
) {
  const cat = await tx.expenseCategory.findFirst({
    where: { id: p.post.categoryId, isActive: true },
    select: { id: true },
  });
  if (!cat) throw ApiError.badRequest("Choose an active expense category");
  return tx.expense.create({
    data: {
      expenseNo: await nextNo(tx, "EXP", p.post.paidOn),
      categoryId: cat.id,
      description: `Stock purchase ${p.purchaseNo}${p.supplierName ? ` from ${p.supplierName}` : ""}`,
      amount: p.total,
      expenseDate: p.post.paidOn,
      method: p.post.method,
      paidTo: p.supplierName,
      reference: p.post.reference ?? p.invoiceNo ?? p.purchaseNo,
      status: p.canApprove ? "APPROVED" : "PENDING",
      createdById: p.userId,
      approvedById: p.canApprove ? p.userId : null,
      approvedAt: p.canApprove ? new Date() : null,
    },
    select: { id: true, expenseNo: true },
  });
}

export async function createPurchase(
  userId: string,
  input: PurchaseInput,
  canApprove: boolean,
) {
  const lines = input.lines.map((l) => ({
    ...l,
    total: lineTotal(l.quantity, l.unitCost),
  }));
  const total = lines.reduce((t, l) => t.plus(l.total), D(0));
  if (input.post && total.lte(0))
    throw ApiError.badRequest(
      "A purchase with no cost cannot be recorded as an expense",
    );
  const supplier = input.supplierId
    ? await prisma.supplier.findFirst({
        where: { id: input.supplierId, isActive: true },
        select: { name: true },
      })
    : null;
  if (input.supplierId && !supplier)
    throw ApiError.badRequest("Choose an active supplier");

  return prisma.$transaction(async (tx) => {
    const items = await activeItems(
      tx,
      lines.map((l) => l.itemId),
    );
    const purchaseNo = await nextNo(tx, "PUR", input.purchaseDate);
    const p = await tx.stockPurchase.create({
      data: {
        purchaseNo,
        supplierId: input.supplierId ?? null,
        purchaseDate: input.purchaseDate,
        invoiceNo: input.invoiceNo ?? null,
        notes: input.notes ?? null,
        totalAmount: total,
        createdById: userId,
        lines: {
          create: lines.map((l) => ({
            itemId: l.itemId,
            quantity: l.quantity,
            unitCost: l.unitCost,
            lineTotal: l.total,
          })),
        },
      },
      select: { id: true },
    });
    for (const l of lines) {
      const item = items.get(l.itemId)!;
      const balance = await moveStock(tx, item, l.quantity);
      if (l.unitCost > 0)
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: { lastUnitCost: l.unitCost },
        });
      await tx.stockTransaction.create({
        data: {
          itemId: item.id,
          type: "PURCHASE",
          quantity: l.quantity,
          balanceAfter: balance,
          unitCost: l.unitCost,
          date: input.purchaseDate,
          refNo: purchaseNo,
          purchaseId: p.id,
          createdById: userId,
        },
      });
    }
    let expenseNo: string | null = null;
    if (input.post) {
      const e = await createExpenseFor(tx, {
        purchaseNo,
        supplierName: supplier?.name ?? null,
        invoiceNo: input.invoiceNo ?? null,
        total,
        post: input.post,
        userId,
        canApprove,
      });
      await tx.stockPurchase.update({
        where: { id: p.id },
        data: { expenseId: e.id },
      });
      expenseNo = e.expenseNo;
    }
    return { id: p.id, purchaseNo, total: f2(total), expenseNo };
  }, OPTS);
}

/** For a purchase bought on credit and paid later. */
export async function postPurchase(
  id: string,
  post: PostInput,
  userId: string,
  canApprove: boolean,
) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.stockPurchase.findUnique({
      where: { id },
      include: { supplier: { select: { name: true } } },
    });
    if (!p) throw ApiError.notFound("Purchase not found");
    if (p.status !== "ACTIVE")
      throw ApiError.conflict("This purchase is cancelled");
    if (p.expenseId)
      throw ApiError.conflict(
        "This purchase is already recorded as an expense",
      );
    if (p.totalAmount.lte(0))
      throw ApiError.badRequest(
        "A purchase with no cost cannot be recorded as an expense",
      );
    const e = await createExpenseFor(tx, {
      purchaseNo: p.purchaseNo,
      supplierName: p.supplier?.name ?? null,
      invoiceNo: p.invoiceNo,
      total: p.totalAmount,
      post,
      userId,
      canApprove,
    });
    const claim = await tx.stockPurchase.updateMany({
      where: { id, expenseId: null },
      data: { expenseId: e.id },
    });
    if (claim.count === 0)
      throw ApiError.conflict("This purchase was just recorded as an expense");
    return { id, expenseNo: e.expenseNo };
  }, OPTS);
}

/** Takes the stock back out and voids the linked expense. Refused when some of the stock has already been used. */
export async function cancelPurchase(
  id: string,
  reason: string,
  userId: string,
) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.stockPurchase.findUnique({
      where: { id },
      include: {
        lines: { include: { item: { select: { id: true, name: true } } } },
      },
    });
    if (!p) throw ApiError.notFound("Purchase not found");
    const claim = await tx.stockPurchase.updateMany({
      where: { id, status: "ACTIVE" },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: reason,
      },
    });
    if (claim.count === 0)
      throw ApiError.conflict("This purchase is already cancelled");
    for (const l of p.lines) {
      const balance = await moveStock(tx, l.item, -l.quantity);
      await tx.stockTransaction.create({
        data: {
          itemId: l.item.id,
          type: "PURCHASE_CANCEL",
          quantity: -l.quantity,
          balanceAfter: balance,
          unitCost: l.unitCost,
          date: todayUtc(),
          refNo: p.purchaseNo,
          purchaseId: id,
          reason: "Purchase cancelled",
          note: reason,
          createdById: userId,
        },
      });
    }
    if (p.expenseId) {
      await tx.expense.updateMany({
        where: { id: p.expenseId, status: { in: ["PENDING", "APPROVED"] } },
        data: {
          status: "VOIDED",
          voidReason: `Stock purchase ${p.purchaseNo} cancelled: ${reason}`,
          voidedAt: new Date(),
        },
      });
    }
    return { id, purchaseNo: p.purchaseNo };
  }, OPTS);
}

export async function listPurchases(q: PurchaseListQuery) {
  const where: Prisma.StockPurchaseWhereInput = {
    ...(q.status && { status: q.status }),
    ...(q.supplierId && { supplierId: q.supplierId }),
    ...((q.from || q.to) && {
      purchaseDate: {
        ...(q.from && { gte: q.from }),
        ...(q.to && { lte: q.to }),
      },
    }),
    ...(q.q && {
      OR: [
        { purchaseNo: { contains: q.q, mode: "insensitive" } },
        { invoiceNo: { contains: q.q, mode: "insensitive" } },
        { supplier: { name: { contains: q.q, mode: "insensitive" } } },
        {
          lines: {
            some: { item: { name: { contains: q.q, mode: "insensitive" } } },
          },
        },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.stockPurchase.findMany({
      where,
      orderBy: [{ purchaseDate: "desc" }, { purchaseNo: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        supplier: { select: { name: true } },
        expense: { select: { expenseNo: true, status: true } },
        lines: { include: { item: { select: { name: true, unit: true } } } },
      },
    }),
    prisma.stockPurchase.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((p) => ({
      id: p.id,
      purchaseNo: p.purchaseNo,
      purchaseDate: p.purchaseDate,
      supplier: p.supplier?.name ?? null,
      invoiceNo: p.invoiceNo,
      notes: p.notes,
      total: f2(p.totalAmount),
      status: p.status,
      cancelReason: p.cancelReason,
      expense: p.expense,
      lines: p.lines.map((l) => ({
        item: l.item.name,
        unit: l.item.unit,
        quantity: l.quantity,
        unitCost: f2(l.unitCost),
        lineTotal: f2(l.lineTotal),
      })),
    })),
  };
}

// ---------------- Issuance and returns ----------------
export async function createIssue(userId: string, input: IssueInput) {
  if (
    input.employeeId &&
    !(await prisma.employee.findFirst({
      where: { id: input.employeeId, status: "ACTIVE" },
      select: { id: true },
    }))
  )
    throw ApiError.badRequest("Choose an active staff member");
  return prisma.$transaction(async (tx) => {
    const items = await activeItems(
      tx,
      input.lines.map((l) => l.itemId),
    );
    const issueNo = await nextNo(tx, "ISS", input.issueDate);
    const issue = await tx.stockIssue.create({
      data: {
        issueNo,
        recipientType: input.recipientType,
        recipientName: input.recipientName,
        employeeId: input.employeeId ?? null,
        issueDate: input.issueDate,
        purpose: input.purpose ?? null,
        issuedById: userId,
        lines: {
          create: input.lines.map((l) => ({
            itemId: l.itemId,
            quantity: l.quantity,
          })),
        },
      },
      select: { id: true },
    });
    for (const l of input.lines) {
      const item = items.get(l.itemId)!;
      const balance = await moveStock(tx, item, -l.quantity);
      await tx.stockTransaction.create({
        data: {
          itemId: item.id,
          type: "ISSUE",
          quantity: -l.quantity,
          balanceAfter: balance,
          unitCost: item.lastUnitCost,
          date: input.issueDate,
          refNo: issueNo,
          issueId: issue.id,
          createdById: userId,
        },
      });
    }
    return { id: issue.id, issueNo };
  }, OPTS);
}

export async function returnIssued(
  userId: string,
  issueId: string,
  input: ReturnInput,
) {
  const issue = await prisma.stockIssue.findUnique({
    where: { id: issueId },
    include: {
      lines: {
        include: {
          item: { select: { id: true, name: true, lastUnitCost: true } },
        },
      },
    },
  });
  if (!issue) throw ApiError.notFound("Issue not found");
  return prisma.$transaction(async (tx) => {
    for (const r of input.lines) {
      const line = issue.lines.find((l) => l.id === r.lineId);
      if (!line)
        throw ApiError.badRequest("A line does not belong to this issue");
      const claim = await tx.stockIssueLine.updateMany({
        where: {
          id: line.id,
          returnedQty: { lte: line.quantity - r.quantity },
        },
        data: { returnedQty: { increment: r.quantity } },
      });
      if (claim.count === 0)
        throw ApiError.conflict(
          `${line.item.name}: more than was issued would be returned`,
        );
      const balance = await moveStock(tx, line.item, r.quantity);
      await tx.stockTransaction.create({
        data: {
          itemId: line.item.id,
          type: "RETURN",
          quantity: r.quantity,
          balanceAfter: balance,
          unitCost: line.item.lastUnitCost,
          date: todayUtc(),
          refNo: issue.issueNo,
          issueId,
          createdById: userId,
        },
      });
    }
    return {
      id: issueId,
      returned: input.lines.reduce((t, l) => t + l.quantity, 0),
    };
  }, OPTS);
}

export async function listIssues(q: IssueListQuery) {
  const where: Prisma.StockIssueWhereInput = {
    ...((q.from || q.to) && {
      issueDate: { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) },
    }),
    ...(q.q && {
      OR: [
        { issueNo: { contains: q.q, mode: "insensitive" } },
        { recipientName: { contains: q.q, mode: "insensitive" } },
        {
          lines: {
            some: { item: { name: { contains: q.q, mode: "insensitive" } } },
          },
        },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.stockIssue.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { issueNo: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        lines: { include: { item: { select: { name: true, unit: true } } } },
      },
    }),
    prisma.stockIssue.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((i) => ({
      id: i.id,
      issueNo: i.issueNo,
      issueDate: i.issueDate,
      recipientType: i.recipientType,
      recipientName: i.recipientName,
      purpose: i.purpose,
      outstanding: i.lines.some((l) => l.returnedQty < l.quantity),
      lines: i.lines.map((l) => ({
        id: l.id,
        item: l.item.name,
        unit: l.item.unit,
        quantity: l.quantity,
        returnedQty: l.returnedQty,
      })),
    })),
  };
}

// ---------------- Adjustments ----------------
export async function adjustStock(userId: string, input: AdjustInput) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findUnique({
      where: { id: input.itemId },
      select: { id: true, name: true, currentStock: true },
    });
    if (!item) throw ApiError.notFound("Item not found");
    const delta = adjustDelta(item.currentStock, input.countedQty);
    if (delta === 0)
      throw ApiError.conflict(
        "The counted quantity matches the system. Nothing to adjust.",
      );
    // Only if the stock has not moved since it was read.
    const r = await tx.inventoryItem.updateMany({
      where: { id: item.id, currentStock: item.currentStock },
      data: { currentStock: input.countedQty },
    });
    if (r.count === 0)
      throw ApiError.conflict(
        "The stock changed while you were counting. Count again.",
      );
    const today = todayUtc();
    await tx.stockTransaction.create({
      data: {
        itemId: item.id,
        type: "ADJUSTMENT",
        quantity: delta,
        balanceAfter: input.countedQty,
        date: today,
        refNo: await nextNo(tx, "ADJ", today),
        reason: input.reason,
        note: input.note ?? null,
        createdById: userId,
      },
    });
    return { id: item.id, name: item.name, delta, newStock: input.countedQty };
  }, OPTS);
}

export async function listAdjustmentsHelperUnused() {
  return null;
}
