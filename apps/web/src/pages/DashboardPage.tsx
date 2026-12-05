import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  GraduationCap,
  Loader2,
  RefreshCw,
  TriangleAlert,
  UserPlus,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { ArcGauge } from "@/components/charts/ArcGauge";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { FunnelChart } from "@/components/charts/FunnelChart";
import { LineChart } from "@/components/charts/LineChart";
import {
  ChartCard,
  Delta,
  Dot,
  Empty,
  HBars,
  Skeleton,
  StatCard,
  Vs,
} from "@/components/charts/parts";
import { C } from "@/components/charts/palette";
import { pctChange, rangeTicks } from "@/components/charts/scale";
import { PageHeader } from "@/components/common/PageHeader";
import { fmtMoney } from "@/features/fees/shared";
import { monthLabel, signedMoney } from "@/features/finance/shared";
import { fmtDate } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { useAuth } from "@/store/auth";

interface Dashboard {
  asOf: string;
  month: string;
  session: { id: string; name: string } | null;
  students: null | {
    total: number;
    active: number;
    boys: number;
    girls: number;
    newThisMonth: number;
    byClass: { className: string; count: number }[];
    admissions: { month: string; count: number }[];
    attendanceTrend: {
      date: string;
      percent: number;
      present: number;
      absent: number;
    }[];
    attendanceToday: {
      present: number;
      absent: number;
      late: number;
      leave: number;
      halfDay: number;
      marked: number;
      enrolled: number;
      percent: number | null;
    };
  };
  staff: null | { teachers: number; staff: number; nonTeaching: number };
  exams: null | {
    upcoming: number;
    next: { id: string; name: string; startDate: string; endDate: string }[];
  };
  enquiries: null | {
    stages: { key: string; label: string; value: number }[];
    rejected: number;
  };
  fees: null | {
    pending: string;
    overdue: string;
    defaulters: number;
    invoicedThisMonth: string;
    appliedThisMonth: string;
    collectedThisMonth: string;
    statusThisMonth: { paid: number; partial: number; open: number };
    monthlyCollection: { month: string; amount: string }[];
  };
  finance: null | {
    thisMonth: {
      income: string;
      expenses: string;
      net: string;
      otherIncome: string;
      refunds: string;
      fees: string;
    };
    months: { month: string; income: string; expenses: string }[];
  };
  attention: { key: string; label: string; count: number; to: string }[];
}

const shortMonth = (m: string) => monthLabel(m).split(" ")[0];
const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function Tile({
  icon: Icon,
  label,
  value,
  hint,
  to,
  tint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  to: string;
  tint: string;
}) {
  return (
    <Link
      to={to}
      className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      <span
        className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
        style={{ background: `${tint}1F`, color: tint }}
      >
        <Icon size={22} />
      </span>
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-2xl font-normal leading-tight text-ink-950">
          {value}
        </p>
        {hint && <p className="truncate text-xs text-slate-400">{hint}</p>}
      </div>
    </Link>
  );
}

export default function DashboardPage() {
  const { user, sessionId } = useAuth();
  const q = useQuery({
    queryKey: ["dashboard", sessionId],
    queryFn: async () =>
      (
        await api.get<{ data: Dashboard }>("/dashboard", {
          params: { sessionId: sessionId || undefined },
        })
      ).data.data,
  });
  const d = q.data;
  const lowPercent = user?.settings.attendanceLowPercent ?? 75;

  // Changes against the previous month and the previous school day.
  const cols = d?.fees?.monthlyCollection ?? [];
  const feeNow = Number(cols[cols.length - 1]?.amount ?? 0);
  const feePrev = Number(cols[cols.length - 2]?.amount ?? 0);
  const fin = d?.finance?.months ?? [];
  const netNow = Number(d?.finance?.thisMonth.net ?? 0);
  const netPrev =
    fin.length > 1
      ? Number(fin[fin.length - 2].income) -
        Number(fin[fin.length - 2].expenses)
      : 0;
  const trend = d?.students?.attendanceTrend ?? [];
  const todayIso = d?.asOf.slice(0, 10);
  const att = d?.students?.attendanceToday;
  const before = trend.filter((t) => t.date !== todayIso);
  const attPrev = before[before.length - 1]?.percent;
  const attDelta =
    att?.marked && att.percent !== null && attPrev !== undefined
      ? Math.round((att.percent - attPrev) * 10) / 10
      : null;

  const lo = trend.length
    ? Math.max(
        0,
        Math.floor((Math.min(...trend.map((t) => t.percent)) - 4) / 20) * 20,
      )
    : 0;
  const attTicks = rangeTicks(lo, 100, 4);

  const st = d?.fees?.statusThisMonth;
  const stTotal = st ? st.paid + st.partial + st.open : 0;
  const boys = d?.students?.boys ?? 0;
  const girls = d?.students?.girls ?? 0;
  const gTotal = boys + girls;
  const boysPct = gTotal ? Math.round((boys / gTotal) * 100) : 0;
  const hasAny = !!(d?.students || d?.fees || d?.finance);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Welcome back, ${user?.fullName}.${d?.session ? ` Session ${d.session.name}.` : ""}`}
        actions={
          <button
            className="btn border border-slate-300"
            onClick={() => q.refetch()}
            disabled={q.isFetching}
          >
            {q.isFetching ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <RefreshCw size={15} />
            )}
            Refresh
          </button>
        }
      />

      {q.isLoading && (
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-80" />
            ))}
          </div>
        </div>
      )}
      {q.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(q.error, "Could not load the dashboard")}
        </div>
      )}

      {d && (
        <>
          {d.attention.length > 0 && (
            <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <TriangleAlert size={16} />
                Needs your attention
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {d.attention.map((a) => (
                  <li key={a.key}>
                    <Link
                      to={a.to}
                      className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-amber-900 shadow-sm hover:bg-amber-100"
                    >
                      <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs text-white">
                        {a.count}
                      </span>
                      {a.label}
                      <ArrowRight size={14} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!hasAny && (
            <div className="card p-8 text-sm text-slate-600">
              Your role does not include any dashboard figures. Use the menu on
              the left to open the areas you work in.
            </div>
          )}

          {/* Top row */}
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {d.fees && (
              <StatCard
                title="Fee collection"
                value={fmtMoney(d.fees.collectedThisMonth)}
                to="/fees/payments"
                footer={
                  <>
                    <Delta value={pctChange(feeNow, feePrev)} />
                    <Vs>vs last month</Vs>
                  </>
                }
              />
            )}
            {d.students && att && (
              <StatCard
                title="Today's attendance"
                value={att.marked ? `${att.percent ?? 0}%` : "Not taken"}
                to="/attendance/students"
                tone={
                  att.marked && (att.percent ?? 100) < lowPercent
                    ? "text-rose-600"
                    : undefined
                }
                footer={
                  att.marked ? (
                    <>
                      {attDelta !== null ? (
                        <Delta value={attDelta} suffix=" pts" />
                      ) : (
                        <Vs>
                          {att.present} present · {att.absent} absent
                        </Vs>
                      )}
                      <Vs>vs previous day</Vs>
                    </>
                  ) : (
                    <>
                      <Vs>{att.enrolled} students enrolled</Vs>
                      <Vs>no register yet</Vs>
                    </>
                  )
                }
              />
            )}
            {d.fees && (
              <StatCard
                title="Pending fees"
                value={fmtMoney(d.fees.pending)}
                to="/fees/defaulters"
                footer={
                  <>
                    <span
                      className="rounded-full px-3 py-1 text-sm font-semibold"
                      style={{ background: C.downSoft, color: C.down }}
                    >
                      {fmtMoney(d.fees.overdue)} overdue
                    </span>
                    <Vs>
                      {d.fees.defaulters} student
                      {d.fees.defaulters === 1 ? "" : "s"}
                    </Vs>
                  </>
                }
              />
            )}
            {d.finance && (
              <StatCard
                title="Net income"
                value={signedMoney(d.finance.thisMonth.net)}
                to="/finance/income-vs-expense"
                tone={netNow < 0 ? "text-rose-600" : undefined}
                footer={
                  <>
                    {netPrev > 0 ? (
                      <Delta value={pctChange(netNow, netPrev)} />
                    ) : (
                      <Vs>{fmtMoney(d.finance.thisMonth.expenses)} spent</Vs>
                    )}
                    <Vs>vs last month</Vs>
                  </>
                }
              />
            )}
          </div>

          {/* At a glance */}
          {(d.students || d.staff || d.exams) && (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {d.students && (
                <Tile
                  icon={Users}
                  label="Active students"
                  value={String(d.students.active)}
                  hint={`${d.students.total} on record`}
                  to="/students/all"
                  tint={C.teal}
                />
              )}
              {d.staff && (
                <Tile
                  icon={GraduationCap}
                  label="Teachers"
                  value={String(d.staff.teachers)}
                  to="/staff/teachers"
                  tint={C.purple}
                />
              )}
              {d.staff && (
                <Tile
                  icon={Briefcase}
                  label="Other staff"
                  value={String(d.staff.nonTeaching)}
                  to="/staff/members"
                  tint={C.orange}
                />
              )}
              {d.exams && (
                <Tile
                  icon={CalendarClock}
                  label="Upcoming exams"
                  value={String(d.exams.upcoming)}
                  hint={
                    d.exams.next[0]
                      ? `${d.exams.next[0].name}, ${fmtDate(d.exams.next[0].startDate)}`
                      : "None scheduled"
                  }
                  to="/academics/exams"
                  tint={C.indigo}
                />
              )}
              {d.students && (
                <Tile
                  icon={UserPlus}
                  label="New this month"
                  value={String(d.students.newThisMonth)}
                  hint="admissions"
                  to="/students/enquiries"
                  tint={C.magenta}
                />
              )}
            </div>
          )}

          {/* Trends */}
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            {d.students && (
              <ChartCard title="Attendance trend" to="/attendance/reports">
                {trend.length === 0 ? (
                  <Empty>No attendance has been recorded yet.</Empty>
                ) : (
                  <LineChart
                    ariaLabel="Student attendance percentage for the last school days"
                    data={trend.map((t) => ({
                      label: dayLabel(t.date),
                      value: t.percent,
                      title: `${t.percent}% present`,
                      sub: `${t.present} present, ${t.absent} absent · ${fmtDate(t.date)}`,
                    }))}
                    min={lo}
                    max={100}
                    ticks={attTicks}
                    tickFormat={(v) => `${v}%`}
                    color={C.orange}
                  />
                )}
              </ChartCard>
            )}
            {d.fees && (
              <ChartCard title="Fee collection" to="/fees/payments">
                {cols.every((m) => Number(m.amount) === 0) ? (
                  <Empty>No fee payments in the last 6 months.</Empty>
                ) : (
                  <ColumnChart
                    ariaLabel="Fees collected in each of the last six months"
                    categories={cols.map((m) => shortMonth(m.month))}
                    titles={cols.map((m) => monthLabel(m.month))}
                    series={[
                      {
                        name: "Collected",
                        color: C.teal,
                        values: cols.map((m) => Number(m.amount)),
                      },
                    ]}
                    format={(v) => fmtMoney(v)}
                  />
                )}
              </ChartCard>
            )}
            {d.students && (
              <ChartCard title="Students" to="/students/all">
                <p className="text-sm text-slate-500">Active students</p>
                <div className="mt-1 flex items-end justify-between">
                  <p className="text-[32px] font-normal leading-none text-ink-950">
                    {d.students.active.toLocaleString()}
                  </p>
                  <Delta
                    value={pctChange(
                      d.students.active,
                      d.students.active - d.students.newThisMonth,
                    )}
                  />
                </div>
                <p className="mt-1 text-right text-xs text-slate-400">
                  {d.students.newThisMonth} joined this month
                </p>
                <hr className="my-5 border-line" />
                {gTotal === 0 ? (
                  <Empty>No students recorded yet.</Empty>
                ) : (
                  <>
                    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
                      <div>
                        <p className="flex items-center gap-2 text-sm text-ink-950">
                          <Dot color={C.purple} />
                          Boys
                        </p>
                        <p className="mt-2 text-3xl font-normal text-ink-950">
                          {boysPct}%
                        </p>
                        <p className="text-xs text-slate-400">
                          {boys} students
                        </p>
                      </div>
                      <span className="mt-4 grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-[11px] font-semibold text-slate-500">
                        VS
                      </span>
                      <div className="text-right">
                        <p className="flex items-center justify-end gap-2 text-sm text-ink-950">
                          Girls
                          <Dot color={C.magenta} />
                        </p>
                        <p className="mt-2 text-3xl font-normal text-ink-950">
                          {100 - boysPct}%
                        </p>
                        <p className="text-xs text-slate-400">
                          {girls} students
                        </p>
                      </div>
                    </div>
                    <div
                      className="mt-5 flex gap-1.5"
                      role="img"
                      aria-label={`${boysPct}% boys and ${100 - boysPct}% girls`}
                    >
                      <span
                        className="h-3 rounded-full"
                        style={{
                          width: `${Math.max(boysPct, 4)}%`,
                          background: C.purple,
                        }}
                      />
                      <span
                        className="h-3 rounded-full"
                        style={{
                          width: `${Math.max(100 - boysPct, 4)}%`,
                          background: C.magenta,
                        }}
                      />
                    </div>
                  </>
                )}
              </ChartCard>
            )}
          </div>

          {/* Fee status and admissions */}
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            {d.fees && st && (
              <ChartCard title="Fee payment status" to="/fees/vouchers">
                <p className="-mt-2 mb-3 text-xs text-slate-400">
                  Vouchers for {monthLabel(d.month)}
                </p>
                {stTotal === 0 ? (
                  <Empty>
                    No vouchers have been generated for this month yet.
                  </Empty>
                ) : (
                  <ArcGauge
                    ariaLabel="Share of this month's vouchers that are paid, part paid or unpaid"
                    centerValue={String(stTotal)}
                    centerLabel="vouchers"
                    segments={[
                      { label: "Paid", value: st.paid, color: C.teal },
                      { label: "Part paid", value: st.partial, color: C.gold },
                      { label: "Unpaid", value: st.open, color: C.magenta },
                    ]}
                  />
                )}
              </ChartCard>
            )}
            {d.enquiries && (
              <ChartCard
                title="Admission funnel"
                to="/students/enquiries"
                className="lg:col-span-2"
              >
                {d.enquiries.stages[0].value === 0 ? (
                  <Empty>No admission enquiries in the last 6 months.</Empty>
                ) : (
                  <>
                    <FunnelChart
                      ariaLabel="Enquiries that were contacted, became interested and were admitted"
                      stages={d.enquiries.stages}
                    />
                    <p className="mt-3 text-xs text-slate-400">
                      {d.enquiries.rejected} enquir
                      {d.enquiries.rejected === 1 ? "y was" : "ies were"}{" "}
                      rejected and stay in the first step only.
                    </p>
                  </>
                )}
              </ChartCard>
            )}
          </div>

          {/* Money and classes */}
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            {d.finance && (
              <ChartCard
                title="Income vs expenses"
                to="/finance/income-vs-expense"
                className="lg:col-span-2"
              >
                {fin.every(
                  (m) => Number(m.income) === 0 && Number(m.expenses) === 0,
                ) ? (
                  <Empty>
                    No income or expenses recorded in the last 6 months.
                  </Empty>
                ) : (
                  <>
                    <ul className="mb-3 flex gap-5 text-sm text-ink-950">
                      <li className="flex items-center gap-2">
                        <Dot color={C.teal} />
                        Income
                      </li>
                      <li className="flex items-center gap-2">
                        <Dot color={C.magenta} />
                        Expenses
                      </li>
                    </ul>
                    <ColumnChart
                      ariaLabel="Income and expenses for each of the last six months"
                      categories={fin.map((m) => shortMonth(m.month))}
                      titles={fin.map((m) => monthLabel(m.month))}
                      series={[
                        {
                          name: "Income",
                          color: C.teal,
                          values: fin.map((m) => Number(m.income)),
                        },
                        {
                          name: "Expenses",
                          color: C.magenta,
                          values: fin.map((m) => Number(m.expenses)),
                        },
                      ]}
                      format={(v) => fmtMoney(v)}
                    />
                  </>
                )}
              </ChartCard>
            )}
            {d.students && (
              <ChartCard title="Students by class" to="/students/all">
                {d.students.byClass.length === 0 ? (
                  <Empty>
                    {d.session
                      ? "No students are enrolled in this session yet."
                      : "Create and select an academic session to see class sizes."}
                  </Empty>
                ) : (
                  <HBars
                    rows={d.students.byClass.map((c) => ({
                      label: c.className,
                      value: c.count,
                    }))}
                  />
                )}
              </ChartCard>
            )}
          </div>

          <p className="mt-5 text-xs text-slate-400">
            Figures are updated each time you open or refresh this page (
            {new Date(d.asOf).toLocaleTimeString()}).
          </p>
        </>
      )}
    </>
  );
}
