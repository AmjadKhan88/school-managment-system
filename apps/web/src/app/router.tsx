import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { ALL_NAV_ITEMS } from "@/config/navigation";
import DashboardPage from "@/pages/DashboardPage";
import LoginPage from "@/pages/LoginPage";
import ModulePage from "@/pages/ModulePage";
import NotFoundPage from "@/pages/NotFoundPage";
import ReportsPage from "@/pages/ReportsPage";
import {
  ClassesPage,
  SectionsPage,
  SessionsPage,
  SubjectsPage,
} from "@/features/academics/pages";
import { ProtectedRoute } from "./ProtectedRoute";
import ClassSubjectsPage from "@/features/academics/ClassSubjectsPage";
import EnquiriesPage from "@/features/students/EnquiriesPage";
import AdmissionPage from "@/features/students/AdmissionPage";
import StudentsPage from "@/features/students/StudentsPage";
import StudentProfilePage from "@/features/students/StudentProfilePage";
import PromotionPage from "@/features/students/PromotionPage";
import PassedOutPage from "@/features/students/PassedOutPage";
import TransferPage from "@/features/students/TransferPage";
import CategoriesPage from "@/features/fees/CategoriesPage";
import FeeStructurePage from "@/features/fees/FeeStructurePage";
import AssignmentsPage from "@/features/fees/AssignmentsPage";
import GeneratePage from "@/features/fees/GeneratePage";
import VouchersPage from "@/features/fees/VouchersPage";
import DiscountsPage from "@/features/fees/DiscountsPage";
import CollectionPage from "@/features/fees/CollectionPage";
import PaymentsPage from "@/features/fees/PaymentsPage";
import DefaultersPage from "@/features/fees/DefaultersPage";
import ClassSummaryPage from "@/features/fees/ClassSummaryPage";
import AdjustmentsPage from "@/features/fees/AdjustmentsPage";
import RefundsPage from "@/features/fees/RefundsPage";
import DayWisePage from "@/features/fees/DayWisePage";
import ExpenseCategoriesPage from "@/features/finance/ExpenseCategoriesPage";
import ExpensesPage from "@/features/finance/ExpensesPage";
import IncomePage from "@/features/finance/IncomePage";
import CashBookPage from "@/features/finance/CashBookPage";
import IncomeVsExpensePage from "@/features/finance/IncomeVsExpensePage";
import ExpenseReportPage from "@/features/finance/ExpenseReportPage";
import AttendancePage from "@/features/attendance/AttendancePage";
import AttendanceReportsPage from "@/features/attendance/AttendanceReportsPage";
import LeavesPage from "@/features/attendance/LeavesPage";
import GradingPage from "@/features/exams/GradingPage";
import ExamsPage from "@/features/exams/ExamsPage";
import ExamSchedulePage from "@/features/exams/ExamSchedulePage";
import MarksEntryPage from "@/features/exams/MarksEntryPage";
import ClassResultsPage from "@/features/exams/ClassResultsPage";
import ReportCardsPage from "@/features/exams/ReportCardsPage";
import ReportCardPrintPage from "@/features/exams/ReportCardPrintPage";
import StaffPage from "@/features/staff/StaffPage";
import EmployeeProfilePage from "@/features/staff/EmployeeProfilePage";
import DesignationsPage from "@/features/staff/DesignationsPage";
import DepartmentsPage from "@/features/staff/DepartmentsPage";
import {
  ClassTeacherPage,
  TeacherAssignmentPage,
} from "@/features/staff/AssignmentPages";
import PasswordPage from "@/pages/PasswordPage";
import StaffAttendancePage from "@/features/staff/StaffAttendancePage";
import StaffLeavesPage from "@/features/staff/StaffLeavesPage";
import SalaryStructurePage from "@/features/payroll/SalaryStructurePage";
import SalaryManagementPage from "@/features/payroll/SalaryManagementPage";
import MonthlyPayrollPage from "@/features/payroll/MonthlyPayrollPage";
import SalaryPaymentsPage from "@/features/payroll/SalaryPaymentsPage";
import SalarySlipsPage from "@/features/payroll/SalarySlipsPage";
import SalarySlipPrintPage from "@/features/payroll/SalarySlipPrintPage";
import LoansPage from "@/features/payroll/LoansPage";
import PayrollReportsPage from "@/features/payroll/PayrollReportsPage";
import TimetablePage from "@/features/timetable/TimetablePage";
import TimetablePrintPage from "@/features/timetable/TimetablePrintPage";
import HomeworkPage from "@/features/homework/HomeworkPage";
import HomeworkDetailPage from "@/features/homework/HomeworkDetailPage";
import PortalHomeworkPage from "@/features/homework/PortalHomeworkPage";
import AcademicCalendarPage from "@/features/calendar/AcademicCalendarPage";
import LessonPlansPage from "@/features/lessonplans/LessonPlansPage";
import LessonPlanDetailPage from "@/features/lessonplans/LessonPlanDetailPage";
import BooksPage from "@/features/library/BooksPage";
import LibraryCategoriesPage from "@/features/library/CategoriesPage";
import InventoryPage from "@/features/library/InventoryPage";
import IssuePage from "@/features/library/IssuePage";
import ReturnPage from "@/features/library/ReturnPage";
import OverduePage from "@/features/library/OverduePage";
import FinesPage from "@/features/library/FinesPage";
import LibraryReportsPage from "@/features/library/LibraryReportsPage";
import { PortalLayout } from "@/features/portal/PortalLayout";
import PortalHome from "@/features/portal/PortalHome";
import PortalAttendance from "@/features/portal/PortalAttendance";
import PortalFees from "@/features/portal/PortalFees";
import PortalResults, {
  PortalReportCard,
} from "@/features/portal/PortalResults";
import PortalTimetable from "@/features/portal/PortalTimetable";
import PortalLeaves from "@/features/portal/PortalLeaves";
import PortalLibrary from "@/features/portal/PortalLibrary";
import PortalProfile from "@/features/portal/PortalProfile";
import NoticeBoardPage from "@/features/communication/NoticeBoardPage";
import StaffNoticesPage from "@/features/communication/StaffNoticesPage";
import PortalNotices from "@/features/portal/PortalNotices";
import ComposePage from "@/features/communication/ComposePage";
import HistoryPage from "@/features/communication/HistoryPage";
import TemplatesPage from "@/features/communication/TemplatesPage";
import VehiclesPage from "@/features/transport/VehiclesPage";
import DriversPage from "@/features/transport/DriversPage";
import RoutesPage from "@/features/transport/RoutesPage";
import StopsPage from "@/features/transport/StopsPage";
import TransportFeesPage from "@/features/transport/TransportFeesPage";
import TransportAssignmentsPage from "@/features/transport/AssignmentsPage";
import TransportAttendancePage from "@/features/transport/TransportAttendancePage";
import TransportReportsPage from "@/features/transport/TransportReportsPage";
import InventoryItemsPage from "@/features/inventory/ItemsPage";
import InventoryCategoriesPage from "@/features/inventory/CategoriesPage";
import SuppliersPage from "@/features/inventory/SuppliersPage";
import PurchasesPage from "@/features/inventory/PurchasesPage";
import IssuancePage from "@/features/inventory/IssuancePage";
import InventoryAdjustmentsPage from "@/features/inventory/AdjustmentsPage";
import LowStockPage from "@/features/inventory/LowStockPage";
import InventoryReportsPage from "@/features/inventory/InventoryReportsPage";
import UsersPage from "@/features/admin/UsersPage";
import RolesPage from "@/features/admin/RolesPage";
import SchoolProfilePage from "@/features/admin/SchoolProfilePage";
import BranchesPage from "@/features/admin/BranchesPage";
import {
  AcademicSettingsPage,
  FeeSettingsPage,
  SystemSettingsPage,
} from "@/features/admin/SettingsPages";
import NotificationSettingsPage from "@/features/admin/NotificationSettingsPage";
import AuditLogsPage from "@/features/admin/AuditLogsPage";
import BackupPage from "@/features/admin/BackupPage";
import ReportViewPage from "@/features/reports/ReportViewPage";
import IdCardsPage from "@/features/studentservices/IdCardsPage";
import IdCardPrintPage from "@/features/studentservices/IdCardPrintPage";
import DocumentsPage from "@/features/studentservices/DocumentsPage";
import CertificatesPage from "@/features/studentservices/CertificatesPage";
import CertificatePrintPage from "@/features/studentservices/CertificatePrintPage";
import AlumniPage from "@/features/studentservices/AlumniPage";

// Routes already implemented; every other nav item falls back to ModulePage.
const implemented = new Set([
  "/dashboard",
  "/reports",
  "/academics/sessions",
  "/academics/classes",
  "/academics/sections",
  "/academics/subjects",
  "/academics/class-subjects",
  "/students/enquiries",
  "/students/new-admission",
  "/students/all",
  "/students/profile",
  "/students/promotion",
  "/students/archive",
  "/students/transfer",
  "/fees/categories",
  "/fees/structure",
  "/fees/class-setup",
  "/fees/assignments",
  "/fees/generate",
  "/fees/vouchers",
  "/fees/discounts",
  "/fees/scholarships",
  "/fees/collection",
  "/fees/quick-collect",
  "/fees/payments",
  "/fees/defaulters",
  "/fees/adjustments",
  "/fees/refunds",
  "/finance/expenses",
  "/finance/expense-categories",
  "/finance/income",
  "/finance/other-income",
  "/finance/cash-book",
  "/finance/bank",
  "/finance/income-vs-expense",
  "/attendance/students",
  "/attendance/reports",
  "/attendance/monthly",
  "/attendance/late",
  "/attendance/leaves",
  "/academics/grading",
  "/academics/exams",
  "/academics/exam-schedule",
  "/academics/marks",
  "/academics/results",
  "/academics/report-cards",
  "/staff/members",
  "/staff/teachers",
  "/staff/designations",
  "/staff/departments",
  "/academics/class-teachers",
  "/academics/teacher-assignments",
  "/account/password",
  "/attendance/teachers",
  "/attendance/staff",
  "/staff/attendance",
  "/staff/leaves",
  "/staff/salary-structure",
  "/staff/salary-management",
  "/staff/payroll",
  "/staff/salary-payments",
  "/staff/salary-slips",
  "/staff/advances",
  "/staff/loans",
  "/staff/payroll-reports",
  "/academics/timetable",
  "/academics/homework",
  "/academics/lesson-plans",
  "/academics/calendar",
  "/library/books",
  "/library/categories",
  "/library/inventory",
  "/library/issue",
  "/library/return",
  "/library/overdue",
  "/library/fines",
  "/library/reports",
  "/communication/notices",
  "/communication/circulars",
  "/communication/announcements",
  "/notice-board",
  "/communication/sms",
  "/communication/whatsapp",
  "/communication/email",
  "/communication/parents",
  "/communication/history",
  "/communication/templates",
  "/fees/reminders",
  "/transport/vehicles",
  "/transport/drivers",
  "/transport/routes",
  "/transport/stops",
  "/transport/assignments",
  "/transport/fees",
  "/transport/attendance",
  "/transport/reports",
  "/inventory/items",
  "/inventory/categories",
  "/inventory/suppliers",
  "/inventory/purchases",
  "/inventory/issuance",
  "/inventory/adjustments",
  "/inventory/low-stock",
  "/inventory/reports",
  "/admin/users",
  "/admin/roles",
  "/admin/school",
  "/admin/branches",
  "/admin/settings",
  "/admin/academic-settings",
  "/admin/fee-settings",
  "/admin/notification-settings",
  "/admin/audit",
  "/admin/backup",
  "/students/id-cards",
  "/students/documents",
  "/students/certificates",
  "/students/alumni",
]);

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: "dashboard", element: <DashboardPage /> },
          { path: "reports", element: <ReportsPage /> },
          { path: "reports/:slug", element: <ModulePage /> },
          { path: "academics/sessions", element: <SessionsPage /> },
          { path: "academics/classes", element: <ClassesPage /> },
          { path: "academics/sections", element: <SectionsPage /> },
          { path: "academics/subjects", element: <SubjectsPage /> },
          { path: "academics/class-subjects", element: <ClassSubjectsPage /> },
          { path: "students/enquiries", element: <EnquiriesPage /> },
          { path: "students/new-admission", element: <AdmissionPage /> },
          { path: "students/all", element: <StudentsPage /> },
          { path: "students/view/:id", element: <StudentProfilePage /> },
          {
            path: "students/profile",
            element: <Navigate to="/students/all" replace />,
          },
          { path: "students/promotion", element: <PromotionPage /> },
          { path: "students/archive", element: <PassedOutPage /> },
          { path: "students/transfer", element: <TransferPage /> },
          { path: "fees/categories", element: <CategoriesPage /> },
          { path: "fees/structure", element: <FeeStructurePage /> },
          { path: "fees/class-setup", element: <FeeStructurePage /> },
          { path: "fees/assignments", element: <AssignmentsPage /> },
          { path: "fees/generate", element: <GeneratePage /> },
          { path: "fees/vouchers", element: <VouchersPage /> },
          {
            path: "fees/discounts",
            element: <DiscountsPage kind="DISCOUNT" />,
          },
          {
            path: "fees/scholarships",
            element: <DiscountsPage kind="SCHOLARSHIP" />,
          },
          { path: "fees/collection", element: <CollectionPage /> },
          { path: "fees/quick-collect", element: <CollectionPage quick /> },
          { path: "fees/payments", element: <PaymentsPage /> },
          { path: "fees/defaulters", element: <DefaultersPage /> },
          { path: "reports/class-fee-summary", element: <ClassSummaryPage /> },
          { path: "fees/adjustments", element: <AdjustmentsPage /> },
          { path: "fees/refunds", element: <RefundsPage /> },
          { path: "finance/expenses", element: <ExpensesPage /> },
          {
            path: "finance/expense-categories",
            element: <ExpenseCategoriesPage />,
          },
          { path: "finance/income", element: <IncomePage /> },
          { path: "finance/other-income", element: <IncomePage /> },
          { path: "finance/cash-book", element: <CashBookPage /> },
          {
            path: "finance/bank",
            element: (
              <CashBookPage
                title="Bank Transactions"
                subtitle="Receipts and payments by bank transfer, JazzCash, EasyPaisa, cheque and other non-cash methods."
                lockedAccount="NON_CASH"
              />
            ),
          },
          {
            path: "finance/income-vs-expense",
            element: <IncomeVsExpensePage />,
          },
          { path: "reports/expenses", element: <ExpenseReportPage /> },
          { path: "attendance/students", element: <AttendancePage /> },
          {
            path: "attendance/reports",
            element: <AttendanceReportsPage key="daily" initial="daily" />,
          },
          {
            path: "attendance/monthly",
            element: <AttendanceReportsPage key="monthly" initial="monthly" />,
          },
          {
            path: "attendance/late",
            element: <AttendanceReportsPage key="late" initial="late" />,
          },
          { path: "attendance/leaves", element: <LeavesPage /> },
          { path: "academics/grading", element: <GradingPage /> },
          { path: "academics/exams", element: <ExamsPage /> },
          { path: "academics/exam-schedule", element: <ExamSchedulePage /> },
          { path: "academics/marks", element: <MarksEntryPage /> },
          { path: "academics/results", element: <ClassResultsPage /> },
          { path: "academics/report-cards", element: <ReportCardsPage /> },
          { path: "staff/members", element: <StaffPage key="all" /> },
          {
            path: "staff/teachers",
            element: <StaffPage key="teachers" teachersOnly />,
          },
          { path: "staff/view/:id", element: <EmployeeProfilePage /> },
          { path: "staff/designations", element: <DesignationsPage /> },
          { path: "staff/departments", element: <DepartmentsPage /> },
          { path: "academics/class-teachers", element: <ClassTeacherPage /> },
          {
            path: "academics/teacher-assignments",
            element: <TeacherAssignmentPage />,
          },
          { path: "account/password", element: <PasswordPage /> },
          {
            path: "attendance/teachers",
            element: <StaffAttendancePage key="teachers" group="teachers" />,
          },
          {
            path: "attendance/staff",
            element: <StaffAttendancePage key="staff" group="staff" />,
          },
          {
            path: "staff/attendance",
            element: <StaffAttendancePage key="staff2" group="staff" />,
          },
          { path: "staff/leaves", element: <StaffLeavesPage /> },
          { path: "staff/salary-structure", element: <SalaryStructurePage /> },
          {
            path: "staff/salary-management",
            element: <SalaryManagementPage />,
          },
          { path: "staff/payroll", element: <MonthlyPayrollPage /> },
          { path: "staff/salary-payments", element: <SalaryPaymentsPage /> },
          { path: "staff/salary-slips", element: <SalarySlipsPage /> },
          {
            path: "staff/advances",
            element: <LoansPage key="advance" type="ADVANCE" />,
          },
          {
            path: "staff/loans",
            element: <LoansPage key="loan" type="LOAN" />,
          },
          { path: "staff/payroll-reports", element: <PayrollReportsPage /> },
          { path: "academics/timetable", element: <TimetablePage /> },
          { path: "academics/homework", element: <HomeworkPage /> },
          { path: "academics/homework/:id", element: <HomeworkDetailPage /> },
          { path: "academics/lesson-plans", element: <LessonPlansPage /> },
          {
            path: "academics/lesson-plans/:id",
            element: <LessonPlanDetailPage />,
          },
          { path: "academics/calendar", element: <AcademicCalendarPage /> },
          { path: "library/books", element: <BooksPage /> },
          { path: "library/categories", element: <LibraryCategoriesPage /> },
          { path: "library/inventory", element: <InventoryPage /> },
          { path: "library/issue", element: <IssuePage /> },
          { path: "library/return", element: <ReturnPage /> },
          { path: "library/overdue", element: <OverduePage /> },
          { path: "library/fines", element: <FinesPage /> },
          { path: "library/reports", element: <LibraryReportsPage /> },
          { path: "notice-board", element: <StaffNoticesPage /> },
          {
            path: "communication/notices",
            element: <NoticeBoardPage kind="NOTICE" />,
          },
          {
            path: "communication/circulars",
            element: <NoticeBoardPage kind="CIRCULAR" />,
          },
          {
            path: "communication/announcements",
            element: <NoticeBoardPage kind="ANNOUNCEMENT" />,
          },
          {
            path: "communication/whatsapp",
            element: (
              <ComposePage
                title="WhatsApp Notifications"
                subtitle="Send WhatsApp messages to parents or staff."
                channel="WHATSAPP"
              />
            ),
          },
          {
            path: "communication/sms",
            element: (
              <ComposePage
                title="SMS Notifications"
                subtitle="Send text messages to parents or staff."
                channel="SMS"
              />
            ),
          },
          {
            path: "communication/email",
            element: (
              <ComposePage
                title="Email Notifications"
                subtitle="Send emails to parents or staff."
                channel="EMAIL"
              />
            ),
          },
          {
            path: "communication/parents",
            element: (
              <ComposePage
                title="Parent Communication"
                subtitle="Message the parents of the whole school or of one class."
                audience="PARENTS_CLASS"
              />
            ),
          },
          { path: "communication/history", element: <HistoryPage /> },
          { path: "communication/templates", element: <TemplatesPage /> },
          {
            path: "fees/reminders",
            element: (
              <ComposePage
                title="WhatsApp Fee Reminders"
                subtitle="Remind the parents of students with overdue fees."
                channel="WHATSAPP"
                audience="DEFAULTERS"
                lockAudience
              />
            ),
          },
          { path: "transport/vehicles", element: <VehiclesPage /> },
          { path: "transport/drivers", element: <DriversPage /> },
          { path: "transport/routes", element: <RoutesPage /> },
          { path: "transport/stops", element: <StopsPage /> },
          {
            path: "transport/assignments",
            element: <TransportAssignmentsPage />,
          },
          { path: "transport/fees", element: <TransportFeesPage /> },
          {
            path: "transport/attendance",
            element: <TransportAttendancePage />,
          },
          { path: "transport/reports", element: <TransportReportsPage /> },
          { path: "inventory/items", element: <InventoryItemsPage /> },
          {
            path: "inventory/categories",
            element: <InventoryCategoriesPage />,
          },
          { path: "inventory/suppliers", element: <SuppliersPage /> },
          { path: "inventory/purchases", element: <PurchasesPage /> },
          { path: "inventory/issuance", element: <IssuancePage /> },
          {
            path: "inventory/adjustments",
            element: <InventoryAdjustmentsPage />,
          },
          { path: "inventory/low-stock", element: <LowStockPage /> },
          { path: "inventory/reports", element: <InventoryReportsPage /> },
          { path: "admin/users", element: <UsersPage /> },
          { path: "admin/roles", element: <RolesPage /> },
          { path: "admin/school", element: <SchoolProfilePage /> },
          { path: "admin/branches", element: <BranchesPage /> },
          { path: "admin/settings", element: <SystemSettingsPage /> },
          {
            path: "admin/academic-settings",
            element: <AcademicSettingsPage />,
          },
          { path: "admin/fee-settings", element: <FeeSettingsPage /> },
          {
            path: "admin/notification-settings",
            element: <NotificationSettingsPage />,
          },
          { path: "admin/audit", element: <AuditLogsPage /> },
          { path: "admin/backup", element: <BackupPage /> },
          { path: "reports/day-wise-collection", element: <DayWisePage /> },
          { path: "reports/view/:type", element: <ReportViewPage /> },
          { path: "students/id-cards", element: <IdCardsPage /> },
          { path: "students/documents", element: <DocumentsPage /> },
          { path: "students/certificates", element: <CertificatesPage /> },
          { path: "students/alumni", element: <AlumniPage /> },
          ...ALL_NAV_ITEMS.filter(
            (i) => !i.action && !implemented.has(i.path),
          ).map((i) => ({ path: i.path.slice(1), element: <ModulePage /> })),
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      { path: "print/report-cards", element: <ReportCardPrintPage /> },
      {
        path: "portal",
        element: <PortalLayout />,
        children: [
          { index: true, element: <PortalHome /> },
          { path: "attendance", element: <PortalAttendance /> },
          { path: "fees", element: <PortalFees /> },
          { path: "results", element: <PortalResults /> },
          { path: "report-card/:examId", element: <PortalReportCard /> },
          { path: "timetable", element: <PortalTimetable /> },
          { path: "homework", element: <PortalHomeworkPage /> },
          { path: "leaves", element: <PortalLeaves /> },
          { path: "library", element: <PortalLibrary /> },
          { path: "profile", element: <PortalProfile /> },
          { path: "notices", element: <PortalNotices /> },
          { path: "password", element: <PasswordPage /> },
          { path: "*", element: <Navigate to="/portal" replace /> },
        ],
      },
      { path: "print/salary-slips", element: <SalarySlipPrintPage /> },
      { path: "print/timetable", element: <TimetablePrintPage /> },
      { path: "print/id-cards", element: <IdCardPrintPage /> },
      { path: "print/certificates/:id", element: <CertificatePrintPage /> },
    ],
  },
]);
