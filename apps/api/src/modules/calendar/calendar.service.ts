import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { spanDays } from "./calendar.calc";
import type {
  CalendarEventInput,
  ListEventQuery,
} from "./calendar.schema";

type User = { id: string; schoolId: string; permissions: Set<string> };

const include = {
  class: { select: { id: true, name: true } },
  section: { select: { id: true, name: true } },
};
type EventRow = Prisma.CalendarEventGetPayload<{ include: typeof include }>;

const shaped = (e: EventRow) => ({
  id: e.id,
  sessionId: e.sessionId,
  title: e.title,
  description: e.description,
  type: e.type,
  startDate: e.startDate,
  endDate: e.endDate,
  allDay: e.allDay,
  startTime: e.startTime,
  endTime: e.endTime,
  location: e.location,
  audience: e.audience,
  class: e.class,
  section: e.section,
  isPublished: e.isPublished,
  durationDays: spanDays(e.startDate, e.endDate),
  createdAt: e.createdAt,
});

const sessionOf = (schoolId: string, id: string) =>
  prisma.academicSession.findFirst({
    where: { id, schoolId },
    select: { id: true, name: true, startDate: true, endDate: true },
  });

/**
 * A whole-school event has no class; a class event has a class; a section event has
 * both, with the class always derived from the section so the two can never disagree.
 */
async function resolveTarget(
  input: Pick<CalendarEventInput, "audience" | "classId" | "sectionId">,
) {
  if (input.audience === "SCHOOL")
    return { classId: null as string | null, sectionId: null as string | null };
  if (input.audience === "CLASS") {
    const found = await prisma.class.findUnique({
      where: { id: input.classId! },
      select: { id: true },
    });
    if (!found) throw ApiError.badRequest("Choose a class");
    return { classId: found.id, sectionId: null as string | null };
  }
  const section = await prisma.section.findUnique({
    where: { id: input.sectionId! },
    select: { id: true, classId: true },
  });
  if (!section) throw ApiError.badRequest("Choose a section");
  if (input.classId && input.classId !== section.classId)
    throw ApiError.badRequest("That section does not belong to the chosen class");
  return { classId: section.classId, sectionId: section.id };
}

function normaliseTimes(input: CalendarEventInput | Omit<CalendarEventInput, "sessionId">) {
  return input.allDay
    ? { startTime: null, endTime: null }
    : { startTime: input.startTime, endTime: input.endTime };
}

export async function listEvents(user: User, q: ListEventQuery) {
  const session = q.sessionId
    ? await sessionOf(user.schoolId, q.sessionId)
    : await prisma.academicSession.findFirst({
        where: { schoolId: user.schoolId, isActive: true },
        select: { id: true, name: true, startDate: true, endDate: true },
      });
  if (!session) {
    if (q.sessionId) throw ApiError.notFound("Academic session not found");
    return { session: null, from: null, to: null, items: [] };
  }

  const from = q.from ?? session.startDate;
  const to = q.to ?? session.endDate;
  const canSeeDrafts = user.permissions.has("calendar:EDIT");
  const where: Prisma.CalendarEventWhereInput = {
    schoolId: user.schoolId,
    sessionId: session.id,
    startDate: { lte: to },
    endDate: { gte: from },
    ...(q.type && { type: q.type }),
    ...(q.audience && { audience: q.audience }),
    ...(q.classId && { classId: q.classId }),
    ...(!canSeeDrafts && { isPublished: true }),
    ...(q.q && {
      OR: [
        { title: { contains: q.q, mode: "insensitive" } },
        { description: { contains: q.q, mode: "insensitive" } },
        { location: { contains: q.q, mode: "insensitive" } },
      ],
    }),
  };
  const rows = await prisma.calendarEvent.findMany({
    where,
    include,
    orderBy: [{ startDate: "asc" }, { startTime: "asc" }, { title: "asc" }],
    take: 400,
  });
  return { session, from, to, items: rows.map(shaped) };
}

export async function createEvent(user: User, input: CalendarEventInput) {
  const session = await sessionOf(user.schoolId, input.sessionId);
  if (!session) throw ApiError.notFound("Academic session not found");
  const target = await resolveTarget(input);
  const times = normaliseTimes(input);
  const row = await prisma.calendarEvent.create({
    data: {
      schoolId: user.schoolId,
      sessionId: session.id,
      title: input.title,
      description: input.description,
      type: input.type,
      startDate: input.startDate,
      endDate: input.endDate,
      allDay: input.allDay,
      ...times,
      location: input.location,
      audience: input.audience,
      ...target,
      isPublished: input.isPublished,
      createdById: user.id,
    },
    select: { id: true },
  });
  return row;
}

export async function updateEvent(
  user: User,
  id: string,
  input: Omit<CalendarEventInput, "sessionId">,
) {
  const event = await prisma.calendarEvent.findFirst({
    where: { id, schoolId: user.schoolId },
    select: { id: true, sessionId: true, title: true, startDate: true, endDate: true },
  });
  if (!event) throw ApiError.notFound("Calendar event not found");
  const target = await resolveTarget(input);
  const times = normaliseTimes(input);
  await prisma.calendarEvent.update({
    where: { id: event.id },
    data: {
      title: input.title,
      description: input.description,
      type: input.type,
      startDate: input.startDate,
      endDate: input.endDate,
      allDay: input.allDay,
      ...times,
      location: input.location,
      audience: input.audience,
      ...target,
      isPublished: input.isPublished,
    },
  });
  return { id: event.id, before: event };
}

export async function deleteEvent(user: User, id: string) {
  const event = await prisma.calendarEvent.findFirst({
    where: { id, schoolId: user.schoolId },
    select: { id: true, title: true, sessionId: true },
  });
  if (!event) throw ApiError.notFound("Calendar event not found");
  await prisma.calendarEvent.delete({ where: { id: event.id } });
  return { id: event.id, title: event.title };
}
