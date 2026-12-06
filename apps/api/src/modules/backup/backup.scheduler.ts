import { prisma } from "../../config/prisma";
import { isDue, localDay } from "./backup.calc";
import type { BackupSettings } from "./backup.schema";
import { getBackupSettings, startBackup } from "./backup.service";

// The schedule is kept in memory, so an idle server never touches the database just to check the clock.
// That lets a Neon free database sleep between backups.
let cfg: BackupSettings = { enabled: false, hour: 2, keep: 14 };
let loaded = false;
let lastDay = "";
let failures = { day: "", n: 0 };
const bootedAt = new Date();

export const setSchedule = (c: BackupSettings) => {
  cfg = c;
};
export const scheduleKeep = () => cfg.keep;

/** Reads the saved schedule and the date of the last scheduled backup. Retried on every tick until the database answers. */
async function load() {
  // A backup still "running" from before this start was cut short by the restart.
  await prisma.backupRun.updateMany({
    where: { status: "RUNNING", createdAt: { lt: bootedAt } },
    data: {
      status: "FAILED",
      error: "Interrupted by a server restart",
      finishedAt: new Date(),
    },
  });
  const school = await prisma.school.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (school) cfg = await getBackupSettings(school.id);
  const last = await prisma.backupRun.findFirst({
    where: { kind: "SCHEDULED", status: "DONE" },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (last) lastDay = localDay(last.createdAt);
  loaded = true;
}

async function tick() {
  if (!loaded) {
    try {
      await load();
    } catch {
      return;
    } // the database is asleep or unreachable: try again at the next tick
  }
  if (!cfg.enabled) return;
  const now = new Date();
  if (failures.day !== localDay(now)) failures = { day: localDay(now), n: 0 };
  if (!isDue({ now, hour: cfg.hour, lastDay, failuresToday: failures.n }))
    return;
  try {
    const { done } = await startBackup("SCHEDULED", {
      id: null,
      name: "Scheduled backup",
    });
    await done;
    lastDay = localDay(now);
  } catch (e) {
    if (e instanceof Error && /already running/i.test(e.message)) return; // busy: try again next time
    failures.n++;
  }
}

/** Checks the clock every 10 minutes, starting shortly after the server is up. */
export function startBackupScheduler() {
  setTimeout(() => void tick(), 20_000).unref();
  setInterval(() => void tick(), 10 * 60_000).unref();
}
