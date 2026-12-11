import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { nextNo } from "../finance/finance.service";
import { scopeFor, TeacherScope } from "../staff/scope";
import {
  canReviewPlan,
  canSubmit,
  isEditable,
  reviewProblem,
} from "./lessonplan.calc";
import type {
  ListPlanQuery,
  PlanInput,
  PlanItemInput,
  PlanUpdate,
  ReviewInput,
} from "./lessonplan.schema";

type User = {
  id: string;
  schoolId: string;
  permissions: Set<string>;
  roles: string[];
};
type Ctx = { scope: TeacherScope | null; employeeId: string | null };
const OPTS = { timeout: 30_000, maxWait: 10_000 };

const planInclude = {
  class: { select: { id: true, name: true } },
  section: { select: { id: true, name: true } },
  subject: { select: { id: true, name: true } },
  employee: { select: { id: true, fullName: true, employeeNo: true } },
};
type PlanRow = Prisma.LessonPlanGetPayload<{ include: typeof planInclude }>;

async function activeSessionId(schoolId: string) {
  return (
    await prisma.academicSession.findFirst({
      where: { isActive: true, schoolId },
      select: { id: true },
    })
  )?.id;
}

async function ctxFor(user: User, sessionId: string): Promise<Ctx> {
  const [scope, emp] = await Promise.all([
    scopeFor(user, sessionId),
    prisma.employee.findFirst({
      where: { userId: user.id },
      select: { id: true },
    }),
  ]);
  return { scope, employeeId: emp?.id ?? null };
}

/** Scoped teachers see their own plans and plans for sections they are class teacher of. */
const canView = (c: Ctx, p: { employeeId: string; sectionId: string }) =>
  !c.scope ||
  p.employeeId === c.employeeId ||
  c.scope.classTeacher.some((x) => x.sectionId === p.sectionId);

/** Only the owner may change a plan; staff with wider roles may change any. */
const canModify = (c: Ctx, p: { employeeId: string }) =>
  !c.scope || (c.employeeId !== null && p.employeeId === c.employeeId);

/** A scoped approver reviews only plans of the sections they are class teacher of. */
const canApproveScope = (c: Ctx, p: { sectionId: string }) =>
  !c.scope || c.scope.classTeacher.some((x) => x.sectionId === p.sectionId);

const shape = (p: PlanRow) => ({
  id: p.id,
  planNo: p.planNo,
  title: p.title,
  status: p.status,
  weekStart: p.weekStart,
  weekEnd: p.weekEnd,
  className: p.class.name,
  sectionName: p.section.name,
  subject: p.subject.name,
  teacher: p.employee.fullName,
  teacherNo: p.employee.employeeNo,
  submittedAt: p.submittedAt,
  reviewedAt: p.reviewedAt,
  reviewNote: p.reviewNote,
});

async function loadPlan(user: User, id: string, need: "view" | "modify") {
  const plan = await prisma.lessonPlan.findFirst({
    where: { id, schoolId: user.schoolId },
    include: {
      ...planInclude,
      items: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }] },
    },
  });
  if (!plan) throw ApiError.notFound("Lesson plan not found");
  const ctx = await ctxFor(user, plan.sessionId);
  if (!canView(ctx, plan))
    throw ApiError.forbidden("You can only see plans for your own classes");
  if (need === "modify" && !canModify(ctx, plan))
    throw ApiError.forbidden("Only the teacher who owns this plan can change it");
  return { plan, ctx };
}

const itemRows = (rows: PlanItemInput[]) =>
  rows.map((r, i) => ({ ...r, sortOrder: i }));

// ---------------- What a teacher may plan ----------------
export async function options(user: User, sessionId: string) {
  const session = await prisma.academicSession.findFirst({
    where: { id: sessionId, schoolId: user.schoolId },
    select: { id: true },
  });
  if (!session) throw ApiError.notFound("Academic session not found");
  const ctx = await ctxFor(user, sessionId);
  const [sections, mapped, assigned, teachers] = await Promise.all([
    prisma.section.findMany({
      where: { isActive: true, class: { isActive: true } },
      include: { class: { select: { id: true, name: true, level: true } } },
    }),
    prisma.classSubject.findMany({
      where: { subject: { isActive: true } },
      include: { subject: { select: { id: true, name: true } } },
    }),
    prisma.teacherAssignment.findMany({
      where: { sessionId },
      include: { employee: { select: { id: true, fullName: true } } },
    }),
    prisma.employee.findMany({
      where: { isTeacher: true, status: "ACTIVE" },
      orderBy: { fullName: "asc" },
      select: { id: true, employeeNo: true, fullName: true },
    }),
  ]);
  const teaching = new Set(
    ctx.scope?.teaching.map((t) => `${t.sectionId}:${t.subjectId}`),
  );
  const teacherOf = new Map(
    assigned.map((a) => [`${a.sectionId}:${a.subjectId}`, a.employee]),
  );
  const combos = sections.flatMap((s) =>
    mapped
      .filter((m) => m.classId === s.classId)
      .flatMap((m) => {
        const key = `${s.id}:${m.subjectId}`;
        if (ctx.scope && !teaching.has(key)) return [];
        const t = teacherOf.get(key);
        return [
          {
            classId: s.class.id,
            className: s.class.name,
            level: s.class.level,
            sectionId: s.id,
            sectionName: s.name,
            subjectId: m.subject.id,
            subjectName: m.subject.name,
            teacher: t ? { id: t.id, name: t.fullName } : null,
          },
        ];
      }),
  );
  combos.sort(
    (a, b) =>
      a.level - b.level ||
      a.sectionName.localeCompare(b.sectionName) ||
      a.subjectName.localeCompare(b.subjectName),
  );
  return {
    restricted: !!ctx.scope,
    combos,
    teachers: ctx.scope ? [] : teachers,
  };
}

// ---------------- List and detail ----------------
export async function listPlans(user: User, q: ListPlanQuery) {
  const sessionId = q.sessionId ?? (await activeSessionId(user.schoolId));
  if (!sessionId)
    return { page: q.page, pageSize: q.pageSize, total: 0, items: [] };
  const ctx = await ctxFor(user, sessionId);
  const and: Prisma.LessonPlanWhereInput[] = [];
  if (ctx.scope)
    and.push({
      OR: [
        { employeeId: ctx.employeeId ?? "__none__" },
        { sectionId: { in: ctx.scope.classTeacher.map((c) => c.sectionId) } },
      ],
    });
  if (q.q)
    and.push({
      OR: [
        { title: { contains: q.q, mode: "insensitive" } },
        { planNo: { contains: q.q, mode: "insensitive" } },
        {
          items: {
            some: { topic: { contains: q.q, mode: "insensitive" } },
          },
        },
      ],
    });
  const where: Prisma.LessonPlanWhereInput = {
    schoolId: user.schoolId,
    sessionId,
    ...(q.classId && { classId: q.classId }),
    ...(q.sectionId && { sectionId: q.sectionId }),
    ...(q.subjectId && { subjectId: q.subjectId }),
    ...(q.employeeId && { employeeId: q.employeeId }),
    ...(q.status && { status: q.status }),
    ...((q.from || q.to) && {
      weekStart: { ...(q.to && { lte: q.to }) },
      weekEnd: { ...(q.from && { gte: q.from }) },
    }),
    ...(and.length && { AND: and }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.lessonPlan.findMany({
      where,
      include: { ...planInclude, _count: { select: { items: true } } },
      orderBy: [{ weekStart: "desc" }, { createdAt: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.lessonPlan.count({ where }),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((r) => ({ ...shape(r), lessons: r._count.items })),
  };
}

export async function planDetail(user: User, id: string) {
  const { plan, ctx } = await loadPlan(user, id, "view");
  const editable = isEditable(plan.status);
  const modify = canModify(ctx, plan);
  const submitProblem = canSubmit(plan.status, plan.items.length);
  const reviewGate = canReviewPlan(plan.status);
  const canEditPerm = user.permissions.has("lesson_plans:EDIT");
  const canDeletePerm = user.permissions.has("lesson_plans:DELETE");
  return {
    ...shape(plan),
    sessionId: plan.sessionId,
    classId: plan.classId,
    sectionId: plan.sectionId,
    subjectId: plan.subjectId,
    employeeId: plan.employeeId,
    objectives: plan.objectives,
    notes: plan.notes,
    items: plan.items.map((i) => ({
      id: i.id,
      date: i.date,
      topic: i.topic,
      objectives: i.objectives,
      activities: i.activities,
      resources: i.resources,
      assessment: i.assessment,
      homework: i.homework,
    })),
    permissions: {
      canEdit: editable && modify && canEditPerm,
      canSubmit: !submitProblem && modify && canEditPerm,
      canReview:
        !reviewGate &&
        user.permissions.has("lesson_plans:APPROVE") &&
        canApproveScope(ctx, plan) &&
        !(ctx.employeeId && plan.employeeId === ctx.employeeId),
      canDelete: editable && modify && canDeletePerm,
    },
  };
}

// ---------------- Create, save, submit, review, delete ----------------
export async function createPlan(user: User, input: PlanInput) {
  const [session, section] = await Promise.all([
    prisma.academicSession.findFirst({
      where: { id: input.sessionId, schoolId: user.schoolId },
      select: { id: true },
    }),
    prisma.section.findUnique({
      where: { id: input.sectionId },
      include: { class: { select: { name: true } } },
    }),
  ]);
  if (!session) throw ApiError.notFound("Academic session not found");
  if (!section || !section.isActive)
    throw ApiError.badRequest("Choose an active section");
  if (
    (await prisma.classSubject.count({
      where: { classId: section.classId, subjectId: input.subjectId },
    })) === 0
  )
    throw ApiError.badRequest("That subject is not mapped to this class");

  const ctx = await ctxFor(user, input.sessionId);
  const assigned = await prisma.teacherAssignment.findUnique({
    where: {
      sessionId_sectionId_subjectId: {
        sessionId: input.sessionId,
        sectionId: section.id,
        subjectId: input.subjectId,
      },
    },
    select: { employeeId: true },
  });
  let employeeId: string;
  if (ctx.scope) {
    if (!ctx.employeeId || assigned?.employeeId !== ctx.employeeId)
      throw ApiError.forbidden(
        `You are not assigned to teach this subject in ${section.class.name} ${section.name}`,
      );
    employeeId = ctx.employeeId;
  } else {
    const chosen = input.employeeId ?? assigned?.employeeId;
    if (!chosen)
      throw ApiError.badRequest(
        `No teacher is assigned to this subject in ${section.class.name} ${section.name}. Choose a teacher.`,
      );
    employeeId = chosen;
  }
  const teacher = await prisma.employee.findFirst({
    where: { id: employeeId, isTeacher: true, status: "ACTIVE" },
    select: { id: true },
  });
  if (!teacher)
    throw ApiError.badRequest("Only active teachers can own a lesson plan");

  const existing = await prisma.lessonPlan.findUnique({
    where: {
      sessionId_sectionId_subjectId_weekStart: {
        sessionId: input.sessionId,
        sectionId: section.id,
        subjectId: input.subjectId,
        weekStart: input.weekStart,
      },
    },
    select: { planNo: true },
  });
  if (existing)
    throw ApiError.conflict(
      `A plan for this subject and week already exists (${existing.planNo})`,
    );

  const row = await prisma.$transaction(async (tx) => {
    const planNo = await nextNo(tx, "LP", input.weekStart);
    return tx.lessonPlan.create({
      data: {
        planNo,
        schoolId: user.schoolId,
        sessionId: input.sessionId,
        classId: section.classId,
        sectionId: section.id,
        subjectId: input.subjectId,
        employeeId,
        title: input.title,
        weekStart: input.weekStart,
        weekEnd: input.weekEnd,
        objectives: input.objectives,
        notes: input.notes,
        createdById: user.id,
        items: { create: itemRows(input.items) },
      },
      select: { id: true, planNo: true },
    });
  }, OPTS);
  return row;
}

export async function updatePlan(user: User, id: string, input: PlanUpdate) {
  const { plan } = await loadPlan(user, id, "modify");
  if (!isEditable(plan.status))
    throw ApiError.conflict("Submitted or approved plans cannot be edited");
  await prisma.$transaction(async (tx) => {
    await tx.lessonPlan.update({
      where: { id },
      data: {
        title: input.title,
        weekStart: input.weekStart,
        weekEnd: input.weekEnd,
        objectives: input.objectives,
        notes: input.notes,
        items: {
          deleteMany: {},
          create: itemRows(input.items),
        },
      },
    });
  }, OPTS);
  return { id };
}

export async function submitPlan(user: User, id: string) {
  const { plan } = await loadPlan(user, id, "modify");
  const problem = canSubmit(
    plan.status,
    await prisma.lessonPlanItem.count({ where: { planId: id } }),
  );
  if (problem) throw ApiError.conflict(problem);
  await prisma.lessonPlan.update({
    where: { id },
    data: {
      status: "SUBMITTED",
      submittedAt: new Date(),
      reviewedById: null,
      reviewedAt: null,
      reviewNote: null,
    },
  });
  return { id, status: "SUBMITTED" as const };
}

export async function reviewPlan(user: User, id: string, input: ReviewInput) {
  const { plan, ctx } = await loadPlan(user, id, "view");
  const problem = reviewProblem(plan.status, input.decision, input.note);
  if (problem) throw ApiError.conflict(problem);
  if (!canApproveScope(ctx, plan))
    throw ApiError.forbidden("You can review only plans of your own class");
  if (ctx.employeeId && plan.employeeId === ctx.employeeId)
    throw ApiError.forbidden("You cannot review your own lesson plan");
  await prisma.lessonPlan.update({
    where: { id },
    data: {
      status: input.decision,
      reviewedById: user.id,
      reviewedAt: new Date(),
      reviewNote: input.note,
    },
  });
  return { id, status: input.decision };
}

export async function deletePlan(user: User, id: string) {
  const { plan } = await loadPlan(user, id, "modify");
  if (!isEditable(plan.status))
    throw ApiError.conflict("Only drafts and returned plans can be deleted");
  await prisma.lessonPlan.delete({ where: { id } }); // items cascade
  return { id };
}
