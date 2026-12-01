import { z } from "zod";
import { opt, optDate, optId } from "../../utils/zodHelpers";
import { DATE_FORMATS } from "./settings.registry";

/** An empty box means "no value", so saving can also clear a field. */
const nul = <T extends z.ZodTypeAny>(t: T) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), t.nullable());
const text = (max: number) => nul(z.string().trim().max(max));

// Each settings page sends only its own fields.
export const settingsPatchSchema = z.object({
  currencySymbol: z.string().trim().min(1, "Enter a symbol").max(6).optional(),
  dateFormat: z.enum(DATE_FORMATS).optional(),
  attendanceLowPercent: z.coerce.number().int().min(1).max(100).optional(),
  attendanceLowDays: z.coerce.number().int().min(1).max(200).optional(),
  printNote: z.string().trim().max(300).optional(),
});
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export const schoolProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter the school name").max(120),
  address: text(200),
  phone: text(30),
  email: nul(
    z.string().trim().toLowerCase().email("Enter a valid email address"),
  ),
  website: text(200),
  registrationNo: text(60),
  principalName: text(100),
  tagline: text(60),
});
export type SchoolProfileInput = z.infer<typeof schoolProfileSchema>;
export const logoSchema = z.object({
  dataUrl: z.string().max(400_000, "The logo is too large"),
});

export const branchSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,10}$/, "Use 2 to 10 letters, numbers or dashes"),
  address: text(200),
  phone: text(30),
  isMain: z.boolean().default(false),
  isActive: z.boolean().optional(),
});
export type BranchInput = z.infer<typeof branchSchema>;

export const testSendSchema = z.object({
  channel: z.enum(["WHATSAPP", "SMS", "EMAIL"]),
  to: z.string().trim().min(5).max(120),
});
export type TestSend = z.infer<typeof testSendSchema>;

export const auditListSchema = z.object({
  q: opt(100),
  userId: optId,
  from: optDate,
  to: optDate,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});
export type AuditListQuery = z.infer<typeof auditListSchema>;
