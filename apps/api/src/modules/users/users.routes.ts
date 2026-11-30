import { Router } from "express";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import { roleSchema, RoleInput } from "../roles/roles.schema";
import {
  catalog,
  createRole,
  deleteRole,
  getRole,
  listRoles,
  updateRole,
} from "../roles/roles.service";
import {
  activeSchema,
  createUserSchema,
  CreateUserInput,
  loginListSchema,
  LoginListQuery,
  updateUserSchema,
  UpdateUserInput,
  userListSchema,
  UserListQuery,
} from "./users.schema";
import {
  Actor,
  assignableRoles,
  createUser,
  listUsers,
  loginHistory,
  resetPassword,
  setActive,
  updateUser,
} from "./users.service";

const actorOf = (req: {
  user?: { id: string; schoolId: string; permissions: Set<string> };
}): Actor => ({
  id: req.user!.id,
  schoolId: req.user!.schoolId,
  permissions: req.user!.permissions,
});

// =========================== Users (/users) ===========================
export const usersRouter = Router();

usersRouter.get(
  "/",
  authorize("users", "VIEW"),
  validate(userListSchema, "query"),
  h(async (req, res) =>
    ok(
      res,
      await listUsers(
        req.user!.schoolId,
        req.query as unknown as UserListQuery,
      ),
    ),
  ),
);
usersRouter.get(
  "/assignable-roles",
  authorize("users", "VIEW"),
  h(async (req, res) => ok(res, await assignableRoles(req.user!.schoolId))),
);
usersRouter.get(
  "/login-history",
  authorize("users", "VIEW"),
  validate(loginListSchema, "query"),
  h(async (req, res) =>
    ok(
      res,
      await loginHistory(
        req.user!.schoolId,
        req.query as unknown as LoginListQuery,
      ),
    ),
  ),
);

// The temporary password is returned once and is never stored in plain text.
usersRouter.post(
  "/",
  authorize("users", "CREATE"),
  validate(createUserSchema),
  h(async (req, res) => {
    const r = await createUser(actorOf(req), req.body as CreateUserInput);
    await writeAudit(req, {
      action: "USER_CREATED",
      entity: "users",
      entityId: r.id,
      newValues: { email: r.email, roles: r.roles },
    });
    ok(res, r, 201);
  }),
);
usersRouter.put(
  "/:id",
  authorize("users", "EDIT"),
  validate(idParam, "params"),
  validate(updateUserSchema),
  h(async (req, res) => {
    const r = await updateUser(
      actorOf(req),
      req.params.id,
      req.body as UpdateUserInput,
    );
    await writeAudit(req, {
      action: "USER_UPDATED",
      entity: "users",
      entityId: r.id,
      newValues: {
        fullName: req.body.fullName,
        rolesAdded: r.added,
        rolesRemoved: r.removed,
      },
    });
    ok(res, r);
  }),
);
usersRouter.post(
  "/:id/reset-password",
  authorize("users", "EDIT"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await resetPassword(actorOf(req), req.params.id);
    await writeAudit(req, {
      action: "USER_PASSWORD_RESET",
      entity: "users",
      entityId: req.params.id,
      newValues: { email: r.email },
    });
    ok(res, r);
  }),
);
usersRouter.post(
  "/:id/active",
  authorize("users", "EDIT"),
  validate(idParam, "params"),
  validate(activeSchema),
  h(async (req, res) => {
    const r = await setActive(actorOf(req), req.params.id, req.body.isActive);
    await writeAudit(req, {
      action: r.isActive ? "USER_ENABLED" : "USER_DISABLED",
      entity: "users",
      entityId: r.id,
      newValues: { email: r.email },
    });
    ok(res, r);
  }),
);

// =========================== Roles (/roles) ===========================
export const rolesRouter = Router();

rolesRouter.get(
  "/",
  authorize("roles", "VIEW"),
  h(async (req, res) => ok(res, await listRoles(req.user!.schoolId))),
);
rolesRouter.get(
  "/catalog",
  authorize("roles", "VIEW"),
  h(async (_req, res) => ok(res, catalog())),
);
rolesRouter.get(
  "/:id",
  authorize("roles", "VIEW"),
  validate(idParam, "params"),
  h(async (req, res) =>
    ok(res, await getRole(req.user!.schoolId, req.params.id)),
  ),
);
rolesRouter.post(
  "/",
  authorize("roles", "CREATE"),
  validate(roleSchema),
  h(async (req, res) => {
    const r = await createRole(actorOf(req), req.body as RoleInput);
    await writeAudit(req, {
      action: "ROLE_CREATED",
      entity: "roles",
      entityId: r.id,
      newValues: { name: req.body.name, permissions: r.permissions },
    });
    ok(res, r, 201);
  }),
);
rolesRouter.put(
  "/:id",
  authorize("roles", "EDIT"),
  validate(idParam, "params"),
  validate(roleSchema),
  h(async (req, res) => {
    const r = await updateRole(
      actorOf(req),
      req.params.id,
      req.body as RoleInput,
    );
    await writeAudit(req, {
      action: "ROLE_UPDATED",
      entity: "roles",
      entityId: r.id,
      newValues: { name: req.body.name, added: r.added, removed: r.removed },
    });
    ok(res, r);
  }),
);
rolesRouter.delete(
  "/:id",
  authorize("roles", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await deleteRole(req.user!.schoolId, req.params.id);
    await writeAudit(req, {
      action: "ROLE_DELETED",
      entity: "roles",
      entityId: r.id,
      newValues: { name: r.name },
    });
    ok(res, r);
  }),
);
