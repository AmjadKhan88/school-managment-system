const DAY = 86_400_000;
void DAY;

export const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const stamp = (d: Date) =>
  `${localDay(d).replace(/-/g, "")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}${String(d.getSeconds()).padStart(2, "0")}`;

export const backupFileName = (kind: string, d: Date) =>
  `school-backup-${stamp(d)}-${kind.toLowerCase().replace(/_/g, "-")}.sbk`;
/** A plain file name in the backup folder, never a path. */
export const isSafeBackupName = (n: string) =>
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.sbk$/.test(n) && !n.includes("..");

/** Is the daily backup due now? Once a day, from the chosen hour on, and not retried more than 3 times after failures. */
export function isDue(o: {
  now: Date;
  hour: number;
  lastDay: string;
  failuresToday: number;
}) {
  return (
    o.now.getHours() >= o.hour &&
    localDay(o.now) !== o.lastDay &&
    o.failuresToday < 3
  );
}

/** The backups to delete so only the newest `keep` remain. */
export function retentionVictims<T extends { createdAt: Date }>(
  items: T[],
  keep: number,
): T[] {
  return [...items]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(Math.max(0, keep));
}

/** Puts every table after the tables it depends on, so rows can be inserted without breaking a foreign key. */
export function orderModels(
  models: { name: string; deps: string[] }[],
): string[] {
  const names = new Set(models.map((m) => m.name));
  const remaining = new Map(
    models.map((m) => [
      m.name,
      new Set(m.deps.filter((d) => d !== m.name && names.has(d))),
    ]),
  );
  const out: string[] = [];
  while (remaining.size) {
    const ready = [...remaining]
      .filter(([, d]) => d.size === 0)
      .map(([n]) => n);
    if (ready.length === 0)
      throw new Error(
        `Tables depend on each other in a loop: ${[...remaining.keys()].slice(0, 5).join(", ")}`,
      );
    for (const n of ready) {
      out.push(n);
      remaining.delete(n);
    }
    remaining.forEach((d) => ready.forEach((n) => d.delete(n)));
  }
  return out;
}

/** Within one table, puts a row after the rows it points at (for tables that refer to themselves). */
export function orderSelfRef<T>(
  rows: T[],
  idOf: (r: T) => string,
  parentsOf: (r: T) => string[],
): T[] {
  const ids = new Set(rows.map(idOf));
  const placed = new Set<string>();
  const out: T[] = [];
  let rest = rows;
  while (rest.length) {
    const next: T[] = [];
    const before = out.length;
    for (const r of rest) {
      if (
        parentsOf(r)
          .filter((p) => ids.has(p))
          .every((p) => placed.has(p))
      ) {
        out.push(r);
        placed.add(idOf(r));
      } else next.push(r);
    }
    if (out.length === before)
      throw new Error("Some records point at each other in a loop");
    rest = next;
  }
  return out;
}
