import fs from "fs";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { nextNo } from "../finance/finance.service";
import {
  displayName,
  removeUpload,
  saveUpload,
  uploadPath,
  validateUpload,
} from "../finance/uploads";
import { loadSettings } from "../settings/settings.registry";
import { buildSnapshot, parseImageDataUrl, PHOTO_MAX_BYTES } from "./ss.calc";
import type {
  AlumniCreate,
  AlumniListQuery,
  AlumniUpdate,
  CertificateInput,
  CertListQuery,
  DocListQuery,
  IdCardQuery,
} from "./ss.schema";

const OPTS = { timeout: 30_000, maxWait: 10_000 };
const MAX_DOCS = 12;
const MAX_CARDS = 150;
const isUnique = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
const latest = {
  orderBy: { session: { startDate: "desc" } },
  take: 1,
} as const;

// ---------------- Finding a student ----------------
export async function searchStudents(
  q: string,
  status?: "ACTIVE" | "PASSED_OUT",
  candidatesFor?: "alumni",
) {
  const rows = await prisma.student.findMany({
    where: {
      archivedAt: null,
      ...(status && { status }),
      ...(candidatesFor === "alumni" && {
        status: "PASSED_OUT" as const,
        alumni: { is: null },
      }),
      OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { admissionNo: { contains: q, mode: "insensitive" } },
      ],
    },
    take: 10,
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      admissionNo: true,
      fullName: true,
      status: true,
      enrollments: {
        ...latest,
        select: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          session: { select: { endDate: true } },
        },
      },
    },
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.fullName,
    status: s.status,
    lastClass: s.enrollments[0]?.class.name ?? "",
    year: s.enrollments[0]?.session.endDate.getUTCFullYear() ?? null,
    detail: `${s.admissionNo}${s.enrollments[0] ? ` · ${s.enrollments[0].class.name} ${s.enrollments[0].section.name}` : ""}`,
  }));
}

// ---------------- Photos and ID cards ----------------
export async function setPhoto(studentId: string, dataUrl: string) {
  const r = parseImageDataUrl(dataUrl, PHOTO_MAX_BYTES);
  if (!r.ok) throw ApiError.badRequest(r.error);
  const u = await prisma.student.updateMany({
    where: { id: studentId, archivedAt: null },
    data: { photoUrl: dataUrl },
  });
  if (u.count === 0) throw ApiError.notFound("Student not found");
  return { bytes: r.bytes };
}
export async function removePhoto(studentId: string) {
  const u = await prisma.student.updateMany({
    where: { id: studentId },
    data: { photoUrl: null },
  });
  if (u.count === 0) throw ApiError.notFound("Student not found");
  return { id: studentId };
}

export async function idCards(q: IdCardQuery) {
  const session = q.sessionId
    ? await prisma.academicSession.findUnique({
        where: { id: q.sessionId },
        select: { id: true, name: true, endDate: true },
      })
    : await prisma.academicSession.findFirst({
        where: { isActive: true },
        select: { id: true, name: true, endDate: true },
      });
  if (!session)
    return { session: null, validUntil: null, truncated: false, cards: [] };
  const ids = q.ids
    ? q.ids
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_CARDS)
    : null;
  const rows = await prisma.enrollment.findMany({
    where: {
      sessionId: session.id,
      status: "ENROLLED",
      ...(q.classId && { classId: q.classId }),
      ...(q.sectionId && { sectionId: q.sectionId }),
      ...(ids && { studentId: { in: ids } }),
      student: { status: "ACTIVE", archivedAt: null },
    },
    orderBy: [
      { class: { level: "asc" } },
      { section: { name: "asc" } },
      { rollNo: "asc" },
    ],
    take: MAX_CARDS + 1,
    select: {
      rollNo: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      student: {
        select: {
          id: true,
          admissionNo: true,
          fullName: true,
          fatherName: true,
          gender: true,
          dateOfBirth: true,
          bloodGroup: true,
          photoUrl: true,
          emergencyPhone: true,
          guardians: {
            orderBy: { isPrimary: "desc" },
            take: 1,
            select: { guardian: { select: { phone: true } } },
          },
        },
      },
    },
  });
  const truncated = rows.length > MAX_CARDS;
  return {
    session: { id: session.id, name: session.name },
    validUntil: session.endDate,
    truncated,
    cards: rows.slice(0, MAX_CARDS).map((r) => ({
      id: r.student.id,
      admissionNo: r.student.admissionNo,
      fullName: r.student.fullName,
      fatherName: r.student.fatherName,
      gender: r.student.gender,
      dateOfBirth: r.student.dateOfBirth,
      bloodGroup: r.student.bloodGroup,
      photoUrl: r.student.photoUrl,
      className: r.class.name,
      sectionName: r.section.name,
      rollNo: r.rollNo,
      guardianPhone: r.student.guardians[0]?.guardian.phone ?? null,
      emergencyPhone: r.student.emergencyPhone,
    })),
  };
}

// ---------------- Documents ----------------
export async function listDocuments(q: DocListQuery) {
  const where: Prisma.StudentDocumentWhereInput = {
    ...(q.studentId && { studentId: q.studentId }),
    ...(q.type && { type: q.type }),
    ...(q.q && {
      student: {
        OR: [
          { fullName: { contains: q.q, mode: "insensitive" } },
          { admissionNo: { contains: q.q, mode: "insensitive" } },
        ],
      },
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.studentDocument.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        student: { select: { id: true, fullName: true, admissionNo: true } },
      },
    }),
    prisma.studentDocument.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((d) => ({
      id: d.id,
      type: d.type,
      fileName: d.fileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      createdAt: d.createdAt,
      student: {
        id: d.student.id,
        name: d.student.fullName,
        admissionNo: d.student.admissionNo,
      },
    })),
  };
}

export async function addDocument(
  userId: string,
  studentId: string,
  type: string,
  file: Express.Multer.File,
) {
  const s = await prisma.student.findFirst({
    where: { id: studentId, archivedAt: null },
    select: { id: true, _count: { select: { documents: true } } },
  });
  if (!s) throw ApiError.notFound("Student not found");
  if (s._count.documents >= MAX_DOCS)
    throw ApiError.conflict(`A student can have at most ${MAX_DOCS} documents`);
  const check = validateUpload(file);
  if ("error" in check) throw ApiError.badRequest(check.error);
  const storedName = await saveUpload(file.buffer, check.ext);
  try {
    return await prisma.studentDocument.create({
      data: {
        studentId,
        type: type as never,
        fileName: displayName(file.originalname),
        filePath: storedName,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        uploadedById: userId,
      },
      select: { id: true, fileName: true },
    });
  } catch (e) {
    await removeUpload(storedName);
    throw e;
  } // never leave an orphan file behind
}

export async function documentFile(id: string) {
  const d = await prisma.studentDocument.findUnique({ where: { id } });
  if (!d) throw ApiError.notFound("Document not found");
  const path = uploadPath(d.filePath);
  if (!fs.existsSync(path))
    throw ApiError.notFound("The file is missing from the server");
  return { path, name: d.fileName, studentId: d.studentId };
}

export async function deleteDocument(id: string) {
  const d = await prisma.studentDocument.findUnique({ where: { id } });
  if (!d) throw ApiError.notFound("Document not found");
  await prisma.studentDocument.delete({ where: { id } });
  await removeUpload(d.filePath);
  return { id, studentId: d.studentId, fileName: d.fileName };
}

// ---------------- Certificates ----------------
const certShape = (
  c: Prisma.CertificateGetPayload<{
    include: { student: { select: { fullName: true; admissionNo: true } } };
  }>,
) => ({
  id: c.id,
  certificateNo: c.certificateNo,
  type: c.type,
  issuedOn: c.issuedOn,
  purpose: c.purpose,
  status: c.status,
  revokedAt: c.revokedAt,
  revokeReason: c.revokeReason,
  student: { name: c.student.fullName, admissionNo: c.student.admissionNo },
  snapshot: c.snapshot,
});
const certInclude = {
  student: { select: { fullName: true, admissionNo: true } },
} as const;

export async function issueCertificate(
  schoolId: string,
  userId: string,
  i: CertificateInput,
) {
  const s = await prisma.student.findFirst({
    where: { id: i.studentId, archivedAt: null },
    select: {
      fullName: true,
      fatherName: true,
      admissionNo: true,
      dateOfBirth: true,
      gender: true,
      admissionDate: true,
      status: true,
      enrollments: {
        ...latest,
        select: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          session: { select: { name: true } },
        },
      },
    },
  });
  if (!s) throw ApiError.badRequest("Choose a student");
  if (i.type === "BONAFIDE" && s.status !== "ACTIVE")
    throw ApiError.conflict(
      "A bonafide certificate can only be issued to a current student",
    );
  const [school, settings] = await Promise.all([
    prisma.school.findUnique({
      where: { id: schoolId },
      select: { name: true },
    }),
    loadSettings(schoolId),
  ]);
  const e = s.enrollments[0];
  const snapshot = buildSnapshot(
    i,
    s,
    e
      ? {
          className: e.class.name,
          sectionName: e.section.name,
          sessionName: e.session.name,
        }
      : null,
    { schoolName: school?.name ?? "", principalName: settings.principalName },
  );
  return prisma.$transaction(
    async (tx) =>
      tx.certificate.create({
        data: {
          certificateNo: await nextNo(tx, "CRT", i.issuedOn),
          type: i.type,
          studentId: i.studentId,
          issuedOn: i.issuedOn,
          purpose: i.purpose,
          snapshot,
          issuedById: userId,
        },
        select: { id: true, certificateNo: true },
      }),
    OPTS,
  );
}

export async function listCertificates(q: CertListQuery) {
  const where: Prisma.CertificateWhereInput = {
    ...(q.type && { type: q.type }),
    ...(q.status && { status: q.status }),
    ...(q.q && {
      OR: [
        { certificateNo: { contains: q.q, mode: "insensitive" } },
        { student: { fullName: { contains: q.q, mode: "insensitive" } } },
        { student: { admissionNo: { contains: q.q, mode: "insensitive" } } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.certificate.findMany({
      where,
      include: certInclude,
      orderBy: [{ issuedOn: "desc" }, { certificateNo: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.certificate.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map(certShape),
  };
}

export async function getCertificate(id: string) {
  const c = await prisma.certificate.findUnique({
    where: { id },
    include: certInclude,
  });
  if (!c) throw ApiError.notFound("Certificate not found");
  return certShape(c);
}

export async function revokeCertificate(id: string, reason: string) {
  const r = await prisma.certificate.updateMany({
    where: { id, status: "ISSUED" },
    data: { status: "REVOKED", revokedAt: new Date(), revokeReason: reason },
  });
  if (r.count === 0)
    throw ApiError.conflict("Only issued certificates can be revoked");
  return { id };
}

// ---------------- Alumni ----------------
const alumniShape = (
  a: Prisma.AlumniGetPayload<{
    include: {
      student: {
        select: { fullName: true; admissionNo: true; fatherName: true };
      };
    };
  }>,
) => ({
  id: a.id,
  studentId: a.studentId,
  name: a.student.fullName,
  admissionNo: a.student.admissionNo,
  fatherName: a.student.fatherName,
  graduationYear: a.graduationYear,
  lastClass: a.lastClass,
  occupation: a.occupation,
  organization: a.organization,
  city: a.city,
  phone: a.phone,
  email: a.email,
  achievements: a.achievements,
  notes: a.notes,
  canContact: a.canContact,
});
const alumniInclude = {
  student: { select: { fullName: true, admissionNo: true, fatherName: true } },
} as const;
const alumniWhere = (q: {
  q?: string;
  year?: number;
}): Prisma.AlumniWhereInput => ({
  ...(q.year && { graduationYear: q.year }),
  ...(q.q && {
    OR: [
      { student: { fullName: { contains: q.q, mode: "insensitive" } } },
      { student: { admissionNo: { contains: q.q, mode: "insensitive" } } },
      { occupation: { contains: q.q, mode: "insensitive" } },
      { organization: { contains: q.q, mode: "insensitive" } },
      { city: { contains: q.q, mode: "insensitive" } },
    ],
  }),
});

export async function listAlumni(q: AlumniListQuery) {
  const where = alumniWhere(q);
  const [rows, total] = await prisma.$transaction([
    prisma.alumni.findMany({
      where,
      include: alumniInclude,
      orderBy: [{ graduationYear: "desc" }, { student: { fullName: "asc" } }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.alumni.count({ where }),
  ]);
  const years = await prisma.alumni.groupBy({
    by: ["graduationYear"],
    _count: { _all: true },
    orderBy: { graduationYear: "desc" },
  });
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    years: years.map((y) => ({ year: y.graduationYear, count: y._count._all })),
    items: rows.map(alumniShape),
  };
}

export async function allAlumni(q: { q?: string; year?: number }) {
  return (
    await prisma.alumni.findMany({
      where: alumniWhere(q),
      include: alumniInclude,
      orderBy: [{ graduationYear: "desc" }, { student: { fullName: "asc" } }],
      take: 10000,
    })
  ).map(alumniShape);
}

export async function createAlumni(userId: string, i: AlumniCreate) {
  const s = await prisma.student.findFirst({
    where: { id: i.studentId, archivedAt: null },
    select: { status: true },
  });
  if (!s) throw ApiError.badRequest("Choose a student");
  if (s.status !== "PASSED_OUT")
    throw ApiError.conflict(
      "Only students who have passed out can be added to the alumni register",
    );
  try {
    return await prisma.alumni.create({
      data: { ...i, createdById: userId },
      select: { id: true },
    });
  } catch (e) {
    if (isUnique(e))
      throw ApiError.conflict("This student is already in the alumni register");
    throw e;
  }
}

export async function updateAlumni(id: string, i: AlumniUpdate) {
  const r = await prisma.alumni.updateMany({ where: { id }, data: i });
  if (r.count === 0) throw ApiError.notFound("Alumnus not found");
  return { id };
}

export async function removeAlumni(id: string) {
  const a = await prisma.alumni.findUnique({
    where: { id },
    include: alumniInclude,
  });
  if (!a) throw ApiError.notFound("Alumnus not found");
  await prisma.alumni.delete({ where: { id } });
  return { id, name: a.student.fullName };
}
