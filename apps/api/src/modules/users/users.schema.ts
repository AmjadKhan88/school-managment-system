import { z } from "zod";
import { opt, optEnum, optId } from "../../utils/zodHelpers";

const page = (size: number) => ({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(size),
});
const phone = z
  .string()
  .trim()
  .max(30)
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

export const userListSchema = z.object({
  q: opt(100),
  kind: optEnum(["STAFF", "STUDENT", "PARENT", "OTHER"] as const),
  roleId: optId,
  status: optEnum(["ACTIVE", "INACTIVE"] as const),
  ...page(25),
});
export type UserListQuery = z.infer<typeof userListSchema>;

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  phone,
  roleIds: z
    .array(z.string().min(1))
    .min(1, "Choose at least one role")
    .max(10),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;
export const updateUserSchema = createUserSchema.omit({ email: true });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export const activeSchema = z.object({ isActive: z.boolean() });

export const loginListSchema = z.object({
  q: opt(100),
  success: optEnum(["yes", "no"] as const),
  ...page(30),
});
export type LoginListQuery = z.infer<typeof loginListSchema>;
