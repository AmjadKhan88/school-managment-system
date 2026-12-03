import { z } from "zod";
import { opt } from "../../utils/zodHelpers";

export const settingsSchema = z.object({
  enabled: z.boolean(),
  hour: z.coerce.number().int().min(0).max(23),
  keep: z.coerce.number().int().min(1).max(90),
});
export type BackupSettings = z.infer<typeof settingsSchema>;
export const createSchema = z.object({ note: opt(200) });
export const restoreSchema = z.object({
  password: z.string().min(1, "Enter your password"),
  confirm: z.literal("RESTORE", {
    errorMap: () => ({ message: "Type RESTORE to confirm" }),
  }),
});
