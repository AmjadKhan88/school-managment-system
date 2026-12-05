import { z } from "zod";
import { optDate, optEnum, optId } from "../../utils/zodHelpers";

export const HUB_REPORTS = [
  "session-students",
  "admissions",
  "exam-results",
  "leaves",
] as const;
export type HubReportType = (typeof HUB_REPORTS)[number];

/** The permission module a person must also be able to view to open each report. */
export const NEEDS: Record<HubReportType, string> = {
  "session-students": "students",
  admissions: "students",
  "exam-results": "results",
  leaves: "leaves",
};

export const typeParam = z.object({ type: z.enum(HUB_REPORTS) });
export const hubQuery = z.object({
  sessionId: optId,
  classId: optId,
  examId: optId,
  from: optDate,
  to: optDate,
  view: optEnum(["list", "month", "class"] as const),
  applicant: optEnum(["STUDENT", "EMPLOYEE"] as const),
  status: optEnum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const),
  format: optEnum(["xlsx", "csv"] as const),
});
export type HubQuery = z.infer<typeof hubQuery>;
