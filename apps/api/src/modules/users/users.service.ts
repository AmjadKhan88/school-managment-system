import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { tempPassword } from "../staff/staff.calc";
import { ADMIN_SLUGS, kindOf, missingPerms, PORTAL_SLUGS } from "./rbac.calc";
import type {
  CreateUserInput,
  LoginListQuery,
  UpdateUserInput,
  UserListQuery,
} from "./users.schema";

export interface Actor {
  id: string;
  schoolId: string;
  permissions: Set<string>;
}
const OPTS = { timeout: 30_000, maxWait: 10_000 };
const isAdminSlug = (s: string) =>
  (ADMIN_SLUGS as readonly string[]).includes(s);
const isPortalSlug = (s: string) =>
  (PORTAL_SLUGS as readonly string[]).includes(s);
const permKey = (rp: { permission: { module: string; action: string } }) =>
  `${rp.permission.module}:${rp.permission.action}`;

const userInclude = {
  userRoles: {
    include: { role: { select: { id: true, name: true, slug: true } } },
  },
  studentProfile: { select: { id: true } },
  guardianProfile: { select: { id: true } },
  employee: { select: { id: true, employeeNo: true } },
} satisfies Prisma.UserInclude;
type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

const shape = (u: UserRow) => ({
  id: u.id,
  fullName: u.fullName,
  email: u.email,
  phone: u.phone,
  isActive: u.isActive,
  mustChangePassword: u.mustChangePassword,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
  kind: kindOf(u),
  employeeNo: u.employee?.employeeNo ?? null,
  roles: u.userRoles.map((ur) => ur.role),
});

export async function listUsers(schoolId: string, q: UserListQuery) {
  const kind: Prisma.UserWhereInput =
    q.kind === "STUDENT"
      ? { studentProfile: { isNot: null } }
      : q.kind === "PARENT"
        ? { guardianProfile: { isNot: null } }
        : q.kind === "STAFF"
          ? { employee: { isNot: null } }
          : q.kind === "OTHER"
            ? {
                studentProfile: { is: null },
                guardianProfile: { is: null },
                employee: { is: null },
              }
            : {};
  const where: Prisma.UserWhereInput = {
    schoolId,
    ...kind,
    ...(q.status && { isActive: q.status === "ACTIVE" }),
    ...(q.roleId && { userRoles: { some: { roleId: q.roleId } } }),
    ...(q.q && {
      OR: [
        { fullName: { contains: q.q, mode: "insensitive" } },
        { email: { contains: q.q, mode: "insensitive" } },
        { phone: { contains: q.q } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      include: userInclude,
      orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.user.count({ where }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(shape) };
}

/** Roles that can be given from this screen: not the portal roles, which come with student and parent logins. */
export async function assignableRoles(schoolId: string) {
  const roles = await prisma.role.findMany({
    where: { schoolId, slug: { notIn: [...PORTAL_SLUGS] } },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    include: { _count: { select: { rolePermissions: true } } },
  });
  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    isSystem: r.isSystem,
    permissions: r._count.rolePermissions,
  }));
}

async function loadRoles(schoolId: string, roleIds: string[]) {
  const ids = [...new Set(roleIds)];
  const roles = await prisma.role.findMany({
    where: { id: { in: ids }, schoolId },
    include: { rolePermissions: { include: { permission: true } } },
  });
  if (roles.length !== ids.length)
    throw ApiError.badRequest("One of the chosen roles does not exist");
  if (roles.some((r) => isPortalSlug(r.slug)))
    throw ApiError.badRequest(
      "Student and parent roles are given through the portal logins, not here",
    );
  return roles;
}

/** You may only give a role whose permissions you hold yourself. */
function assertCanGrant(
  actor: Actor,
  roles: Awaited<ReturnType<typeof loadRoles>>,
) {
  for (const r of roles) {
    if (
      missingPerms(actor.permissions, r.rolePermissions.map(permKey)).length > 0
    )
      throw ApiError.forbidden(
        `You cannot give the ${r.name} role, because it allows things your own role does not`,
      );
  }
}

/** You may not change someone who can do more than you can. */
async function assertOutranks(actor: Actor, userId: string) {
  const rows = await prisma.rolePermission.findMany({
    where: { role: { userRoles: { some: { userId } } } },
    include: { permission: true },
  });
  if (missingPerms(actor.permissions, rows.map(permKey)).length > 0)
    throw ApiError.forbidden(
      "This person has more access than you, so you cannot change their account",
    );
}

async function loadTarget(schoolId: string, id: string) {
  const u = await prisma.user.findFirst({
    where: { id, schoolId },
    include: userInclude,
  });
  if (!u) throw ApiError.notFound("User not found");
  return u;
}

const otherActiveAdmins = (schoolId: string, excludeId: string) =>
  prisma.user.count({
    where: {
      schoolId,
      isActive: true,
      id: { not: excludeId },
      userRoles: { some: { role: { slug: { in: [...ADMIN_SLUGS] } } } },
    },
  });

const revokeSessions = (userId: string) =>
  prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

export async function createUser(actor: Actor, input: CreateUserInput) {
  if (
    await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    })
  )
    throw ApiError.conflict("That email is already used by another account");
  const roles = await loadRoles(actor.schoolId, input.roleIds);
  assertCanGrant(actor, roles);
  const temp = tempPassword();
  const passwordHash = await bcrypt.hash(temp, 12);
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        schoolId: actor.schoolId,
        email: input.email,
        fullName: input.fullName,
        phone: input.phone ?? null,
        passwordHash,
        mustChangePassword: true,
      },
      select: { id: true },
    });
    await tx.userRole.createMany({
      data: roles.map((r) => ({ userId: u.id, roleId: r.id })),
    });
    return u;
  }, OPTS);
  return {
    id: user.id,
    email: input.email,
    tempPassword: temp,
    roles: roles.map((r) => r.name),
  };
}

export async function updateUser(
  actor: Actor,
  id: string,
  input: UpdateUserInput,
) {
  const target = await loadTarget(actor.schoolId, id);
  if (target.studentProfile || target.guardianProfile)
    throw ApiError.badRequest(
      "Student and parent logins are managed from the student profile",
    );
  await assertOutranks(actor, id);

  const roles = await loadRoles(actor.schoolId, input.roleIds);
  const oldIds = target.userRoles.map((ur) => ur.roleId);
  const newIds = roles.map((r) => r.id);
  const added = roles.filter((r) => !oldIds.includes(r.id));
  const removedIds = oldIds.filter((x) => !newIds.includes(x));
  if (id === actor.id && (added.length > 0 || removedIds.length > 0))
    throw ApiError.conflict(
      "You cannot change your own roles. Ask another administrator.",
    );
  assertCanGrant(actor, added);

  const wasAdmin =
    target.isActive && target.userRoles.some((ur) => isAdminSlug(ur.role.slug));
  if (
    wasAdmin &&
    !roles.some((r) => isAdminSlug(r.slug)) &&
    (await otherActiveAdmins(actor.schoolId, id)) === 0
  )
    throw ApiError.conflict(
      "This is the last active administrator. Make someone else an administrator first.",
    );

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { fullName: input.fullName, phone: input.phone ?? null },
    });
    if (removedIds.length)
      await tx.userRole.deleteMany({
        where: { userId: id, roleId: { in: removedIds } },
      });
    if (added.length)
      await tx.userRole.createMany({
        data: added.map((r) => ({ userId: id, roleId: r.id })),
      });
  }, OPTS);
  return {
    id,
    added: added.map((r) => r.name),
    removed: target.userRoles
      .filter((ur) => removedIds.includes(ur.roleId))
      .map((ur) => ur.role.name),
  };
}

/** A fresh temporary password. The person is signed out everywhere and must choose their own. */
export async function resetPassword(actor: Actor, id: string) {
  if (id === actor.id)
    throw ApiError.conflict(
      "Use Password Change in the menu to change your own password",
    );
  const target = await loadTarget(actor.schoolId, id);
  await assertOutranks(actor, id);
  const temp = tempPassword();
  const passwordHash = await bcrypt.hash(temp, 12);
  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true },
    }),
    revokeSessions(id),
  ]);
  return { email: target.email, tempPassword: temp };
}

export async function setActive(actor: Actor, id: string, isActive: boolean) {
  if (id === actor.id)
    throw ApiError.conflict("You cannot disable your own account");
  const target = await loadTarget(actor.schoolId, id);
  await assertOutranks(actor, id);
  if (
    !isActive &&
    target.isActive &&
    target.userRoles.some((ur) => isAdminSlug(ur.role.slug)) &&
    (await otherActiveAdmins(actor.schoolId, id)) === 0
  )
    throw ApiError.conflict(
      "This is the last active administrator and cannot be disabled",
    );
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { isActive } }),
    ...(isActive ? [] : [revokeSessions(id)]),
  ]);
  return { id, email: target.email, isActive };
}

export async function loginHistory(schoolId: string, q: LoginListQuery) {
  const where: Prisma.LoginHistoryWhereInput = {
    OR: [{ user: { schoolId } }, { userId: null }], // failed attempts for unknown emails have no user
    ...(q.success && { success: q.success === "yes" }),
    ...(q.q && { email: { contains: q.q, mode: "insensitive" } }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.loginHistory.findMany({
      where,
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.loginHistory.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.user?.fullName ?? null,
      success: r.success,
      ipAddress: r.ipAddress,
      userAgent: r.userAgent,
      createdAt: r.createdAt,
    })),
  };
}
