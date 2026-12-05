import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { LEAVE_TYPE_LABEL } from "../leaves/leave.calc";
import { examStats, share, tally } from "./hub.calc";
import type { HubQuery, HubReportType } from "./hub.schema";

export interface HubReport {
  title: string;
  note?: string;
  columns: { key: string; header: string; kind?: "money"; width?: number }[];
  rows: Record<string, string | number | null>[];
}
type Row = Record<string, string | number | null>;
type Applicant = "STUDENT" | "EMPLOYEE";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (d: Date | null) => (d ? iso(d) : "");
const todayUtc = () => new Date(iso(new Date()));
const label = (s: string) =>
  s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
const GENDER_COLS = [
  { key: "boys", header: "Boys", width: 9 },
  { key: "girls", header: "Girls", width: 9 },
  { key: "other", header: "Other", width: 9 },
  { key: "total", header: "Total", width: 9 },
];
const withTotal = (c: { boys: number; girls: number; other: number }): Row => ({
  boys: c.boys,
  girls: c.girls,
  other: c.other,
  total: c.boys + c.girls + c.other,
});

// ---------------- Session-wise students ----------------
async function sessionStudents(q: HubQuery): Promise<HubReport> {
  const session = q.sessionId
    ? await prisma.academicSession.findUnique({
        where: { id: q.sessionId },
        select: { id: true, name: true },
      })
    : await prisma.academicSession.findFirst({
        where: { isActive: true },
        select: { id: true, name: true },
      });
  const columns = [
    { key: "class", header: "Class", width: 18 },
    { key: "section", header: "Section", width: 12 },
    ...GENDER_COLS,
    { key: "share", header: "Share of school %", width: 18 },
  ];
  if (!session)
    return {
      title: "Session-wise students",
      note: "There is no academic session to report on.",
      columns,
      rows: [],
    };

  const enrolled = await prisma.enrollment.findMany({
    where: {
      sessionId: session.id,
      status: "ENROLLED",
      ...(q.classId && { classId: q.classId }),
      student: { status: "ACTIVE", archivedAt: null },
    },
    select: {
      classId: true,
      sectionId: true,
      student: { select: { gender: true } },
    },
    take: 20000,
  });
  const by = tally(
    enrolled,
    (e) => `${e.classId}|${e.sectionId}`,
    (e) => e.student.gender,
  );
  const keys = [...by.keys()].map((k) => k.split("|"));
  const [classes, sections] = await Promise.all([
    prisma.class.findMany({
      where: { id: { in: keys.map((k) => k[0]) } },
      select: { id: true, name: true, level: true },
    }),
    prisma.section.findMany({
      where: { id: { in: keys.map((k) => k[1]) } },
      select: { id: true, name: true },
    }),
  ]);
  const cm = new Map(classes.map((c) => [c.id, c]));
  const sm = new Map(sections.map((s) => [s.id, s.name]));
  const grand = enrolled.length;

  const rows: Row[] = keys
    .map(([classId, sectionId]) => ({
      classId,
      sectionId,
      c: by.get(`${classId}|${sectionId}`)!,
    }))
    .sort(
      (a, b) =>
        (cm.get(a.classId)?.level ?? 0) - (cm.get(b.classId)?.level ?? 0) ||
        (sm.get(a.sectionId) ?? "").localeCompare(sm.get(b.sectionId) ?? ""),
    )
    .map(({ classId, sectionId, c }) => ({
      class: cm.get(classId)?.name ?? "",
      section: sm.get(sectionId) ?? "",
      ...withTotal(c),
      share: share(c.boys + c.girls + c.other, grand),
    }));
  if (rows.length) {
    const sum = (k: string) => rows.reduce((t, r) => t + Number(r[k]), 0);
    rows.push({
      class: "Total",
      section: "",
      boys: sum("boys"),
      girls: sum("girls"),
      other: sum("other"),
      total: sum("total"),
      share: 100,
    });
  }
  return {
    title: `Session-wise students: ${session.name}`,
    columns,
    rows,
    note: "Active students currently enrolled in the session, by class and section.",
  };
}

// ---------------- Admissions ----------------
async function admissions(q: HubQuery): Promise<HubReport> {
  const to = q.to ?? todayUtc();
  const from =
    q.from ?? new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 11, 1));
  const view = q.view ?? "list";
  const students = await prisma.student.findMany({
    where: {
      admissionDate: { gte: from, lte: to },
      ...(q.classId && { enrollments: { some: { classId: q.classId } } }),
    },
    orderBy: [{ admissionDate: "asc" }, { admissionNo: "asc" }],
    take: 10000,
    select: {
      admissionNo: true,
      fullName: true,
      fatherName: true,
      gender: true,
      admissionDate: true,
      status: true,
      enrollments: {
        orderBy: { session: { startDate: "desc" } },
        take: 1,
        select: {
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
  });
  const range = `${iso(from)} to ${iso(to)}`;
  const className = (s: (typeof students)[number]) =>
    s.enrollments[0]?.class.name ?? "Not enrolled";

  if (view === "list") {
    return {
      title: `New admissions ${range}`,
      columns: [
        { key: "no", header: "Admission no", width: 16 },
        { key: "name", header: "Student", width: 26 },
        { key: "father", header: "Father", width: 24 },
        { key: "gender", header: "Gender", width: 10 },
        { key: "class", header: "Class", width: 18 },
        { key: "date", header: "Admitted on", width: 13 },
        { key: "status", header: "Status", width: 12 },
      ],
      rows: students
        .map((s) => ({
          no: s.admissionNo,
          name: s.fullName,
          father: s.fatherName,
          gender: label(s.gender),
          class: s.enrollments[0]
            ? `${s.enrollments[0].class.name} ${s.enrollments[0].section.name}`
            : "Not enrolled",
          date: day(s.admissionDate),
          status: label(s.status),
        }))
        .concat(
          students.length
            ? [
                {
                  no: "Total",
                  name: `${students.length} students`,
                  father: "",
                  gender: "",
                  class: "",
                  date: "",
                  status: "",
                },
              ]
            : [],
        ),
    };
  }
  const by = tally(
    students,
    (s) => (view === "month" ? iso(s.admissionDate).slice(0, 7) : className(s)),
    (s) => s.gender,
  );
  const rows: Row[] = [...by.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, c]) => ({ group: k, ...withTotal(c) }));
  if (rows.length) {
    const sum = (k: string) => rows.reduce((t, r) => t + Number(r[k]), 0);
    rows.push({
      group: "Total",
      boys: sum("boys"),
      girls: sum("girls"),
      other: sum("other"),
      total: sum("total"),
    });
  }
  return {
    title: `New admissions by ${view === "month" ? "month" : "class"} ${range}`,
    columns: [
      { key: "group", header: view === "month" ? "Month" : "Class", width: 20 },
      ...GENDER_COLS,
    ],
    rows,
  };
}

// ---------------- Exam results ----------------
async function examResults(q: HubQuery): Promise<HubReport> {
  if (!q.examId) throw ApiError.badRequest("Choose an exam");
  const exam = await prisma.exam.findUnique({
    where: { id: q.examId },
    select: { name: true, session: { select: { name: true } } },
  });
  if (!exam) throw ApiError.notFound("Exam not found");
  const results = await prisma.examResult.findMany({
    where: { examId: q.examId, ...(q.classId && { classId: q.classId }) },
    select: { studentId: true, classId: true, percentage: true, result: true },
    take: 20000,
  });
  const [students, classes] = await Promise.all([
    prisma.student.findMany({
      where: { id: { in: results.map((r) => r.studentId) } },
      select: { id: true, fullName: true },
    }),
    prisma.class.findMany({
      where: { id: { in: results.map((r) => r.classId) } },
      select: { id: true, name: true, level: true },
    }),
  ]);
  const nm = new Map(students.map((s) => [s.id, s.fullName]));
  const cm = new Map(classes.map((c) => [c.id, c]));
  const list = results.map((r) => ({
    classId: r.classId,
    name: nm.get(r.studentId) ?? "",
    percentage: r.percentage === null ? null : Number(r.percentage),
    result: r.result,
  }));

  const rows: Row[] = examStats(list)
    .sort(
      (a, b) =>
        (cm.get(a.classId)?.level ?? 0) - (cm.get(b.classId)?.level ?? 0),
    )
    .map((s) => ({
      class: cm.get(s.classId)?.name ?? "",
      students: s.students,
      passed: s.passed,
      failed: s.failed,
      passRate: s.passRate,
      average: s.average,
      highest: s.highest,
      top: s.top,
    }));
  if (rows.length) {
    const all = examStats(list.map((r) => ({ ...r, classId: "all" })))[0];
    rows.push({
      class: "All classes",
      students: all.students,
      passed: all.passed,
      failed: all.failed,
      passRate: all.passRate,
      average: all.average,
      highest: all.highest,
      top: all.top,
    });
  }
  return {
    title: `Exam results: ${exam.name} (${exam.session.name})`,
    columns: [
      { key: "class", header: "Class", width: 18 },
      { key: "students", header: "Students", width: 10 },
      { key: "passed", header: "Passed", width: 9 },
      { key: "failed", header: "Failed", width: 9 },
      { key: "passRate", header: "Pass %", width: 9 },
      { key: "average", header: "Average %", width: 11 },
      { key: "highest", header: "Highest %", width: 11 },
      { key: "top", header: "Top student", width: 26 },
    ],
    rows,
    note: "Only published results are counted.",
  };
}

// ---------------- Leave ----------------
async function leaves(q: HubQuery, allowed: Applicant[]): Promise<HubReport> {
  const applicants = (q.applicant ? [q.applicant] : allowed).filter((a) =>
    allowed.includes(a),
  );
  if (applicants.length === 0)
    throw ApiError.forbidden("You cannot see this report");
  const to = q.to ?? todayUtc();
  const from = q.from ?? new Date(to.getTime() - 89 * 86_400_000);
  const list = await prisma.leaveApplication.findMany({
    where: {
      applicantType: { in: applicants },
      startDate: { lte: to },
      endDate: { gte: from },
      ...(q.status && { status: q.status }),
    },
    orderBy: [{ startDate: "asc" }, { applicationNo: "asc" }],
    take: 5000,
    include: {
      student: { select: { fullName: true, admissionNo: true } },
      employee: { select: { fullName: true, employeeNo: true } },
    },
  });
  const rows: Row[] = list.map((r) => ({
    no: r.applicationNo,
    who: r.student?.fullName ?? r.employee?.fullName ?? "",
    ref: r.student?.admissionNo ?? r.employee?.employeeNo ?? "",
    kind: r.applicantType === "STUDENT" ? "Student" : "Staff",
    type: LEAVE_TYPE_LABEL[r.leaveType] ?? label(r.leaveType),
    from: day(r.startDate),
    to: day(r.endDate),
    days: r.days,
    status: label(r.status),
  }));
  if (rows.length)
    rows.push({
      no: "Approved days",
      who: "",
      ref: "",
      kind: "",
      type: "",
      from: "",
      to: "",
      days: list
        .filter((r) => r.status === "APPROVED")
        .reduce((t, r) => t + r.days, 0),
      status: "",
    });
  return {
    title: `Leave applications ${iso(from)} to ${iso(to)}`,
    columns: [
      { key: "no", header: "Application", width: 16 },
      { key: "who", header: "Name", width: 24 },
      { key: "ref", header: "Adm / Emp no", width: 14 },
      { key: "kind", header: "Who", width: 9 },
      { key: "type", header: "Leave type", width: 14 },
      { key: "from", header: "From", width: 12 },
      { key: "to", header: "To", width: 12 },
      { key: "days", header: "Days", width: 7 },
      { key: "status", header: "Status", width: 11 },
    ],
    rows,
  };
}

export function buildHubReport(
  type: HubReportType,
  q: HubQuery,
  allowed: Applicant[],
): Promise<HubReport> {
  switch (type) {
    case "session-students":
      return sessionStudents(q);
    case "admissions":
      return admissions(q);
    case "exam-results":
      return examResults(q);
    case "leaves":
      return leaves(q, allowed);
  }
}

/** Sessions, exams and classes for the report filters. */
export async function hubOptions() {
  const [sessions, exams, classes] = await Promise.all([
    prisma.academicSession.findMany({
      orderBy: { startDate: "desc" },
      select: { id: true, name: true, isActive: true },
    }),
    prisma.exam.findMany({
      orderBy: { startDate: "desc" },
      take: 150,
      select: { id: true, name: true, sessionId: true },
    }),
    prisma.class.findMany({
      where: { isActive: true },
      orderBy: { level: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return { sessions, exams, classes };
}
