import { Router } from "express";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import { AppSettings, loadSettings, saveSettings } from "./settings.registry";
import {
  auditListSchema,
  AuditListQuery,
  branchSchema,
  BranchInput,
  logoSchema,
  schoolProfileSchema,
  SchoolProfileInput,
  settingsPatchSchema,
  SettingsPatch,
  testSendSchema,
  TestSend,
} from "./settings.schema";
import {
  auditActors,
  createBranch,
  getSchoolProfile,
  listAudit,
  listBranches,
  notificationStatus,
  removeLogo,
  sendTest,
  setLogo,
  updateBranch,
  updateSchoolProfile,
} from "./settings.service";

const sid = (req: { user?: { schoolId: string } }) => req.user!.schoolId;

// =========================== Settings (/settings) ===========================
export const settingsRouter = Router();

settingsRouter.get(
  "/",
  authorize("settings", "VIEW"),
  h(async (req, res) => ok(res, await loadSettings(sid(req)))),
);
settingsRouter.put(
  "/",
  authorize("settings", "EDIT"),
  validate(settingsPatchSchema),
  h(async (req, res) => {
    const patch = req.body as SettingsPatch;
    const before = await loadSettings(sid(req));
    const after = await saveSettings(sid(req), patch);
    await writeAudit(req, {
      action: "SETTINGS_CHANGED",
      entity: "school_settings",
      oldValues: Object.fromEntries(
        Object.keys(patch).map((k) => [k, before[k as keyof AppSettings]]),
      ),
      newValues: patch,
    });
    ok(res, after);
  }),
);

settingsRouter.get(
  "/school",
  authorize("settings", "VIEW"),
  h(async (req, res) => ok(res, await getSchoolProfile(sid(req)))),
);
settingsRouter.put(
  "/school",
  authorize("settings", "EDIT"),
  validate(schoolProfileSchema),
  h(async (req, res) => {
    const before = await getSchoolProfile(sid(req));
    const after = await updateSchoolProfile(
      sid(req),
      req.body as SchoolProfileInput,
    );
    await writeAudit(req, {
      action: "SCHOOL_PROFILE_UPDATED",
      entity: "schools",
      entityId: sid(req),
      oldValues: { ...before, logoUrl: undefined },
      newValues: { ...after, logoUrl: undefined },
    });
    ok(res, after);
  }),
);
settingsRouter.post(
  "/school/logo",
  authorize("settings", "EDIT"),
  validate(logoSchema),
  h(async (req, res) => {
    const r = await setLogo(sid(req), req.body.dataUrl);
    await writeAudit(req, {
      action: "SCHOOL_LOGO_CHANGED",
      entity: "schools",
      entityId: sid(req),
      newValues: { bytes: r.bytes },
    });
    ok(res, await getSchoolProfile(sid(req)));
  }),
);
settingsRouter.delete(
  "/school/logo",
  authorize("settings", "EDIT"),
  h(async (req, res) => {
    await removeLogo(sid(req));
    await writeAudit(req, {
      action: "SCHOOL_LOGO_REMOVED",
      entity: "schools",
      entityId: sid(req),
    });
    ok(res, await getSchoolProfile(sid(req)));
  }),
);

settingsRouter.get(
  "/branches",
  authorize("settings", "VIEW"),
  h(async (req, res) => ok(res, await listBranches(sid(req)))),
);
settingsRouter.post(
  "/branches",
  authorize("settings", "CREATE"),
  validate(branchSchema),
  h(async (req, res) => {
    const r = await createBranch(sid(req), req.body as BranchInput);
    await writeAudit(req, {
      action: "BRANCH_CREATED",
      entity: "branches",
      entityId: r.id,
      newValues: req.body,
    });
    ok(res, r, 201);
  }),
);
settingsRouter.put(
  "/branches/:id",
  authorize("settings", "EDIT"),
  validate(idParam, "params"),
  validate(branchSchema),
  h(async (req, res) => {
    const r = await updateBranch(
      sid(req),
      req.params.id,
      req.body as BranchInput,
    );
    await writeAudit(req, {
      action: "BRANCH_UPDATED",
      entity: "branches",
      entityId: r.id,
      newValues: req.body,
    });
    ok(res, r);
  }),
);

settingsRouter.get(
  "/notifications",
  authorize("settings", "VIEW"),
  h(async (_req, res) => ok(res, notificationStatus())),
);
settingsRouter.post(
  "/notifications/test",
  authorize("settings", "EDIT"),
  validate(testSendSchema),
  h(async (req, res) => {
    const b = req.body as TestSend;
    const r = await sendTest(sid(req), b.channel, b.to);
    await writeAudit(req, {
      action: "NOTIFICATION_TEST_SENT",
      entity: "notifications",
      newValues: { channel: b.channel, result: r.status },
    });
    ok(res, r);
  }),
);

// =========================== Audit logs (/audit) ===========================
export const auditRouter = Router();
auditRouter.get(
  "/actors",
  authorize("audit", "VIEW"),
  h(async (req, res) => ok(res, await auditActors(sid(req)))),
);
auditRouter.get(
  "/",
  authorize("audit", "VIEW"),
  validate(auditListSchema, "query"),
  h(async (req, res) =>
    ok(res, await listAudit(sid(req), req.query as unknown as AuditListQuery)),
  ),
);
