import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { BackupKind, BackupRun } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import {
  backupFileName,
  isSafeBackupName,
  retentionVictims,
} from "./backup.calc";
import {
  encryptionKey,
  restoreFile,
  schemaVersion,
  verifyFile,
  writeBackupFile,
} from "./backup.engine";
import type { BackupSettings } from "./backup.schema";
import { scheduleKeep, setSchedule } from "./backup.scheduler";

export interface Actor {
  id: string | null;
  name: string;
}
export const BACKUP_DIR = path.resolve(process.cwd(), "backups");
const pathOf = (name: string) => path.join(BACKUP_DIR, name);
const ensureDir = () => fs.mkdirSync(BACKUP_DIR, { recursive: true });
const msg = (e: unknown) =>
  (e instanceof Error ? e.message : "Unknown error").slice(0, 300);
const KEYS = {
  enabled: "backup.enabled",
  hour: "backup.hour",
  keep: "backup.keep",
} as const;

// One backup or restore at a time.
let busy: string | null = null;
function acquire(what: string) {
  if (busy)
    throw ApiError.conflict(
      `A ${busy} is already running. Wait for it to finish.`,
    );
  busy = what;
}
const release = () => {
  busy = null;
};

// ---------------- Settings ----------------
export async function getBackupSettings(
  schoolId: string,
): Promise<BackupSettings> {
  const rows = await prisma.schoolSetting.findMany({
    where: { schoolId, key: { in: Object.values(KEYS) } },
  });
  const v = (k: string) => rows.find((r) => r.key === k)?.value;
  const hour = Number(v(KEYS.hour));
  const keep = Number(v(KEYS.keep));
  return {
    enabled: v(KEYS.enabled) === "true",
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 2,
    keep: Number.isInteger(keep) && keep >= 1 ? keep : 14,
  };
}
export async function saveBackupSettings(schoolId: string, s: BackupSettings) {
  await prisma.$transaction(
    (Object.keys(KEYS) as (keyof typeof KEYS)[]).map((k) =>
      prisma.schoolSetting.upsert({
        where: { schoolId_key: { schoolId, key: KEYS[k] } },
        create: { schoolId, key: KEYS[k], value: String(s[k]) },
        update: { value: String(s[k]) },
      }),
    ),
  );
  setSchedule(s);
  return s;
}

// ---------------- Listing ----------------
export async function listBackups(schoolId: string) {
  const [items, settings] = await Promise.all([
    prisma.backupRun.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
    getBackupSettings(schoolId),
  ]);
  return {
    items: items.map((b) => ({
      id: b.id,
      fileName: b.fileName,
      kind: b.kind,
      status: b.status,
      encrypted: b.encrypted,
      sizeBytes: b.sizeBytes,
      tables: b.tables,
      rows: b.rows,
      note: b.note,
      error: b.error,
      createdByName: b.createdByName,
      createdAt: b.createdAt,
      finishedAt: b.finishedAt,
      restoredAt: b.restoredAt,
      restoredByName: b.restoredByName,
    })),
    settings,
    serverTime: new Date().toISOString(),
    serverHour: new Date().getHours(),
    encryption: !!encryptionKey(),
    totalBytes: items.reduce((t, b) => t + (b.sizeBytes ?? 0), 0),
  };
}

// ---------------- Creating ----------------
async function createRecord(
  kind: BackupKind,
  actor: Actor,
  note?: string | null,
) {
  return prisma.backupRun.create({
    data: {
      fileName: backupFileName(kind, new Date()),
      kind,
      note: note ?? null,
      createdById: actor.id,
      createdByName: actor.name,
    },
  });
}

async function removeBackup(b: { id: string; fileName: string }) {
  if (isSafeBackupName(b.fileName))
    await fs.promises.rm(pathOf(b.fileName), { force: true });
  await prisma.backupRun.delete({ where: { id: b.id } });
}

/** Old scheduled backups beyond the retention count, and old safety backups beyond five, are removed. Manual backups never are. */
async function applyRetention(kind: BackupKind) {
  const keep =
    kind === "SCHEDULED" ? scheduleKeep() : kind === "PRE_RESTORE" ? 5 : null;
  if (keep === null) return;
  const rows = await prisma.backupRun.findMany({
    where: { kind, status: "DONE" },
    select: { id: true, fileName: true, createdAt: true },
  });
  for (const v of retentionVictims(rows, keep)) await removeBackup(v);
}

async function runJob(rec: BackupRun) {
  ensureDir();
  try {
    const s = await writeBackupFile(pathOf(rec.fileName));
    const size = (await fs.promises.stat(pathOf(rec.fileName))).size;
    await prisma.backupRun.update({
      where: { id: rec.id },
      data: {
        status: "DONE",
        sizeBytes: size,
        tables: s.tables,
        rows: s.rows,
        schemaVersion: s.schemaVersion,
        sha256: s.sha256,
        encrypted: s.encrypted,
        finishedAt: new Date(),
      },
    });
    await applyRetention(rec.kind);
  } catch (e) {
    await prisma.backupRun
      .update({
        where: { id: rec.id },
        data: { status: "FAILED", error: msg(e), finishedAt: new Date() },
      })
      .catch(() => undefined);
    throw e;
  }
}

/** Starts a backup and returns at once. `done` settles when the file is written. */
export async function startBackup(
  kind: BackupKind,
  actor: Actor,
  note?: string | null,
) {
  acquire("backup");
  let rec: BackupRun;
  try {
    rec = await createRecord(kind, actor, note);
  } catch (e) {
    release();
    throw e;
  }
  const done = runJob(rec).finally(release);
  done.catch(() => undefined); // a failure is recorded on the backup itself
  return { id: rec.id, done };
}

// ---------------- Files ----------------
async function doneBackup(id: string) {
  const b = await prisma.backupRun.findUnique({ where: { id } });
  if (!b) throw ApiError.notFound("Backup not found");
  if (b.status !== "DONE")
    throw ApiError.conflict("This backup is not finished or failed");
  if (!isSafeBackupName(b.fileName) || !fs.existsSync(pathOf(b.fileName)))
    throw ApiError.notFound("The backup file is missing from the server");
  return b;
}
export async function backupFile(id: string) {
  const b = await doneBackup(id);
  return { path: pathOf(b.fileName), name: b.fileName };
}
export async function verifyBackup(id: string) {
  const b = await doneBackup(id);
  const r = await verifyFile(pathOf(b.fileName));
  if (!r.ok) return { ok: false as const, error: r.error };
  return {
    ok: true as const,
    rows: r.end.rows,
    tables: Object.keys(r.end.counts).length,
    createdAt: r.header.createdAt,
  };
}
export async function deleteBackup(id: string) {
  const b = await prisma.backupRun.findUnique({ where: { id } });
  if (!b) throw ApiError.notFound("Backup not found");
  if (b.status === "RUNNING")
    throw ApiError.conflict("This backup is still running");
  await removeBackup(b);
  return { id, fileName: b.fileName };
}

/** Registers .sbk files copied into the backup folder, for example onto a new server after a disaster. */
export async function scanFolder(actor: Actor) {
  ensureDir();
  const known = new Set(
    (await prisma.backupRun.findMany({ select: { fileName: true } })).map(
      (b) => b.fileName,
    ),
  );
  const found = (await fs.promises.readdir(BACKUP_DIR)).filter(
    (n) => isSafeBackupName(n) && !known.has(n),
  );
  const added: string[] = [];
  const skipped: { file: string; reason: string }[] = [];
  for (const name of found) {
    const r = await verifyFile(pathOf(name));
    if (!r.ok) {
      skipped.push({ file: name, reason: r.error });
      continue;
    }
    const stat = await fs.promises.stat(pathOf(name));
    await prisma.backupRun.create({
      data: {
        fileName: name,
        kind: "IMPORTED",
        status: "DONE",
        encrypted:
          (await fs.promises.readFile(pathOf(name)))
            .subarray(0, 5)
            .toString() === "SBKE1",
        sizeBytes: stat.size,
        tables: Object.keys(r.end.counts).length,
        rows: r.end.rows,
        schemaVersion: r.header.schemaVersion,
        sha256: r.end.sha256,
        createdById: actor.id,
        createdByName: actor.name,
        createdAt: new Date(r.header.createdAt),
        finishedAt: new Date(),
      },
    });
    added.push(name);
  }
  return { added, skipped };
}

// ---------------- Restoring ----------------
export async function restoreBackup(
  actor: Actor & { id: string },
  id: string,
  password: string,
) {
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { passwordHash: true },
  });
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    throw ApiError.forbidden("The password is not correct");
  const source = await doneBackup(id);

  acquire("restore");
  try {
    const check = await verifyFile(pathOf(source.fileName));
    if (!check.ok)
      throw ApiError.conflict(`This backup cannot be used: ${check.error}`);
    const now = await schemaVersion();
    if (check.header.schemaVersion !== now)
      throw ApiError.conflict(
        `This backup was made by a different version of the database (${check.header.schemaVersion}). It cannot be restored into this one (${now}).`,
      );

    // A safety copy of everything as it is now. If this fails, nothing is restored.
    const safety = await createRecord(
      "PRE_RESTORE",
      actor,
      `Automatic copy taken before restoring ${source.fileName}`,
    );
    try {
      await runJob(safety);
    } catch (e) {
      throw ApiError.conflict(
        `The safety backup could not be made, so nothing was restored (${msg(e)})`,
      );
    }

    let counts: Record<string, number>;
    try {
      counts = await restoreFile(pathOf(source.fileName));
    } catch (e) {
      throw ApiError.conflict(
        `The restore failed and nothing was changed (${msg(e)})`,
      );
    }

    await prisma.backupRun.update({
      where: { id: source.id },
      data: { restoredAt: new Date(), restoredByName: actor.name },
    });
    return {
      restoredFrom: source.fileName,
      createdAt: check.header.createdAt,
      rows: Object.values(counts).reduce((t, n) => t + n, 0),
      safetyBackup: safety.fileName,
    };
  } finally {
    release();
  }
}
