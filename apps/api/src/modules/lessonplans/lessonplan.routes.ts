import { Router } from "express";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { ok } from "../../utils/respond";
import { idParam } from "../academics/academics.schema";
import {
  listPlanSchema,
  ListPlanQuery,
  planSchema,
  PlanInput,
  planUpdateSchema,
  PlanUpdate,
  reviewSchema,
  ReviewInput,
  sessionQuerySchema,
} from "./lessonplan.schema";
import {
  createPlan,
  deletePlan,
  listPlans,
  options,
  planDetail,
  reviewPlan,
  submitPlan,
  updatePlan,
} from "./lessonplan.service";

export const lessonPlanRouter = Router();

lessonPlanRouter.get(
  "/options",
  authorize("lesson_plans", "VIEW"),
  validate(sessionQuerySchema, "query"),
  h(async (req, res) =>
    ok(
      res,
      await options(
        req.user!,
        (req.query as unknown as { sessionId: string }).sessionId,
      ),
    ),
  ),
);

lessonPlanRouter.get(
  "/",
  authorize("lesson_plans", "VIEW"),
  validate(listPlanSchema, "query"),
  h(async (req, res) =>
    ok(res, await listPlans(req.user!, req.query as unknown as ListPlanQuery)),
  ),
);

lessonPlanRouter.post(
  "/",
  authorize("lesson_plans", "CREATE"),
  validate(planSchema),
  h(async (req, res) => {
    const input = req.body as PlanInput;
    const r = await createPlan(req.user!, input);
    await writeAudit(req, {
      action: "LESSON_PLAN_CREATED",
      entity: "lesson_plans",
      entityId: r.id,
      newValues: {
        planNo: r.planNo,
        title: input.title,
        sectionId: input.sectionId,
        subjectId: input.subjectId,
        weekStart: input.weekStart,
      },
    });
    ok(res, r, 201);
  }),
);

lessonPlanRouter.get(
  "/:id",
  authorize("lesson_plans", "VIEW"),
  validate(idParam, "params"),
  h(async (req, res) => ok(res, await planDetail(req.user!, req.params.id))),
);

lessonPlanRouter.put(
  "/:id",
  authorize("lesson_plans", "EDIT"),
  validate(idParam, "params"),
  validate(planUpdateSchema),
  h(async (req, res) => {
    const r = await updatePlan(
      req.user!,
      req.params.id,
      req.body as PlanUpdate,
    );
    await writeAudit(req, {
      action: "LESSON_PLAN_UPDATED",
      entity: "lesson_plans",
      entityId: r.id,
      newValues: {
        title: req.body.title,
        weekStart: req.body.weekStart,
        lessons: (req.body as PlanUpdate).items.length,
      },
    });
    ok(res, r);
  }),
);

lessonPlanRouter.post(
  "/:id/submit",
  authorize("lesson_plans", "EDIT"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await submitPlan(req.user!, req.params.id);
    await writeAudit(req, {
      action: "LESSON_PLAN_SUBMITTED",
      entity: "lesson_plans",
      entityId: r.id,
    });
    ok(res, r);
  }),
);

lessonPlanRouter.post(
  "/:id/review",
  authorize("lesson_plans", "APPROVE"),
  validate(idParam, "params"),
  validate(reviewSchema),
  h(async (req, res) => {
    const input = req.body as ReviewInput;
    const r = await reviewPlan(req.user!, req.params.id, input);
    await writeAudit(req, {
      action:
        input.decision === "APPROVED"
          ? "LESSON_PLAN_APPROVED"
          : "LESSON_PLAN_RETURNED",
      entity: "lesson_plans",
      entityId: r.id,
      newValues: { decision: input.decision, note: input.note },
    });
    ok(res, r);
  }),
);

lessonPlanRouter.delete(
  "/:id",
  authorize("lesson_plans", "DELETE"),
  validate(idParam, "params"),
  h(async (req, res) => {
    const r = await deletePlan(req.user!, req.params.id);
    await writeAudit(req, {
      action: "LESSON_PLAN_DELETED",
      entity: "lesson_plans",
      entityId: r.id,
    });
    ok(res, r);
  }),
);
