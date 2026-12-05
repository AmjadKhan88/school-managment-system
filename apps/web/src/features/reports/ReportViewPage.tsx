import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Link, Navigate, useParams } from "react-router-dom";
import { PageHeader } from "@/components/common/PageHeader";
import { ReportData, ReportTable } from "@/features/attendance/ReportTable";
import { localToday } from "@/features/finance/shared";
import { Field } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { useAuth } from "@/store/auth";

type RType = "session-students" | "admissions" | "exam-results" | "leaves";
interface Options {
  sessions: { id: string; name: string; isActive: boolean }[];
  exams: { id: string; name: string; sessionId: string }[];
  classes: { id: string; name: string }[];
}

const META: Record<RType, { title: string; subtitle: string }> = {
  "session-students": {
    title: "Session-wise Student Report",
    subtitle: "Students enrolled in a session, by class and section.",
  },
  admissions: {
    title: "Admission Report",
    subtitle: "New students in a period.",
  },
  "exam-results": {
    title: "Exam Result Report",
    subtitle: "How each class did in an exam.",
  },
  leaves: {
    title: "Leave Report",
    subtitle: "Leave applications in a period.",
  },
};
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
};

export default function ReportViewPage() {
  const { type } = useParams();
  if (!type || !(type in META)) return <Navigate to="/reports" replace />;
  return <Runner type={type as RType} />;
}

function Runner({ type }: { type: RType }) {
  const { can, sessionId: current } = useAuth();
  const meta = META[type];
  const options = useQuery({
    queryKey: ["reports", "options"],
    queryFn: async () =>
      (await api.get<{ data: Options }>("/reports/run/options")).data.data,
  });

  const [sessionId, setSessionId] = useState(current ?? "");
  const [classId, setClassId] = useState("");
  const [examId, setExamId] = useState("");
  const [from, setFrom] = useState(
    type === "admissions" ? daysAgo(364) : daysAgo(89),
  );
  const [to, setTo] = useState(localToday());
  const [view, setView] = useState("list");
  const [applicant, setApplicant] = useState("");
  const [status, setStatus] = useState("");
  const [exporting, setExporting] = useState<"xlsx" | "csv" | null>(null);

  const ranged = type === "admissions" || type === "leaves";
  const params: Record<string, unknown> = {
    sessionId: type === "session-students" ? sessionId || undefined : undefined,
    classId: classId || undefined,
    examId: type === "exam-results" ? examId || undefined : undefined,
    from: ranged ? from : undefined,
    to: ranged ? to : undefined,
    view: type === "admissions" ? view : undefined,
    applicant: type === "leaves" ? applicant || undefined : undefined,
    status: type === "leaves" ? status || undefined : undefined,
  };
  const ready = type !== "exam-results" || !!examId;
  const q = useQuery({
    queryKey: ["reports", "run", type, params],
    enabled: ready,
    queryFn: async () =>
      (await api.get<{ data: ReportData }>(`/reports/run/${type}`, { params }))
        .data.data,
  });

  const exportAs = async (format: "xlsx" | "csv") => {
    setExporting(format);
    try {
      await downloadFile(
        `/reports/run/${type}/export`,
        { ...params, format },
        `${type}.${format}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(null);
    }
  };

  const exams =
    options.data?.exams.filter(
      (x) => !sessionId || x.sessionId === sessionId,
    ) ?? [];
  return (
    <>
      <PageHeader
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Link to="/reports" className="btn border border-slate-300">
              <ArrowLeft size={16} />
              All reports
            </Link>
            <button
              className="btn border border-slate-300"
              onClick={() => window.print()}
              disabled={!q.data}
              title="Use Save as PDF in the print window"
            >
              <Printer size={16} />
              Print or PDF
            </button>
            {can("reports", "EXPORT") && (
              <>
                <button
                  className="btn border border-slate-300"
                  onClick={() => exportAs("csv")}
                  disabled={!q.data || exporting !== null}
                >
                  {exporting === "csv" ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileText size={16} />
                  )}
                  CSV
                </button>
                <button
                  className="btn-primary"
                  onClick={() => exportAs("xlsx")}
                  disabled={!q.data || exporting !== null}
                >
                  {exporting === "xlsx" ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileSpreadsheet size={16} />
                  )}
                  Excel
                </button>
              </>
            )}
          </div>
        }
      />

      <div className="no-print card mb-4 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {(type === "session-students" || type === "exam-results") && (
          <Field label="Session">
            <select
              className="input mt-1.5 font-normal"
              value={sessionId}
              onChange={(e) => {
                setSessionId(e.target.value);
                setExamId("");
              }}
            >
              {type === "exam-results" && (
                <option value="">All sessions</option>
              )}
              {options.data?.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.isActive ? " (current)" : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        {type === "exam-results" && (
          <Field label="Exam *">
            <select
              className="input mt-1.5 font-normal"
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
            >
              <option value="">Choose an exam…</option>
              {exams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {ranged && (
          <>
            <Field label="From">
              <input
                type="date"
                className="input mt-1.5 font-normal"
                max={to}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label="To">
              <input
                type="date"
                className="input mt-1.5 font-normal"
                min={from}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
          </>
        )}
        {type !== "leaves" && (
          <Field label="Class">
            <select
              className="input mt-1.5 font-normal"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              <option value="">All classes</option>
              {options.data?.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {type === "admissions" && (
          <Field label="Show">
            <select
              className="input mt-1.5 font-normal"
              value={view}
              onChange={(e) => setView(e.target.value)}
            >
              <option value="list">Every student</option>
              <option value="month">Count by month</option>
              <option value="class">Count by class</option>
            </select>
          </Field>
        )}
        {type === "leaves" && (
          <>
            <Field label="Whose leave">
              <select
                className="input mt-1.5 font-normal"
                value={applicant}
                onChange={(e) => setApplicant(e.target.value)}
              >
                <option value="">Everyone I can see</option>
                <option value="STUDENT">Students</option>
                {can("staff") && <option value="EMPLOYEE">Staff</option>}
              </select>
            </Field>
            <Field label="Status">
              <select
                className="input mt-1.5 font-normal"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </Field>
          </>
        )}
      </div>

      {!ready && (
        <div className="card p-8 text-center text-sm text-slate-500">
          Choose an exam to see its results.
        </div>
      )}
      {ready && q.isLoading && (
        <Loader2 className="mx-auto mt-10 animate-spin text-slate-400" />
      )}
      {q.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(q.error, "Could not load the report")}
        </div>
      )}
      {q.data && (
        <>
          <h2 className="mb-2 hidden text-base font-bold print:block">
            {q.data.title}
          </h2>
          <ReportTable data={q.data} />
          {q.data.note && (
            <p className="no-print mt-3 text-xs text-slate-500">
              {q.data.note}
            </p>
          )}
        </>
      )}
    </>
  );
}
