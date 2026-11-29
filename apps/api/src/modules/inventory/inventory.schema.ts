import { z } from "zod";
import {
  emptyToUndef,
  opt,
  optDate,
  optEnum,
  optId,
} from "../../utils/zodHelpers";
import { METHODS } from "../payroll/payroll.schema";

const id = z.string().min(1);
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10));
const notFuture = (d: Date) => d.getTime() <= todayUtc().getTime();
const qty = z.coerce.number().int().min(1).max(1_000_000);
const money = z.coerce.number().min(0).max(100_000_000);
/** An empty box means "no value", so saving can also clear a field. */
const nul = <T extends z.ZodTypeAny>(t: T) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), t.nullable());
const text = (max: number) => nul(z.string().trim().max(max));
const page = (size = 25) => ({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(size),
});
const uniqueItems = (lines: { itemId: string }[], ctx: z.RefinementCtx) => {
  if (new Set(lines.map((l) => l.itemId)).size !== lines.length)
    ctx.addIssue({
      code: "custom",
      path: ["lines"],
      message: "Each item can appear only once",
    });
};

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  sortOrder: z.preprocess(
    emptyToUndef,
    z.coerce.number().int().min(0).max(999).optional(),
  ),
  isActive: z.boolean().optional(),
});
export const supplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: text(100),
  phone: text(30),
  email: nul(
    z.string().trim().toLowerCase().email("Enter a valid email address"),
  ),
  address: text(200),
  isActive: z.boolean().optional(),
});

export const itemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  categoryId: id,
  unit: z.string().trim().min(1).max(20).default("pcs"),
  minStock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  location: text(60),
  description: text(300),
  isActive: z.boolean().optional(),
});
export type ItemInput = z.infer<typeof itemSchema>;
export const newItemSchema = itemSchema.extend({
  openingStock: z.preprocess(
    emptyToUndef,
    z.coerce.number().int().min(0).max(1_000_000).default(0),
  ),
  openingCost: z.preprocess(emptyToUndef, money.optional()),
});
export type NewItemInput = z.infer<typeof newItemSchema>;
export const itemListSchema = z.object({
  q: opt(100),
  categoryId: optId,
  status: optEnum(["ACTIVE", "INACTIVE"] as const),
  low: optEnum(["yes"] as const),
  ...page(20),
});
export type ItemListQuery = z.infer<typeof itemListSchema>;

export const postSchema = z.object({
  categoryId: id,
  method: z.enum(METHODS),
  paidOn: z.coerce.date().refine(notFuture, "The date cannot be in the future"),
  reference: opt(80),
});
export type PostInput = z.infer<typeof postSchema>;

export const purchaseSchema = z
  .object({
    supplierId: nul(id),
    purchaseDate: z.coerce
      .date()
      .refine(notFuture, "The date cannot be in the future"),
    invoiceNo: text(60),
    notes: text(300),
    lines: z
      .array(z.object({ itemId: id, quantity: qty, unitCost: money }))
      .min(1, "Add at least one item")
      .max(100),
    post: postSchema.optional(),
  })
  .superRefine((v, ctx) => uniqueItems(v.lines, ctx));
export type PurchaseInput = z.infer<typeof purchaseSchema>;
export const purchaseListSchema = z.object({
  q: opt(100),
  status: optEnum(["ACTIVE", "CANCELLED"] as const),
  supplierId: optId,
  from: optDate,
  to: optDate,
  ...page(),
});
export type PurchaseListQuery = z.infer<typeof purchaseListSchema>;
export const reasonSchema = z.object({
  reason: z.string().trim().min(3, "Give a reason").max(300),
});

export const issueSchema = z
  .object({
    recipientType: z.enum(["STAFF", "DEPARTMENT", "CLASS", "OTHER"]),
    recipientName: z.string().trim().min(2).max(100),
    employeeId: nul(id),
    issueDate: z.coerce
      .date()
      .refine(notFuture, "The date cannot be in the future"),
    purpose: text(200),
    lines: z
      .array(z.object({ itemId: id, quantity: qty }))
      .min(1, "Add at least one item")
      .max(100),
  })
  .superRefine((v, ctx) => uniqueItems(v.lines, ctx));
export type IssueInput = z.infer<typeof issueSchema>;
export const returnSchema = z.object({
  lines: z
    .array(z.object({ lineId: id, quantity: qty }))
    .min(1)
    .max(100),
});
export type ReturnInput = z.infer<typeof returnSchema>;
export const issueListSchema = z.object({
  q: opt(100),
  from: optDate,
  to: optDate,
  ...page(),
});
export type IssueListQuery = z.infer<typeof issueListSchema>;
export const employeeSearchSchema = z.object({ q: z.string().trim().min(2) });

export const ADJUST_REASONS = [
  "COUNT",
  "DAMAGED",
  "LOST",
  "EXPIRED",
  "OTHER",
] as const;
export const adjustSchema = z
  .object({
    itemId: id,
    countedQty: z.coerce.number().int().min(0).max(1_000_000),
    reason: z.enum(ADJUST_REASONS),
    note: opt(200),
  })
  .superRefine((v, ctx) => {
    if (v.reason === "OTHER" && !v.note)
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Explain the reason",
      });
  });
export type AdjustInput = z.infer<typeof adjustSchema>;

export const txListSchema = z.object({
  type: optEnum([
    "OPENING",
    "PURCHASE",
    "PURCHASE_CANCEL",
    "ISSUE",
    "RETURN",
    "ADJUSTMENT",
  ] as const),
  itemId: optId,
  from: optDate,
  to: optDate,
  ...page(),
});
export type TxListQuery = z.infer<typeof txListSchema>;

export const INV_REPORTS = [
  "stock",
  "movements",
  "purchases",
  "issues",
  "lowstock",
] as const;
export type InvReportType = (typeof INV_REPORTS)[number];
export const reportParamSchema = z.object({ type: z.enum(INV_REPORTS) });
export const reportQuerySchema = z.object({
  from: optDate,
  to: optDate,
  categoryId: optId,
  supplierId: optId,
  itemId: optId,
});
export type ReportQuery = z.infer<typeof reportQuerySchema>;
