import { Prisma } from "@prisma/client";
import { orderModels } from "./backup.calc";

/** Never part of a backup: the list of backups itself, and sign-in sessions (everyone signs in again after a restore). */
export const EXCLUDED = ["BackupRun", "RefreshToken"];

export interface ModelInfo {
  name: string;
  table: string;
  delegate: string;
  idFields: string[];
  selfFks: string[]; // columns pointing at the same table
  jsonFields: { name: string; required: boolean }[];
}

/** Every table in the schema, in the order rows can be inserted. Built from the schema itself, so new modules are included automatically. */
export function buildModels(): ModelInfo[] {
  const models = Prisma.dmmf.datamodel.models.filter(
    (m) => !EXCLUDED.includes(m.name),
  );
  const deps = models.map((m) => ({
    name: m.name,
    deps: [
      ...new Set(
        m.fields
          .filter(
            (f) =>
              f.kind === "object" &&
              (f.relationFromFields?.length ?? 0) > 0 &&
              !EXCLUDED.includes(f.type),
          )
          .map((f) => f.type),
      ),
    ],
  }));
  const byName = new Map(models.map((m) => [m.name, m]));
  return orderModels(deps).map((name) => {
    const m = byName.get(name)!;
    const idFields = m.primaryKey?.fields.length
      ? [...m.primaryKey.fields]
      : m.fields.filter((f) => f.isId).map((f) => f.name);
    return {
      name,
      table: m.dbName ?? m.name,
      delegate: m.name.charAt(0).toLowerCase() + m.name.slice(1),
      idFields,
      selfFks: m.fields
        .filter(
          (f) =>
            f.kind === "object" &&
            f.type === m.name &&
            (f.relationFromFields?.length ?? 0) > 0,
        )
        .flatMap((f) => [...(f.relationFromFields ?? [])]),
      jsonFields: m.fields
        .filter((f) => f.kind === "scalar" && f.type === "Json")
        .map((f) => ({ name: f.name, required: f.isRequired })),
    };
  });
}
