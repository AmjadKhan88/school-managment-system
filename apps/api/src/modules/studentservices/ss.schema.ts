import { z } from "zod";
import { opt, optEnum, optId } from "../../utils/zodHelpers";

const id = z.string().min(1);
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10));
const notFuture = (d: Date) => d.getTime() <= todayUtc().getTime();
/** An empty box means "no value", so saving can also clear a field. */
const nul = <T extends z.ZodTypeAny>(t: T) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), t.nullable());
const text = (max: number) => nul(z.string().trim().max(max));
const page = (size: number) => ({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(size),
});

// ---------------- ID cards and photos ----------------
export const idCardQuerySchema = z.object({
  sessionId: optId,
  classId: optId,
  sectionId: optId,
  ids: opt(8000),
});
export type IdCardQuery = z.infer<typeof idCardQuerySchema>;
export const photoSchema = z.object({
  dataUrl: z.string().max(120_000, "The photo is too large"),
});
export const studentSearchSchema = z.object({
  q: z.string().trim().min(2),
  status: optEnum(["ACTIVE", "PASSED_OUT"] as const),
  candidates: optEnum(["alumni"] as const),
});

// ---------------- Documents ----------------
export const DOC_TYPES = [
  "BIRTH_CERTIFICATE",
  "B_FORM",
  "PREVIOUS_RESULT",
  "TRANSFER_CERTIFICATE",
  "OTHER",
] as const;
export const docUploadSchema = z.object({
  studentId: id,
  type: z.enum(DOC_TYPES),
});
export const docListSchema = z.object({
  studentId: optId,
  type: optEnum(DOC_TYPES),
  q: opt(100),
  ...page(20),
});
export type DocListQuery = z.infer<typeof docListSchema>;

// ---------------- Certificates ----------------
export const certificateSchema = z
  .object({
    type: z.enum(["BONAFIDE", "CHARACTER", "SCHOOL_LEAVING"]),
    studentId: id,
    issuedOn: z.coerce
      .date()
      .refine(notFuture, "The date cannot be in the future"),
    purpose: text(120),
    conduct: z
      .enum(["EXCELLENT", "VERY_GOOD", "GOOD", "SATISFACTORY"])
      .default("GOOD"),
    leavingDate: nul(z.coerce.date()),
    leavingReason: text(160),
    remarks: text(200),
  })
  .superRefine((v, ctx) => {
    if (v.type === "SCHOOL_LEAVING" && !v.leavingDate)
      ctx.addIssue({
        code: "custom",
        path: ["leavingDate"],
        message: "Enter the date the student left",
      });
  });
export type CertificateInput = z.infer<typeof certificateSchema>;
export const certListSchema = z.object({
  type: optEnum(["BONAFIDE", "CHARACTER", "SCHOOL_LEAVING"] as const),
  status: optEnum(["ISSUED", "REVOKED"] as const),
  q: opt(100),
  ...page(20),
});
export type CertListQuery = z.infer<typeof certListSchema>;
export const reasonSchema = z.object({
  reason: z.string().trim().min(3, "Give a reason").max(300),
});

// ---------------- Alumni ----------------
const alumniFields = {
  graduationYear: z.coerce
    .number()
    .int()
    .min(1950)
    .max(new Date().getFullYear() + 1),
  lastClass: text(40),
  occupation: text(100),
  organization: text(120),
  city: text(60),
  phone: text(30),
  email: nul(
    z.string().trim().toLowerCase().email("Enter a valid email address"),
  ),
  achievements: text(500),
  notes: text(300),
  canContact: z.boolean().default(true),
};
export const alumniCreateSchema = z.object({ studentId: id, ...alumniFields });
export const alumniUpdateSchema = z.object(alumniFields);
export type AlumniCreate = z.infer<typeof alumniCreateSchema>;
export type AlumniUpdate = z.infer<typeof alumniUpdateSchema>;
export const alumniListSchema = z.object({
  q: opt(100),
  year: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().optional(),
  ),
  ...page(20),
});
export type AlumniListQuery = z.infer<typeof alumniListSchema>;
