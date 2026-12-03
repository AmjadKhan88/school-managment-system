import { describe, expect, it } from "vitest";
import {
  backupFileName,
  isDue,
  isSafeBackupName,
  localDay,
  orderModels,
  orderSelfRef,
  retentionVictims,
} from "../modules/backup/backup.calc";
import { buildModels, EXCLUDED } from "../modules/backup/backup.model";
import { restoreSchema, settingsSchema } from "../modules/backup/backup.schema";
import { Prisma } from "@prisma/client";

const at = (s: string) => new Date(s);

describe("names and schedule", () => {
  it("names a file from its time and kind", () => {
    expect(backupFileName("PRE_RESTORE", new Date(2026, 10, 28, 9, 5, 7))).toBe(
      "school-backup-20261128-090507-pre-restore.sbk",
    );
    expect(localDay(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
  it("accepts only plain backup file names", () => {
    expect(isSafeBackupName("school-backup-20261128-090507-manual.sbk")).toBe(
      true,
    );
    expect(isSafeBackupName("../../etc/passwd")).toBe(false);
    expect(isSafeBackupName("a/b.sbk")).toBe(false);
    expect(isSafeBackupName("backup.zip")).toBe(false);
    expect(isSafeBackupName("..hidden.sbk")).toBe(false);
  });
  it("runs the daily backup once, from the chosen hour, and gives up after three failures", () => {
    const base = {
      now: new Date(2026, 10, 28, 3, 0),
      hour: 2,
      lastDay: "2026-11-27",
      failuresToday: 0,
    };
    expect(isDue(base)).toBe(true);
    expect(isDue({ ...base, now: new Date(2026, 10, 28, 1, 59) })).toBe(false);
    expect(isDue({ ...base, lastDay: "2026-11-28" })).toBe(false);
    expect(isDue({ ...base, failuresToday: 3 })).toBe(false);
  });
  it("keeps the newest backups and names the rest for removal", () => {
    const items = [
      { id: "a", createdAt: at("2026-11-01") },
      { id: "b", createdAt: at("2026-11-03") },
      { id: "c", createdAt: at("2026-11-02") },
    ];
    expect(retentionVictims(items, 2).map((i) => i.id)).toEqual(["a"]);
    expect(retentionVictims(items, 5)).toEqual([]);
  });
});

describe("insert order", () => {
  it("puts a table after the tables it needs", () => {
    expect(
      orderModels([
        { name: "Fee", deps: ["Student", "Fee"] },
        { name: "Student", deps: ["School"] },
        { name: "School", deps: [] },
      ]),
    ).toEqual(["School", "Student", "Fee"]);
  });
  it("refuses a loop between tables", () =>
    expect(() =>
      orderModels([
        { name: "A", deps: ["B"] },
        { name: "B", deps: ["A"] },
      ]),
    ).toThrow(/loop/));
  it("puts a row after the row it points at", () => {
    const rows = [
      { id: "c", p: "b" },
      { id: "b", p: "a" },
      { id: "a", p: null as string | null },
    ];
    expect(
      orderSelfRef(
        rows,
        (r) => r.id,
        (r) => (r.p ? [r.p] : []),
      ).map((r) => r.id),
    ).toEqual(["a", "b", "c"]);
    expect(() =>
      orderSelfRef(
        [
          { id: "x", p: "y" },
          { id: "y", p: "x" },
        ],
        (r) => r.id,
        (r) => [r.p],
      ),
    ).toThrow(/loop/);
  });
});

describe("the real schema", () => {
  const models = buildModels();
  const index = new Map(models.map((m, i) => [m.name, i]));
  it("can be ordered with no loops, and leaves out the backup list and sessions", () => {
    expect(models.length).toBeGreaterThan(60);
    EXCLUDED.forEach((n) => expect(index.has(n)).toBe(false));
  });
  it("puts every table after the tables its foreign keys point to", () => {
    for (const m of Prisma.dmmf.datamodel.models.filter((x) =>
      index.has(x.name),
    )) {
      for (const f of m.fields.filter(
        (x) =>
          x.kind === "object" &&
          (x.relationFromFields?.length ?? 0) > 0 &&
          x.type !== m.name,
      )) {
        expect(
          index.get(f.type)!,
          `${m.name} must come after ${f.type}`,
        ).toBeLessThan(index.get(m.name)!);
      }
    }
  });
  it("knows every table has a primary key", () =>
    models.forEach((m) =>
      expect(m.idFields.length, m.name).toBeGreaterThan(0),
    ));
});

describe("payloads", () => {
  it("validates the schedule", () => {
    expect(
      settingsSchema.safeParse({ enabled: true, hour: 2, keep: 14 }).success,
    ).toBe(true);
    expect(
      settingsSchema.safeParse({ enabled: true, hour: 24, keep: 14 }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ enabled: true, hour: 2, keep: 0 }).success,
    ).toBe(false);
  });
  it("needs the word RESTORE and a password", () => {
    expect(
      restoreSchema.safeParse({ password: "x", confirm: "RESTORE" }).success,
    ).toBe(true);
    expect(
      restoreSchema.safeParse({ password: "x", confirm: "restore" }).success,
    ).toBe(false);
    expect(
      restoreSchema.safeParse({ password: "", confirm: "RESTORE" }).success,
    ).toBe(false);
  });
});
