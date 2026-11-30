import { PermissionAction, Prisma } from "@prisma/client";
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
} from "../../config/permissions";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import {
  ADMIN_SLUGS,
  diffGrants,
  missingPerms,
  slugify,
  uniqueSlug,
} from "../users/rbac.calc";
import type { RoleInput } from "./roles.schema";

export interface Actor {
  id: string;
  schoolId: string;
  permissions: Set<string>;
}
const OPTS = { timeout: 30_000, maxWait: 10_000 };
const isAdminSlug = (s: string) =>
  (ADMIN_SLUGS as readonly string[]).includes(s);

export const catalog = () => ({
  modules: [...PERMISSION_MODULES],
  actions: [...PERMISSION_ACTIONS],
});

export async function listRoles(schoolId: string) {
  const rows = await prisma.role.findMany({
    where: { schoolId },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    include: { _count: { select: { userRoles: true, rolePermissions: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    isSystem: r.isSystem,
    isAdmin: isAdminSlug(r.slug),
    users: r._count.userRoles,
    permissions: r._count.rolePermissions,
  }));
}

async function loadRole(schoolId: string, id: string) {
  const r = await prisma.role.findFirst({
    where: { id, schoolId },
    include: {
      rolePermissions: { include: { permission: true } },
      _count: { select: { userRoles: true } },
    },
  });
  if (!r) throw ApiError.notFound("Role not found");
  return r;
}

export async function getRole(schoolId: string, id: string) {
  const r = await loadRole(schoolId, id);
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    isSystem: r.isSystem,
    isAdmin: isAdminSlug(r.slug),
    users: r._count.userRoles,
    grants: r.rolePermissions.map(
      (rp) => `${rp.permission.module}:${rp.permission.action}`,
    ),
  };
}

/** Permission ids for the requested grants. Anything that is not a real module and action is refused. */
async function resolveGrants(grants: string[]) {
  const all = await prisma.permission.findMany();
  const ids = new Map(all.map((p) => [`${p.module}:${p.action}`, p.id]));
  const unique = [...new Set(grants)];
  const bad = unique.filter((g) => !ids.has(g));
  if (bad.length) throw ApiError.badRequest(`Unknown permission: ${bad[0]}`);
  return { unique, ids };
}

const assertHolds = (actor: Actor, grants: string[]) => {
  const missing = missingPerms(actor.permissions, grants);
  if (missing.length)
    throw ApiError.forbidden(
      `You cannot give permissions you do not have yourself (${missing[0]})`,
    );
};

export async function createRole(actor: Actor, input: RoleInput) {
  const { unique, ids } = await resolveGrants(input.grants);
  assertHolds(actor, unique);
  const taken = (
    await prisma.role.findMany({
      where: { schoolId: actor.schoolId },
      select: { slug: true },
    })
  ).map((r) => r.slug);
  const slug = uniqueSlug(slugify(input.name), taken);
  if (
    await prisma.role.findFirst({
      where: {
        schoolId: actor.schoolId,
        name: { equals: input.name, mode: "insensitive" },
      },
      select: { id: true },
    })
  )
    throw ApiError.conflict("A role with this name already exists");
  return prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        schoolId: actor.schoolId,
        name: input.name,
        slug,
        description: input.description ?? null,
        isSystem: false,
      },
      select: { id: true, slug: true },
    });
    if (unique.length)
      await tx.rolePermission.createMany({
        data: unique.map((g) => ({
          roleId: role.id,
          permissionId: ids.get(g)!,
        })),
      });
    return { id: role.id, slug: role.slug, permissions: unique.length };
  }, OPTS);
}

export async function updateRole(actor: Actor, id: string, input: RoleInput) {
  const role = await loadRole(actor.schoolId, id);
  if (isAdminSlug(role.slug))
    throw ApiError.conflict(
      "The administrator roles always have full access and cannot be changed",
    );
  const { unique, ids } = await resolveGrants(input.grants);
  const current = role.rolePermissions.map(
    (rp) => `${rp.permission.module}:${rp.permission.action}`,
  );
  const { added, removed } = diffGrants(current, unique);
  assertHolds(actor, added); // only what is being added; taking permissions away is always allowed

  if (
    !role.isSystem &&
    input.name.toLowerCase() !== role.name.toLowerCase() &&
    (await prisma.role.findFirst({
      where: {
        schoolId: actor.schoolId,
        name: { equals: input.name, mode: "insensitive" },
        id: { not: id },
      },
      select: { id: true },
    }))
  )
    throw ApiError.conflict("A role with this name already exists");

  await prisma.$transaction(async (tx) => {
    // The name and description of the built-in roles stay as they are.
    if (!role.isSystem)
      await tx.role.update({
        where: { id },
        data: { name: input.name, description: input.description ?? null },
      });
    if (removed.length)
      await tx.rolePermission.deleteMany({
        where: {
          roleId: id,
          permissionId: { in: removed.map((g) => ids.get(g)!).filter(Boolean) },
        },
      });
    if (added.length)
      await tx.rolePermission.createMany({
        data: added.map((g) => ({ roleId: id, permissionId: ids.get(g)! })),
      });
  }, OPTS);
  return { id, added, removed };
}

export async function deleteRole(schoolId: string, id: string) {
  const role = await loadRole(schoolId, id);
  if (role.isSystem)
    throw ApiError.conflict("Built-in roles cannot be deleted");
  if (role._count.userRoles > 0)
    throw ApiError.conflict(
      `${role._count.userRoles} user${role._count.userRoles === 1 ? " has" : "s have"} this role. Move them to another role first.`,
    );
  await prisma.role.delete({ where: { id } });
  return { id, name: role.name };
}
