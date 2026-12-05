import { NextFunction, Request, Response, Router } from "express";
import { authorize } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { ApiError } from "../../utils/ApiError";
import { writeAudit } from "../../utils/audit";
import { asyncHandler as h } from "../../utils/asyncHandler";
import { sendXlsx } from "../../utils/excel";
import { ok } from "../../utils/respond";
import { toCsv } from "./hub.calc";
import {
  hubQuery,
  HubQuery,
  HubReportType,
  NEEDS,
  typeParam,
} from "./hub.schema";
import { buildHubReport, hubOptions } from "./hub.service";

/** Mounted at /reports/run */
export const hubRouter = Router();

// Opening a report also needs permission to see the data behind it.
const needsModule = (req: Request, _res: Response, next: NextFunction) => {
  const module = NEEDS[req.params.type as HubReportType];
  next(
    req.user!.permissions.has(`${module}:VIEW`)
      ? undefined
      : ApiError.forbidden("You do not have access to the data in this report"),
  );
};
const applicants = (req: Request) => {
  const p = req.user!.permissions;
  return [
    ...(p.has("leaves:VIEW") ? (["STUDENT"] as const) : []),
    ...(p.has("leaves:VIEW") && p.has("staff:VIEW")
      ? (["EMPLOYEE"] as const)
      : []),
  ];
};

hubRouter.get(
  "/options",
  authorize("reports", "VIEW"),
  h(async (_req, res) => ok(res, await hubOptions())),
);

hubRouter.get(
  "/:type",
  authorize("reports", "VIEW"),
  validate(typeParam, "params"),
  validate(hubQuery, "query"),
  needsModule,
  h(async (req, res) =>
    ok(
      res,
      await buildHubReport(
        req.params.type as HubReportType,
        req.query as unknown as HubQuery,
        [...applicants(req)],
      ),
    ),
  ),
);

hubRouter.get(
  "/:type/export",
  authorize("reports", "EXPORT"),
  validate(typeParam, "params"),
  validate(hubQuery, "query"),
  needsModule,
  h(async (req, res) => {
    const type = req.params.type as HubReportType;
    const q = req.query as unknown as HubQuery;
    const r = await buildHubReport(type, q, [...applicants(req)]);
    const csv = q.format === "csv";
    await writeAudit(req, {
      action: "REPORT_EXPORTED",
      entity: `report_${type}`,
      newValues: { rows: r.rows.length, format: csv ? "csv" : "xlsx" },
    });
    const name = `${type}-${new Date().toISOString().slice(0, 10)}`;
    if (csv) {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${name}.csv"`,
      );
      res.send(`\uFEFF${toCsv(r.columns, r.rows)}`);
      return;
    }
    await sendXlsx(
      res,
      name,
      r.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31),
      r.columns.map((c) => ({
        header: c.header,
        key: c.key,
        width: c.width ?? 12,
        money: c.kind === "money",
      })),
      r.rows,
    );
  }),
);
