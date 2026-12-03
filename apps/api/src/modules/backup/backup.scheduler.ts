import { prisma } from "../../config/prisma";
import { isDue, localDay } from "./backup.calc";
import type { BackupSettings } from "./backup.schema";
import { startBackup } from "./backup.service";

// The settings are kept in memory so an idle server never touches the database just to check the clock.
// On a Neon free plan that lets the database sleep between backups.
let cfg: BackupSettings = { enabled: false, hour: 2, keep: 14 };
let lastDay = "";
let failures = { day: "", n: 0 };

export const setSchedule = (c: BackupSettings) => {
  cfg = c;
};
export const scheduleKeep = () => cfg.keep;

async function tick() {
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

/** Reads the saved schedule, clears backups left "running" by a restart, and then checks the clock every 10 minutes. */
export async function startBackupScheduler() {
  try {
    await prisma.backupRun.updateMany({
      where: { status: "RUNNING" },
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
    if (school) {
      const { getBackupSettings } = await import("./backup.service.js");
      cfg = await getBackupSettings(school.id);
    }
    const last = await prisma.backupRun.findFirst({
      where: { kind: "SCHEDULED", status: "DONE" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (last) lastDay = localDay(last.createdAt);
  } catch (e) {
    console.error("Backup scheduler could not start", e);
  }
  setTimeout(() => void tick(), 30_000).unref();
  setInterval(() => void tick(), 10 * 60_000).unref();
}
