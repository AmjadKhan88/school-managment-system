import {
  BarChart3,
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CircleDollarSign,
  ClipboardList,
  FileText,
  GraduationCap,
  Landmark,
  Package,
  School,
  Trophy,
  TrendingUp,
  TriangleAlert,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// page: opens a screen. download: saves a file now.
export type ReportAction =
  | { kind: "page"; to: string }
  | {
      kind: "download";
      url: string;
      params?: () => Record<string, unknown>;
      file: string;
    };

export const CATEGORIES = [
  "Fees and finance",
  "Students",
  "Attendance and leave",
  "Academics",
  "Staff and payroll",
  "Library, transport and inventory",
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface ReportCard {
  slug: string;
  title: string;
  description: string;
  category: Category;
  module: string; // the permission module a person needs to see the card
  icon: LucideIcon;
  tile: string; // icon tile colours
  highlight?: boolean; // amber "New" card
  action: ReportAction;
}

const firstOfMonth = () => new Date().toISOString().slice(0, 8) + "01";
const today = () => new Date().toISOString().slice(0, 10);

export const REPORT_CARDS: ReportCard[] = [
  // ---- Fees and finance
  {
    slug: "class-fee-summary",
    title: "Class-wise Fee Summary",
    description: "Class-wise collection, pending amount and percentage.",
    category: "Fees and finance",
    module: "reports",
    icon: School,
    tile: "bg-teal-100 text-teal-700",
    action: { kind: "page", to: "/reports/class-fee-summary" },
  },
  {
    slug: "income-vs-expense",
    title: "Income vs Expense Report",
    description: "Monthly income against expenses, with the net balance.",
    category: "Fees and finance",
    module: "finance",
    icon: TrendingUp,
    tile: "bg-fuchsia-100 text-fuchsia-700",
    action: {
      kind: "download",
      url: "/finance/income-vs-expense/export",
      file: "income-vs-expense.xlsx",
    },
  },
  {
    slug: "fees-collected",
    title: "Fees Collected Report",
    description: "All fee collections by date range, method and class.",
    category: "Fees and finance",
    module: "fee_collection",
    icon: CircleDollarSign,
    tile: "bg-amber-100 text-amber-700",
    action: { kind: "page", to: "/fees/payments" },
  },
  {
    slug: "day-wise-collection",
    title: "Day-wise Collection Report",
    description:
      "Class-wise and student-wise collection for any date, with PDF print.",
    category: "Fees and finance",
    module: "reports",
    icon: CalendarDays,
    tile: "bg-rose-100 text-rose-600",
    highlight: true,
    action: { kind: "page", to: "/reports/day-wise-collection" },
  },
  {
    slug: "fee-defaulters",
    title: "Fee Defaulters Report",
    description: "Students with pending fee dues and how late they are.",
    category: "Fees and finance",
    module: "fees",
    icon: TriangleAlert,
    tile: "bg-red-100 text-red-600",
    action: { kind: "page", to: "/fees/defaulters" },
  },
  {
    slug: "expenses",
    title: "Expense Report",
    description: "Monthly school expenditure by category.",
    category: "Fees and finance",
    module: "expenses",
    icon: FileText,
    tile: "bg-orange-100 text-orange-700",
    action: {
      kind: "download",
      url: "/finance/expense-summary/export",
      file: "expense-summary.xlsx",
    },
  },
  {
    slug: "cash-book",
    title: "Cash Book",
    description: "Every receipt and payment, day by day, with the balance.",
    category: "Fees and finance",
    module: "finance",
    icon: Landmark,
    tile: "bg-indigo-100 text-indigo-700",
    action: { kind: "page", to: "/finance/cash-book" },
  },
  {
    slug: "fee-csv",
    title: "Export Fee CSV",
    description: "Download all fee transaction data.",
    category: "Fees and finance",
    module: "fee_collection",
    icon: ClipboardList,
    tile: "bg-yellow-100 text-yellow-700",
    action: {
      kind: "download",
      url: "/fees/payments/export",
      params: () => ({ format: "csv" }),
      file: "fee-transactions.csv",
    },
  },

  // ---- Students
  {
    slug: "session-students",
    title: "Session-wise Student Report",
    description: "Class and section wise strength with boys and girls.",
    category: "Students",
    module: "students",
    icon: GraduationCap,
    tile: "bg-sky-100 text-sky-700",
    action: { kind: "page", to: "/reports/view/session-students" },
  },
  {
    slug: "admissions",
    title: "Admission Report",
    description: "New students in a period, as a list, by month or by class.",
    category: "Students",
    module: "students",
    icon: UserPlus,
    tile: "bg-emerald-100 text-emerald-700",
    highlight: true,
    action: { kind: "page", to: "/reports/view/admissions" },
  },
  {
    slug: "students-export",
    title: "Export Students (Excel)",
    description: "Download all student data as a spreadsheet.",
    category: "Students",
    module: "students",
    icon: BarChart3,
    tile: "bg-blue-100 text-blue-700",
    action: {
      kind: "download",
      url: "/reports/students/export",
      file: "students.xlsx",
    },
  },

  // ---- Attendance and leave
  {
    slug: "attendance",
    title: "Attendance Report",
    description:
      "Daily, monthly and class-wise summaries and low-attendance alerts.",
    category: "Attendance and leave",
    module: "attendance",
    icon: CalendarCheck,
    tile: "bg-emerald-100 text-emerald-700",
    action: { kind: "page", to: "/attendance/reports" },
  },
  {
    slug: "leaves",
    title: "Leave Report",
    description: "Student and staff leave by type, dates and status.",
    category: "Attendance and leave",
    module: "leaves",
    icon: CalendarOff,
    tile: "bg-rose-100 text-rose-600",
    action: { kind: "page", to: "/reports/view/leaves" },
  },

  // ---- Academics
  {
    slug: "exam-results",
    title: "Exam Result Report",
    description: "Pass rate, average, highest mark and topper for each class.",
    category: "Academics",
    module: "results",
    icon: Trophy,
    tile: "bg-violet-100 text-violet-700",
    action: { kind: "page", to: "/reports/view/exam-results" },
  },

  // ---- Staff and payroll
  {
    slug: "payroll",
    title: "Payroll Reports",
    description: "Monthly payroll, salary payments and deductions.",
    category: "Staff and payroll",
    module: "payroll",
    icon: Wallet,
    tile: "bg-lime-100 text-lime-700",
    action: { kind: "page", to: "/staff/payroll-reports" },
  },

  // ---- Library, transport and inventory
  {
    slug: "library",
    title: "Library Reports",
    description: "Issues, overdue books, fines and most borrowed.",
    category: "Library, transport and inventory",
    module: "library",
    icon: BookOpen,
    tile: "bg-cyan-100 text-cyan-700",
    action: { kind: "page", to: "/library/reports" },
  },
  {
    slug: "transport",
    title: "Transport Reports",
    description: "Routes, vehicles, boarding and document expiry.",
    category: "Library, transport and inventory",
    module: "transport",
    icon: Bus,
    tile: "bg-orange-100 text-orange-700",
    action: { kind: "page", to: "/transport/reports" },
  },
  {
    slug: "inventory",
    title: "Inventory Reports",
    description: "Current stock, movements, purchases and low stock.",
    category: "Library, transport and inventory",
    module: "inventory",
    icon: Package,
    tile: "bg-stone-200 text-stone-700",
    action: { kind: "page", to: "/inventory/reports" },
  },
];

// Buttons in the "Export to Excel" panel. They download with default filters.
export interface QuickExport {
  label: string;
  module: string;
  action: Extract<ReportAction, { kind: "download" }>;
}
export const QUICK_EXPORTS: QuickExport[] = [
  {
    label: "Class-wise Fee Summary",
    module: "reports",
    action: {
      kind: "download",
      url: "/reports/class-fee-summary/export",
      file: "class-fee-summary.xlsx",
    },
  },
  {
    label: "Income vs Expense",
    module: "finance",
    action: {
      kind: "download",
      url: "/finance/income-vs-expense/export",
      file: "income-vs-expense.xlsx",
    },
  },
  {
    label: "Fees Collected",
    module: "fee_collection",
    action: {
      kind: "download",
      url: "/fees/payments/export",
      params: () => ({ from: firstOfMonth(), to: today(), format: "xlsx" }),
      file: "fees-collected.xlsx",
    },
  },
  {
    label: "Day-wise Collection",
    module: "reports",
    action: {
      kind: "download",
      url: "/reports/day-wise-collection/export",
      params: () => ({ date: today() }),
      file: "day-wise-collection.xlsx",
    },
  },
  {
    label: "Fee Defaulters",
    module: "fees",
    action: {
      kind: "download",
      url: "/fees/defaulters/export",
      file: "fee-defaulters.xlsx",
    },
  },
  {
    label: "Session-wise Students",
    module: "students",
    action: {
      kind: "download",
      url: "/reports/run/session-students/export",
      params: () => ({ format: "xlsx" }),
      file: "session-wise-students.xlsx",
    },
  },
  {
    label: "Admissions",
    module: "students",
    action: {
      kind: "download",
      url: "/reports/run/admissions/export",
      params: () => ({ format: "xlsx" }),
      file: "admissions.xlsx",
    },
  },
  {
    label: "Expense Report",
    module: "expenses",
    action: {
      kind: "download",
      url: "/finance/expense-summary/export",
      file: "expense-summary.xlsx",
    },
  },
  {
    label: "All Students",
    module: "students",
    action: {
      kind: "download",
      url: "/reports/students/export",
      file: "students.xlsx",
    },
  },
  {
    label: "All Fee Transactions",
    module: "fee_collection",
    action: {
      kind: "download",
      url: "/fees/payments/export",
      params: () => ({ format: "xlsx" }),
      file: "fee-transactions.xlsx",
    },
  },
];
