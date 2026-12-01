import { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { isEmail, toDigits, waLink } from "../communication/messages.calc";
import type { Channel } from "../communication/messages.schema";
import { configured, send } from "../communication/providers";
import { loadSettings, saveSettings } from "./settings.registry";
import { parseLogoDataUrl } from "./settings.calc";
import type {
  AuditListQuery,
  BranchInput,
  SchoolProfileInput,
} from "./settings.schema";

const isUnique = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
const OPTS = { timeout: 30_000, maxWait: 10_000 };

// ---------------- School profile ----------------
export async function getSchoolProfile(schoolId: string) {
  const [s, set] = await Promise.all([
    prisma.school.findUniqueOrThrow({ where: { id: schoolId } }),
    loadSettings(schoolId),
  ]);
  return {
    name: s.name,
    address: s.address,
    phone: s.phone,
    email: s.email,
    website: s.website,
    logoUrl: s.logoUrl,
    registrationNo: set.registrationNo,
    principalName: set.principalName,
    tagline: set.tagline,
  };
}

export async function updateSchoolProfile(
  schoolId: string,
  i: SchoolProfileInput,
) {
  await prisma.school.update({
    where: { id: schoolId },
    data: {
      name: i.name,
      address: i.address,
      phone: i.phone,
      email: i.email,
      website: i.website,
    },
  });
  await saveSettings(schoolId, {
    registrationNo: i.registrationNo ?? "",
    principalName: i.principalName ?? "",
    tagline: i.tagline ?? "",
  });
  return getSchoolProfile(schoolId);
}

export async function setLogo(schoolId: string, dataUrl: string) {
  const r = parseLogoDataUrl(dataUrl);
  if (!r.ok) throw ApiError.badRequest(r.error);
  await prisma.school.update({
    where: { id: schoolId },
    data: { logoUrl: dataUrl },
  });
  return { bytes: r.bytes };
}
export const removeLogo = (schoolId: string) =>
  prisma.school.update({ where: { id: schoolId }, data: { logoUrl: null } });

// ---------------- Branches ----------------
export async function listBranches(schoolId: string) {
  const rows = await prisma.branch.findMany({
    where: { schoolId },
    orderBy: [{ isMain: "desc" }, { name: "asc" }],
    include: { _count: { select: { users: true } } },
  });
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    address: b.address,
    phone: b.phone,
    isMain: b.isMain,
    isActive: b.isActive,
    users: b._count.users,
  }));
}

export async function createBranch(schoolId: string, i: BranchInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      const first = (await tx.branch.count({ where: { schoolId } })) === 0;
      const main = first || i.isMain;
      if (main)
        await tx.branch.updateMany({
          where: { schoolId },
          data: { isMain: false },
        });
      return tx.branch.create({
        data: {
          schoolId,
          name: i.name,
          code: i.code,
          address: i.address,
          phone: i.phone,
          isMain: main,
        },
        select: { id: true },
      });
    }, OPTS);
  } catch (e) {
    if (isUnique(e))
      throw ApiError.conflict("A branch with this code already exists");
    throw e;
  }
}

export async function updateBranch(
  schoolId: string,
  id: string,
  i: BranchInput,
) {
  const b = await prisma.branch.findFirst({
    where: { id, schoolId },
    select: { isMain: true },
  });
  if (!b) throw ApiError.notFound("Branch not found");
  if (b.isMain && !i.isMain)
    throw ApiError.conflict(
      "There must be a main branch. Make another branch the main one instead.",
    );
  if (i.isActive === false) {
    if (b.isMain)
      throw ApiError.conflict("The main branch cannot be deactivated");
    const users = await prisma.user.count({
      where: { branchId: id, isActive: true },
    });
    if (users > 0)
      throw ApiError.conflict(
        `${users} active user${users === 1 ? " belongs" : "s belong"} to this branch`,
      );
  }
  try {
    await prisma.$transaction(async (tx) => {
      if (i.isMain && !b.isMain)
        await tx.branch.updateMany({
          where: { schoolId },
          data: { isMain: false },
        });
      await tx.branch.update({
        where: { id },
        data: {
          name: i.name,
          code: i.code,
          address: i.address,
          phone: i.phone,
          isMain: i.isMain,
          ...(i.isActive !== undefined && { isActive: i.isActive }),
        },
      });
    }, OPTS);
  } catch (e) {
    if (isUnique(e))
      throw ApiError.conflict("A branch with this code already exists");
    throw e;
  }
  return { id };
}

// ---------------- Notification channels ----------------
const tail = (s?: string) => (s ? `ending ${s.slice(-4)}` : null);

/** Which channels the server can use. Secrets are never returned. */
export const notificationStatus = () => ({
  WHATSAPP: {
    configured: configured.WHATSAPP(),
    detail: env.WHATSAPP_PHONE_NUMBER_ID
      ? `Phone number ID ${tail(env.WHATSAPP_PHONE_NUMBER_ID)}`
      : null,
    webhookReady: !!(env.WHATSAPP_APP_SECRET && env.WHATSAPP_VERIFY_TOKEN),
  },
  SMS: {
    configured: configured.SMS(),
    detail: env.TWILIO_FROM ? `Sender ${env.TWILIO_FROM}` : null,
    webhookReady: null,
  },
  EMAIL: {
    configured: configured.EMAIL(),
    detail: env.SMTP_HOST
      ? `${env.SMTP_HOST}, from ${env.SMTP_FROM ?? "not set"}`
      : null,
    webhookReady: null,
  },
  webhookPath: "/api/v1/webhooks/whatsapp",
});

export async function sendTest(schoolId: string, channel: Channel, to: string) {
  const school =
    (
      await prisma.school.findUnique({
        where: { id: schoolId },
        select: { name: true },
      })
    )?.name ?? "the school";
  const address =
    channel === "EMAIL"
      ? isEmail(to)
        ? to.toLowerCase()
        : null
      : toDigits(to);
  if (!address)
    throw ApiError.badRequest(
      channel === "EMAIL"
        ? "Enter a valid email address"
        : "Enter a valid phone number",
    );
  const label =
    channel === "WHATSAPP" ? "WhatsApp" : channel === "SMS" ? "SMS" : "email";
  const body = `This is a test message from ${school}. If you can read it, ${label} is set up correctly.`;
  const r = await send(channel, {
    to: address,
    body,
    subject: `Test message from ${school}`,
  });
  return {
    status: r.status,
    error: r.error ?? null,
    link: r.status === "MANUAL" ? waLink(address, body) : null,
  };
}

// ---------------- Audit logs ----------------
export async function listAudit(schoolId: string, q: AuditListQuery) {
  const where: Prisma.AuditLogWhereInput = {
    schoolId,
    ...(q.userId && { userId: q.userId }),
    ...((q.from || q.to) && {
      createdAt: {
        ...(q.from && { gte: q.from }),
        ...(q.to && { lt: new Date(q.to.getTime() + 86_400_000) }),
      },
    }),
    ...(q.q && {
      OR: [
        { action: { contains: q.q, mode: "insensitive" } },
        { entity: { contains: q.q, mode: "insensitive" } },
        { entityId: { equals: q.q } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { user: { select: { fullName: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((a) => ({
      id: a.id,
      createdAt: a.createdAt,
      user: a.user ? { name: a.user.fullName, email: a.user.email } : null,
      action: a.action,
      entity: a.entity,
      entityId: a.entityId,
      ipAddress: a.ipAddress,
      oldValues: a.oldValues,
      newValues: a.newValues,
    })),
  };
}

export async function auditActors(schoolId: string) {
  const rows = await prisma.auditLog.findMany({
    where: { schoolId, userId: { not: null } },
    distinct: ["userId"],
    select: { user: { select: { id: true, fullName: true } } },
  });
  return rows
    .map((r) => r.user)
    .filter((u): u is { id: string; fullName: string } => !!u)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}
