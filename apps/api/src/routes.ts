import { Router } from "express";
import { authenticate } from "./middleware/auth";
import { academicsRouter } from "./modules/academics/academics.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { healthRouter } from "./modules/health/health.routes";
import { admissionsRouter } from "./modules/admissions/admissions.routes";
import { enquiriesRouter } from "./modules/enquiries/enquiries.routes";
import { studentsRouter } from "./modules/students/students.routes";
import { promotionRouter } from "./modules/promotion/promotion.routes";
import { transfersRouter } from "./modules/transfers/transfers.routes";
import { feesRouter } from "./modules/fees/fees.routes";
import { reportsRouter } from "./modules/reports/reports.routes";
import { financeRouter } from "./modules/finance/finance.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";
import { attendanceRouter } from "./modules/attendance/attendance.routes";
import { leavesRouter } from "./modules/leaves/leaves.routes";
import { examsRouter, gradingRouter } from "./modules/exams/exams.routes";
import { marksRouter, resultsRouter } from "./modules/exams/marks.routes";
import { reportCardsRouter } from "./modules/exams/reportcards.routes";
import { staffRouter } from "./modules/staff/staff.routes";
import { staffAttendanceRouter } from "./modules/staff/staffattendance.routes";
import { staffLeavesRouter } from "./modules/staff/staffleaves.routes";
import { payrollRouter } from "./modules/payroll/payroll.routes";
import { loansRouter } from "./modules/payroll/loans.routes";
import { payrollReportsRouter } from "./modules/payroll/payroll.reports";
import { timetableRouter } from "./modules/timetable/timetable.routes";
import { homeworkRouter } from "./modules/homework/homework.routes";
import { homeworkPortalRouter } from "./modules/homework/portal.routes";
import { calendarRouter } from "./modules/calendar/calendar.routes";
import { lessonPlanRouter } from "./modules/lessonplans/lessonplan.routes";
import { libraryRouter } from "./modules/library/library.routes";
import { portalRouter } from "./modules/portal/portal.routes";
import { portalAccountsRouter } from "./modules/portal/portal.accounts.routes";
import {
  communicationRouter,
  noticesRouter,
} from "./modules/communication/communication.routes";
import { webhookRouter } from "./modules/communication/webhook.routes";
import { transportRouter } from "./modules/transport/transport.routes";
import { inventoryRouter } from "./modules/inventory/inventory.routes";
import { rolesRouter, usersRouter } from "./modules/users/users.routes";
import {
  auditRouter,
  settingsRouter,
} from "./modules/settings/settings.routes";
import { backupRouter } from "./modules/backup/backup.routes";
import { hubRouter } from "./modules/reports/hub.routes";
import { studentServicesRouter } from "./modules/studentservices/ss.routes";

export const apiRouter = Router();
apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/academics", authenticate, academicsRouter);
apiRouter.use("/enquiries", authenticate, enquiriesRouter);
apiRouter.use("/admissions", authenticate, admissionsRouter);
apiRouter.use("/students", authenticate, studentsRouter);
apiRouter.use("/promotion", authenticate, promotionRouter);
apiRouter.use("/transfers", authenticate, transfersRouter);
apiRouter.use("/fees", authenticate, feesRouter);
apiRouter.use("/reports/run", authenticate, hubRouter);
apiRouter.use("/reports", authenticate, reportsRouter);
apiRouter.use("/finance", authenticate, financeRouter);
apiRouter.use("/dashboard", authenticate, dashboardRouter);
apiRouter.use("/attendance", authenticate, attendanceRouter);
apiRouter.use("/leaves", authenticate, leavesRouter);
apiRouter.use("/grading", authenticate, gradingRouter);
apiRouter.use("/exams", authenticate, examsRouter);
apiRouter.use("/marks", authenticate, marksRouter);
apiRouter.use("/results", authenticate, resultsRouter);
apiRouter.use("/report-cards", authenticate, reportCardsRouter);
apiRouter.use("/staff", authenticate, staffRouter);
apiRouter.use("/staff-attendance", authenticate, staffAttendanceRouter);
apiRouter.use("/staff-leaves", authenticate, staffLeavesRouter);
apiRouter.use("/payroll", authenticate, payrollRouter);
apiRouter.use("/staff-loans", authenticate, loansRouter);
apiRouter.use("/payroll-reports", authenticate, payrollReportsRouter);
apiRouter.use("/timetable", authenticate, timetableRouter);
apiRouter.use("/homework", authenticate, homeworkRouter);
apiRouter.use("/homework-portal", authenticate, homeworkPortalRouter);
apiRouter.use("/lesson-plans", authenticate, lessonPlanRouter);
apiRouter.use("/calendar", authenticate, calendarRouter);
apiRouter.use("/library", authenticate, libraryRouter);
apiRouter.use("/portal", authenticate, portalRouter);
apiRouter.use("/portal-accounts", authenticate, portalAccountsRouter);
apiRouter.use("/communication", authenticate, communicationRouter);
apiRouter.use("/notices", authenticate, noticesRouter);
apiRouter.use("/webhooks", webhookRouter);
apiRouter.use("/transport", authenticate, transportRouter);
apiRouter.use("/inventory", authenticate, inventoryRouter);
apiRouter.use("/users", authenticate, usersRouter);
apiRouter.use("/roles", authenticate, rolesRouter);
apiRouter.use("/settings", authenticate, settingsRouter);
apiRouter.use("/audit", authenticate, auditRouter);
apiRouter.use("/backup", authenticate, backupRouter);
apiRouter.use("/student-services", authenticate, studentServicesRouter);

// Later phases: register each new module here, e.g.
// apiRouter.use('/students', authenticate, studentsRouter);
