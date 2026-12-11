import { Router } from "express";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import {
  CalendarEventInput,
  eventSchema,
  eventUpdateSchema,
  listEventSchema,
  ListEventQuery,
} from "./calendar.schema";
import {
  createEvent,
  deleteEvent,
  listEvents,
  updateEvent,
} from "./calendar.service";

export const calendarRouter = Router();

calendarRouter.get(
  "/",
  authorize("calendar", "VIEW"),
  validate(listEventSchema, "query"),
  h(async (req, res) =>
    ok(res, await listEvents(req.user!, req.query as unknown as ListEventQuery)),
  ),
);

calendarRouter.post(
  "/",
  authorize("calendar", "CREATE"),
  validate(eventSchema),
  h(async (req, res) => {
    const r = await createEvent(req.user!, req.body as CalendarEventInput);
    await writeAudit(req, {
      action: "CALENDAR_EVENT_CREATED",
      entity: "calendar_events",
      entityId: r.id,
      newValues: {
        title: req.body.title,
        type: req.body.type,
        startDate: req.body.startDate,
        endDate: req.body.endDate,
      },
    });
    ok(res, r, 201);
  }),
);

calendarRouter.put(
  "/:id",
  authorize("calendar", "EDIT"),
  validate(idParam, "params"),
  validate(eventUpdateSchema),
  h(async (req, res) => {
    const r = await updateEvent(req.user!, req.params.id, req.body);
    await writeAudit(req, {
      action: "CALENDAR_EVENT_UPDATED",
      entity: "calendar_events",
      entityId: r.id,
      oldValues: r.before,
      newValues: {
        title: req.body.title,
        type: req.body.type,
        startDate: req.body.startDate,
        endDate: req.body.endDate,
        isPublished: req.body.isPublished,
      },
    });
    ok(res, { id: r.id });
  }),
);

calendarRouter.delete(
  "/:id",
  authorize("calendar", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await deleteEvent(req.user!, req.params.id);
    await writeAudit(req, {
      action: "CALENDAR_EVENT_DELETED",
      entity: "calendar_events",
      entityId: r.id,
      oldValues: { title: r.title },
    });
    ok(res, { id: r.id });
  }),
);
