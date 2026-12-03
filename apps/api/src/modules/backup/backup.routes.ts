import { Router } from "express";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { prisma } from "../../config/prisma";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import {
  BackupSettings,
  createSchema,
  restoreSchema,
  settingsSchema,
} from "./backup.schema";
import {
  backupFile,
  deleteBackup,
  getBackupSettings,
  listBackups,
  restoreBackup,
  saveBackupSettings,
  scanFolder,
  startBackup,
  verifyBackup,
} from "./backup.service";

export const backupRouter = Router();
const who = (req: { user?: { id: string; fullName: string } }) => ({
  id: req.user!.id,
  name: req.user!.fullName,
});

backupRouter.get(
  "/",
  authorize("backup", "VIEW"),
  h(async (req, res) => ok(res, await listBackups(req.user!.schoolId))),
);

backupRouter.put(
  "/settings",
  authorize("backup", "EDIT"),
  validate(settingsSchema),
  h(async (req, res) => {
    const before = await getBackupSettings(req.user!.schoolId);
    const after = await saveBackupSettings(
      req.user!.schoolId,
      req.body as BackupSettings,
    );
    await writeAudit(req, {
      action: "BACKUP_SETTINGS_CHANGED",
      entity: "backups",
      oldValues: before,
      newValues: after,
    });
    ok(res, after);
  }),
);

// Returns at once. The file is written in the background and the list shows its progress.
backupRouter.post(
  "/",
  authorize("backup", "CREATE"),
  validate(createSchema),
  h(async (req, res) => {
    const r = await startBackup("MANUAL", who(req), req.body.note);
    await writeAudit(req, {
      action: "BACKUP_STARTED",
      entity: "backups",
      entityId: r.id,
    });
    ok(res, { id: r.id }, 202);
  }),
);

backupRouter.post(
  "/scan",
  authorize("backup", "CREATE"),
  h(async (req, res) => {
    const r = await scanFolder(who(req));
    await writeAudit(req, {
      action: "BACKUP_FOLDER_SCANNED",
      entity: "backups",
      newValues: r,
    });
    ok(res, r);
  }),
);

backupRouter.get(
  "/:id/download",
  authorize("backup", "EXPORT"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const f = await backupFile(req.params.id);
    await writeAudit(req, {
      action: "BACKUP_DOWNLOADED",
      entity: "backups",
      entityId: req.params.id,
      newValues: { file: f.name },
    });
    res.download(f.path, f.name);
  }),
);

backupRouter.post(
  "/:id/verify",
  authorize("backup", "VIEW"),
  validate(idParam, "params"),
  h(async (req, res) => ok(res, await verifyBackup(req.params.id))),
);

backupRouter.post(
  "/:id/restore",
  authorize("backup", "APPROVE"),
  validate(idParam, "params"),
  validate(restoreSchema),
  h(async (req, res) => {
    const actor = who(req);
    const r = await restoreBackup(actor, req.params.id, req.body.password);
    // The restore replaced the audit log and the users too, so this person may not exist any more. Recording it is best effort;
    // the backup list keeps who restored and when.
    try {
      await writeAudit(req, {
        action: "BACKUP_RESTORED",
        entity: "backups",
        entityId: req.params.id,
        newValues: { from: r.restoredFrom, safetyBackup: r.safetyBackup },
      });
    } catch {
      /* see above */
    }
    void prisma;
    ok(res, r);
  }),
);

backupRouter.delete(
  "/:id",
  authorize("backup", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await deleteBackup(req.params.id);
    await writeAudit(req, {
      action: "BACKUP_DELETED",
      entity: "backups",
      entityId: r.id,
      newValues: { file: r.fileName },
    });
    ok(res, r);
  }),
);
