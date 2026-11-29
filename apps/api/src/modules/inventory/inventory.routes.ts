import { Router } from "express";
import { prisma } from "../../config/prisma";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { ApiError } from "../../utils/ApiError";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { sendXlsx } from "../../utils/excel";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import { searchBorrowers } from "../library/library.service";
import { buildInventoryReport } from "./inventory.reports";
import {
  adjustSchema,
  AdjustInput,
  categorySchema,
  employeeSearchSchema,
  InvReportType,
  issueListSchema,
  IssueListQuery,
  issueSchema,
  IssueInput,
  itemListSchema,
  ItemListQuery,
  itemSchema,
  ItemInput,
  newItemSchema,
  NewItemInput,
  postSchema,
  PostInput,
  purchaseListSchema,
  PurchaseListQuery,
  purchaseSchema,
  PurchaseInput,
  reasonSchema,
  reportParamSchema,
  reportQuerySchema,
  ReportQuery,
  returnSchema,
  ReturnInput,
  supplierSchema,
  txListSchema,
  TxListQuery,
} from "./inventory.schema";
import {
  adjustStock,
  cancelPurchase,
  createIssue,
  createItem,
  createPurchase,
  itemLedger,
  listIssues,
  listItems,
  listPurchases,
  listTransactions,
  lowStock,
  postPurchase,
  returnIssued,
  summary,
  updateItem,
} from "./inventory.service";

export const inventoryRouter = Router();

/** Recording an expense needs the expenses permission too. Approval follows the person's own rights. */
const expenseRights = (req: { user?: { permissions: Set<string> } }) => ({
  canRecord: req.user!.permissions.has("expenses:CREATE"),
  canApprove: req.user!.permissions.has("expenses:APPROVE"),
});
const needExpenseRight = (ok_: boolean) => {
  if (!ok_)
    throw ApiError.forbidden(
      "You need permission to record expenses to do this",
    );
};

inventoryRouter.get(
  "/summary",
  authorize("inventory", "VIEW"),
  h(async (_req, res) => ok(res, await summary())),
);

// =========================== Categories ===========================
inventoryRouter.get(
  "/categories",
  authorize("inventory", "VIEW"),
  h(async (_req, res) =>
    ok(
      res,
      await prisma.inventoryCategory.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
    ),
  ),
);
inventoryRouter.post(
  "/categories",
  authorize("inventory", "CREATE"),
  validate(categorySchema),
  h(async (req, res) => {
    const row = await prisma.inventoryCategory.create({ data: req.body });
    await writeAudit(req, {
      action: "INVENTORY_CATEGORY_CREATED",
      entity: "inventory_categories",
      entityId: row.id,
      newValues: row,
    });
    ok(res, row, 201);
  }),
);
inventoryRouter.put(
  "/categories/:id",
  authorize("inventory", "EDIT"),
  validate(idParam, "params"),
  validate(categorySchema),
  h(async (req, res) => {
    const row = await prisma.inventoryCategory.update({
      where: { id: req.params.id },
      data: req.body,
    });
    await writeAudit(req, {
      action: "INVENTORY_CATEGORY_UPDATED",
      entity: "inventory_categories",
      entityId: row.id,
      newValues: row,
    });
    ok(res, row);
  }),
);
inventoryRouter.delete(
  "/categories/:id",
  authorize("inventory", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    await prisma.inventoryCategory.delete({ where: { id: req.params.id } }); // Restrict FK: refused once items use it
    await writeAudit(req, {
      action: "INVENTORY_CATEGORY_DELETED",
      entity: "inventory_categories",
      entityId: req.params.id,
    });
    ok(res, { id: req.params.id });
  }),
);

// =========================== Suppliers ===========================
inventoryRouter.get(
  "/suppliers",
  authorize("inventory", "VIEW"),
  h(async (_req, res) =>
    ok(res, await prisma.supplier.findMany({ orderBy: { name: "asc" } })),
  ),
);
inventoryRouter.post(
  "/suppliers",
  authorize("inventory", "CREATE"),
  validate(supplierSchema),
  h(async (req, res) => {
    const row = await prisma.supplier.create({ data: req.body });
    await writeAudit(req, {
      action: "SUPPLIER_CREATED",
      entity: "suppliers",
      entityId: row.id,
      newValues: row,
    });
    ok(res, row, 201);
  }),
);
inventoryRouter.put(
  "/suppliers/:id",
  authorize("inventory", "EDIT"),
  validate(idParam, "params"),
  validate(supplierSchema),
  h(async (req, res) => {
    const row = await prisma.supplier.update({
      where: { id: req.params.id },
      data: req.body,
    });
    await writeAudit(req, {
      action: "SUPPLIER_UPDATED",
      entity: "suppliers",
      entityId: row.id,
      newValues: row,
    });
    ok(res, row);
  }),
);
inventoryRouter.delete(
  "/suppliers/:id",
  authorize("inventory", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    await prisma.supplier.delete({ where: { id: req.params.id } }); // Restrict FK: refused once purchases use it
    await writeAudit(req, {
      action: "SUPPLIER_DELETED",
      entity: "suppliers",
      entityId: req.params.id,
    });
    ok(res, { id: req.params.id });
  }),
);

// =========================== Items ===========================
inventoryRouter.get(
  "/items",
  authorize("inventory", "VIEW"),
  validate(itemListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listItems(req.query as unknown as ItemListQuery)),
  ),
);
inventoryRouter.post(
  "/items",
  authorize("inventory", "CREATE"),
  validate(newItemSchema),
  h(async (req, res) => {
    const r = await createItem(req.user!.id, req.body as NewItemInput);
    await writeAudit(req, {
      action: "INVENTORY_ITEM_CREATED",
      entity: "inventory_items",
      entityId: r.id,
      newValues: {
        code: r.code,
        name: req.body.name,
        openingStock: req.body.openingStock,
      },
    });
    ok(res, r, 201);
  }),
);
inventoryRouter.put(
  "/items/:id",
  authorize("inventory", "EDIT"),
  validate(idParam, "params"),
  validate(itemSchema),
  h(async (req, res) => {
    const r = await updateItem(req.params.id, req.body as ItemInput);
    await writeAudit(req, {
      action: "INVENTORY_ITEM_UPDATED",
      entity: "inventory_items",
      entityId: r.id,
      newValues: req.body,
    });
    ok(res, r);
  }),
);
inventoryRouter.get(
  "/items/:id/ledger",
  authorize("inventory", "VIEW"),
  validate(idParam, "params"),
  h(async (req, res) => ok(res, await itemLedger(req.params.id))),
);
inventoryRouter.get(
  "/low-stock",
  authorize("inventory", "VIEW"),
  h(async (_req, res) => ok(res, await lowStock())),
);
inventoryRouter.get(
  "/transactions",
  authorize("inventory", "VIEW"),
  validate(txListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listTransactions(req.query as unknown as TxListQuery)),
  ),
);

// =========================== Purchases ===========================
inventoryRouter.get(
  "/expense-categories",
  authorize("inventory", "VIEW"),
  h(async (_req, res) =>
    ok(
      res,
      await prisma.expenseCategory.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      }),
    ),
  ),
);
inventoryRouter.get(
  "/purchases",
  authorize("inventory", "VIEW"),
  validate(purchaseListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listPurchases(req.query as unknown as PurchaseListQuery)),
  ),
);
inventoryRouter.post(
  "/purchases",
  authorize("inventory", "CREATE"),
  validate(purchaseSchema),
  h(async (req, res) => {
    const b = req.body as PurchaseInput;
    const rights = expenseRights(req);
    if (b.post) needExpenseRight(rights.canRecord);
    const r = await createPurchase(req.user!.id, b, rights.canApprove);
    await writeAudit(req, {
      action: "STOCK_PURCHASED",
      entity: "stock_purchases",
      entityId: r.id,
      newValues: {
        purchaseNo: r.purchaseNo,
        total: r.total,
        lines: b.lines.length,
        expenseNo: r.expenseNo,
      },
    });
    ok(res, r, 201);
  }),
);
inventoryRouter.post(
  "/purchases/:id/post",
  authorize("inventory", "EDIT"),
  validate(idParam, "params"),
  validate(postSchema),
  h(async (req, res) => {
    const rights = expenseRights(req);
    needExpenseRight(rights.canRecord);
    const r = await postPurchase(
      req.params.id,
      req.body as PostInput,
      req.user!.id,
      rights.canApprove,
    );
    await writeAudit(req, {
      action: "STOCK_PURCHASE_POSTED",
      entity: "stock_purchases",
      entityId: r.id,
      newValues: { expenseNo: r.expenseNo },
    });
    ok(res, r);
  }),
);
inventoryRouter.post(
  "/purchases/:id/cancel",
  authorize("inventory", "APPROVE"),
  validate(idParam, "params"),
  validate(reasonSchema),
  h(async (req, res) => {
    const r = await cancelPurchase(
      req.params.id,
      req.body.reason,
      req.user!.id,
    );
    await writeAudit(req, {
      action: "STOCK_PURCHASE_CANCELLED",
      entity: "stock_purchases",
      entityId: r.id,
      newValues: { purchaseNo: r.purchaseNo, reason: req.body.reason },
    });
    ok(res, r);
  }),
);

// =========================== Issuance ===========================
inventoryRouter.get(
  "/employee-search",
  authorize("inventory", "VIEW"),
  validate(employeeSearchSchema, "query"),
  h(async (req, res) =>
    ok(res, await searchBorrowers("EMPLOYEE", (req.query as { q: string }).q)),
  ),
);
inventoryRouter.get(
  "/issues",
  authorize("inventory", "VIEW"),
  validate(issueListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listIssues(req.query as unknown as IssueListQuery)),
  ),
);
inventoryRouter.post(
  "/issues",
  authorize("inventory", "CREATE"),
  validate(issueSchema),
  h(async (req, res) => {
    const r = await createIssue(req.user!.id, req.body as IssueInput);
    await writeAudit(req, {
      action: "STOCK_ISSUED",
      entity: "stock_issues",
      entityId: r.id,
      newValues: {
        issueNo: r.issueNo,
        to: req.body.recipientName,
        lines: req.body.lines.length,
      },
    });
    ok(res, r, 201);
  }),
);
inventoryRouter.post(
  "/issues/:id/return",
  authorize("inventory", "EDIT"),
  validate(idParam, "params"),
  validate(returnSchema),
  h(async (req, res) => {
    const r = await returnIssued(
      req.user!.id,
      req.params.id,
      req.body as ReturnInput,
    );
    await writeAudit(req, {
      action: "STOCK_RETURNED",
      entity: "stock_issues",
      entityId: r.id,
      newValues: { returned: r.returned },
    });
    ok(res, r);
  }),
);

// =========================== Adjustments ===========================
inventoryRouter.post(
  "/adjustments",
  authorize("inventory", "EDIT"),
  validate(adjustSchema),
  h(async (req, res) => {
    const r = await adjustStock(req.user!.id, req.body as AdjustInput);
    await writeAudit(req, {
      action: "STOCK_ADJUSTED",
      entity: "inventory_items",
      entityId: r.id,
      newValues: {
        change: r.delta,
        newStock: r.newStock,
        reason: req.body.reason,
        note: req.body.note,
      },
    });
    ok(res, r, 201);
  }),
);

// =========================== Reports ===========================
inventoryRouter.get(
  "/reports/:type",
  authorize("inventory", "VIEW"),
  validate(reportParamSchema, "params"),
  validate(reportQuerySchema, "query"),
  h(async (req, res) =>
    ok(
      res,
      await buildInventoryReport(
        req.params.type as InvReportType,
        req.query as unknown as ReportQuery,
      ),
    ),
  ),
);
inventoryRouter.get(
  "/reports/:type/export",
  authorize("inventory", "EXPORT"),
  validate(reportParamSchema, "params"),
  validate(reportQuerySchema, "query"),
  h(async (req, res) => {
    const type = req.params.type as InvReportType;
    const r = await buildInventoryReport(
      type,
      req.query as unknown as ReportQuery,
    );
    await writeAudit(req, {
      action: "REPORT_EXPORTED",
      entity: `inventory_${type}`,
      newValues: { rows: r.rows.length },
    });
    await sendXlsx(
      res,
      `inventory-${type}-${new Date().toISOString().slice(0, 10)}`,
      r.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31),
      r.columns.map((c) => ({
        header: c.header,
        key: c.key,
        width: c.width ?? 12,
        money: c.kind === "money",
      })),
      r.rows,
    );
  }),
);
