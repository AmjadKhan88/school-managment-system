import { z } from "zod";

const grant = z
  .string()
  .regex(
    /^[a-z_]+:(VIEW|CREATE|EDIT|DELETE|APPROVE|EXPORT|PRINT)$/,
    "Not a valid permission",
  );
const description = z
  .string()
  .trim()
  .max(200)
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

export const roleSchema = z.object({
  name: z.string().trim().min(2, "Give the role a name").max(60),
  description,
  grants: z.array(grant).max(400),
});
export type RoleInput = z.infer<typeof roleSchema>;
