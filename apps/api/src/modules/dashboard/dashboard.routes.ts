import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { authorize, tenant } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { ok } from "../../utils/respond";
import { optId } from "../../utils/zodHelpers";
import {
  defaultMonths,
  monthBounds,
  monthsBetween,
} from "../finance/cashbook.calc";
import { monthlyFinance } from "../finance/finance.service";
import { ZERO } from "../fees/invoices.calc";
import { fillMonths, funnelStages } from "./dashboard.calc";
import {
  addStatus,
  attendancePercent,
  emptyCounts,
} from "../attendance/attendance.calc";

export const dashboardRouter = Router();
const querySchema = z.object({ sessionId: optId });

const z0 = (d: Prisma.Decimal | null | undefined) => d ?? ZERO;
const DAY = 86_400_000;

async function studentsSection(
  sessionId: string | undefined,
  monthStart: Date,
  months: string[],
  range: { from: string; to: string },
  today: Date,
) {
  const { from, to } = monthBounds(range.from, range.to);
  const live = { archivedAt: null } as const;

  const [total, active, boys, girls, newThisMonth, admissionRows] =
    await Promise.all([
      prisma.student.count({ where: live }),
      prisma.student.count({ where: { ...live, status: "ACTIVE" } }),
      prisma.student.count({
        where: { ...live, status: "ACTIVE", gender: "MALE" },
      }),
      prisma.student.count({
        where: { ...live, status: "ACTIVE", gender: "FEMALE" },
      }),
      prisma.student.count({
        where: { ...live, admissionDate: { gte: monthStart } },
      }),
      prisma.$queryRaw<{ month: string; n: number }[]>(Prisma.sql`
      SELECT to_char(a."admissionDate", 'YYYY-MM') AS month, COUNT(*)::int AS n
      FROM admissions a WHERE a."admissionDate" BETWEEN ${from} AND ${to} GROUP BY 1`),
    ]);

  const [attGroups, enrolledToday] = await Promise.all([
    prisma.studentAttendance.groupBy({
      by: ["status"],
      where: { date: today },
      _count: { _all: true },
    }),
    sessionId
      ? prisma.enrollment.count({
          where: {
            sessionId,
            status: "ENROLLED",
            student: { status: "ACTIVE", archivedAt: null },
          },
        })
      : Promise.resolve(0),
  ]);
  const att = emptyCounts();
  attGroups.forEach((g) => addStatus(att, g.status, g._count._all));
  const markedToday =
    att.present + att.absent + att.late + att.leave + att.halfDay;

  // The last 14 days that have attendance, for the trend line.
  const trendRows = await prisma.studentAttendance.groupBy({
    by: ["date", "status"],
    where: { date: { gte: new Date(today.getTime() - 20 * DAY), lte: today } },
    _count: { _all: true },
  });
  const byDay = new Map<string, ReturnType<typeof emptyCounts>>();
  for (const r of trendRows) {
    const key = r.date.toISOString().slice(0, 10);
    const c = byDay.get(key) ?? emptyCounts();
    addStatus(c, r.status, r._count._all);
    byDay.set(key, c);
  }
  const attendanceTrend = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, c]) => ({
      date,
      percent: attendancePercent(c),
      present: c.present,
      absent: c.absent,
    }))
    .filter((x) => x.percent !== null) as {
    date: string;
    percent: number;
    present: number;
    absent: number;
  }[];

  let byClass: { className: string; level: number; count: number }[] = [];
  if (sessionId) {
    const groups = await prisma.enrollment.groupBy({
      by: ["classId"],
      _count: { _all: true },
      where: {
        sessionId,
        status: "ENROLLED",
        student: { status: "ACTIVE", archivedAt: null },
      },
    });
    const classes = await prisma.class.findMany({
      where: { id: { in: groups.map((g) => g.classId) } },
      select: { id: true, name: true, level: true },
    });
    const cm = new Map(classes.map((c) => [c.id, c]));
    byClass = groups
      .map((g) => ({
        className: cm.get(g.classId)?.name ?? "—",
        level: cm.get(g.classId)?.level ?? 0,
        count: g._count._all,
      }))
      .sort((a, b) => a.level - b.level);
  }

  return {
    total,
    active,
    boys,
    girls,
    newThisMonth,
    byClass,
    admissions: fillMonths(admissionRows, months),
    attendanceTrend,
    attendanceToday: {
      ...att,
      marked: markedToday,
      enrolled: enrolledToday,
      percent: attendancePercent(att),
    },
  };
}

async function feesSection(today: Date, month: string) {
  const open: Prisma.FeeInvoiceWhereInput = {
    status: { in: ["OPEN", "PARTIAL"] },
  };
  const overdue: Prisma.FeeInvoiceWhereInput = {
    ...open,
    dueDate: { lt: today },
  };
  const thisMonth: Prisma.FeeInvoiceWhereInput = {
    periodKey: month,
    status: { not: "CANCELLED" },
  };

  const [openAgg, overdueAgg, defaulters, statusGroups, monthAgg] =
    await Promise.all([
      prisma.feeInvoice.aggregate({
        where: open,
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.feeInvoice.aggregate({
        where: overdue,
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
      SELECT COUNT(DISTINCT i."studentId")::int AS n FROM fee_invoices i
      WHERE i.status IN ('OPEN', 'PARTIAL') AND i."dueDate" < ${today}`),
      prisma.feeInvoice.groupBy({
        by: ["status"],
        where: thisMonth,
        _count: { _all: true },
      }),
      prisma.feeInvoice.aggregate({
        where: thisMonth,
        _sum: { totalAmount: true, paidAmount: true },
      }),
    ]);

  const count = (s: string) =>
    statusGroups.find((g) => g.status === s)?._count._all ?? 0;
  return {
    pending: z0(openAgg._sum.totalAmount)
      .minus(z0(openAgg._sum.paidAmount))
      .toFixed(2),
    overdue: z0(overdueAgg._sum.totalAmount)
      .minus(z0(overdueAgg._sum.paidAmount))
      .toFixed(2),
    defaulters: defaulters[0]?.n ?? 0,
    invoicedThisMonth: z0(monthAgg._sum.totalAmount).toFixed(2),
    appliedThisMonth: z0(monthAgg._sum.paidAmount).toFixed(2),
    statusThisMonth: {
      paid: count("PAID"),
      partial: count("PARTIAL"),
      open: count("OPEN"),
    },
  };
}

async function staffSection() {
  const [teachers, staff] = await Promise.all([
    prisma.employee.count({ where: { status: "ACTIVE", isTeacher: true } }),
    prisma.employee.count({ where: { status: "ACTIVE" } }),
  ]);
  return { teachers, staff, nonTeaching: staff - teachers };
}

/** Exams that have not finished yet, soonest first. */
async function examsSection(sessionId: string | undefined, today: Date) {
  const where: Prisma.ExamWhereInput = {
    ...(sessionId && { sessionId }),
    endDate: { gte: today },
  };
  const [upcoming, next] = await Promise.all([
    prisma.exam.count({ where }),
    prisma.exam.findMany({
      where,
      orderBy: { startDate: "asc" },
      take: 3,
      select: { id: true, name: true, startDate: true, endDate: true },
    }),
  ]);
  return { upcoming, next };
}

/** Enquiries of the last six months, as a funnel from enquiry to admission. */
async function enquirySection(from: Date) {
  const groups = await prisma.admissionEnquiry.groupBy({
    by: ["status"],
    where: { enquiryDate: { gte: from } },
    _count: { _all: true },
  });
  const counts: Record<string, number> = {};
  groups.forEach((g) => {
    counts[g.status] = g._count._all;
  });
  return { stages: funnelStages(counts), rejected: counts.REJECTED ?? 0 };
}

// Dashboard blocks are only returned to users who may see that data.
dashboardRouter.get(
  "/",
  authorize("dashboard", "VIEW"),
  validate(querySchema, "query"),
  h(async (req, res) => {
    const perms = req.user!.permissions;
    const can = (module: string, action = "VIEW") =>
      perms.has(`${module}:${action}`);

    const now = new Date();
    const month = now.toISOString().slice(0, 7);
    const today = new Date(now.toISOString().slice(0, 10));
    const monthStart = new Date(`${month}-01T00:00:00Z`);
    const range = defaultMonths(now);
    const months = monthsBetween(range.from, range.to);

    const wanted = (req.query as { sessionId?: string }).sessionId;
    const session = await prisma.academicSession.findFirst({
      where: {
        ...tenant(req),
        ...(wanted ? { id: wanted } : { isActive: true }),
      },
    });

    const money =
      can("fees") || can("finance")
        ? await monthlyFinance(range.from, range.to)
        : null;
    const current = money?.rows[money.rows.length - 1];

    const [
      students,
      fees,
      staff,
      exams,
      enquiries,
      pendingExpenses,
      pendingRefunds,
      pendingDiscounts,
      pendingLeaves,
      pendingStaffLeave,
    ] = await Promise.all([
      can("students")
        ? studentsSection(session?.id, monthStart, months, range, today)
        : null,
      can("fees") ? feesSection(today, month) : null,
      can("staff") ? staffSection() : null,
      can("exams") ? examsSection(session?.id, today) : null,
      can("enquiries")
        ? enquirySection(monthBounds(range.from, range.to).from)
        : null,
      can("expenses", "APPROVE")
        ? prisma.expense.count({ where: { status: "PENDING" } })
        : 0,
      can("refunds", "APPROVE")
        ? prisma.feeRefund.count({ where: { status: "PENDING" } })
        : 0,
      can("discounts", "APPROVE")
        ? prisma.feeDiscount.count({ where: { status: "PENDING" } })
        : 0,
      can("leaves", "APPROVE")
        ? prisma.leaveApplication.count({
            where: { applicantType: "STUDENT", status: "PENDING" },
          })
        : 0,
      can("leaves", "APPROVE") && can("staff")
        ? prisma.leaveApplication.count({
            where: { applicantType: "EMPLOYEE", status: "PENDING" },
          })
        : 0,
    ]);

    ok(res, {
      asOf: now.toISOString(),
      month,
      session: session ? { id: session.id, name: session.name } : null,
      students,
      staff,
      exams,
      enquiries,
      fees:
        fees && money && current
          ? {
              ...fees,
              collectedThisMonth: current.fees,
              monthlyCollection: money.rows.map((r) => ({
                month: r.month,
                amount: r.fees,
              })),
            }
          : null,
      finance:
        can("finance") && money && current
          ? {
              thisMonth: {
                income: current.income,
                expenses: current.expenses,
                net: current.net,
                otherIncome: current.otherIncome,
                refunds: current.refunds,
                fees: current.fees,
              },
              months: money.rows.map((r) => ({
                month: r.month,
                income: r.income,
                expenses: r.expenses,
              })),
            }
          : null,
      attention: [
        {
          key: "expenses",
          label: "Expenses waiting for approval",
          count: pendingExpenses,
          to: "/finance/expenses",
        },
        {
          key: "refunds",
          label: "Refunds waiting for approval",
          count: pendingRefunds,
          to: "/fees/refunds",
        },
        {
          key: "discounts",
          label: "Discounts waiting for approval",
          count: pendingDiscounts,
          to: "/fees/discounts",
        },
        {
          key: "leaves",
          label: "Leave applications waiting for a decision",
          count: pendingLeaves,
          to: "/attendance/leaves",
        },
        {
          key: "staff-leaves",
          label: "Staff leave waiting for a decision",
          count: pendingStaffLeave,
          to: "/staff/leaves",
        },
      ].filter((a) => a.count > 0),
    });
  }),
);
