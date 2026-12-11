import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, useDebounced } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { useAuth } from "@/store/auth";
import {
  addDaysIso,
  Combo,
  fmtWeek,
  mondayOf,
  PlanRow,
  StatusBadge,
  todayIso,
  usePlanOptions,
} from "./shared";

interface Paged {
  items: PlanRow[];
  total: number;
  page: number;
  pageSize: number;
}

export default function LessonPlansPage() {
  const { user, sessionId: storeSession } = useAuth();
  const can = useAuth((s) => s.can);
  const [sessionId, setSessionId] = useState(
    storeSession ?? user?.activeSession?.id ?? "",
  );
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const dq = useDebounced(q);
  const options = usePlanOptions(sessionId);

  const classes = useMemo(() => {
    const map = new Map<string, string>();
    options.data?.combos.forEach((c) => map.set(c.classId, c.className));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [options.data]);

  const params = {
    sessionId: sessionId || undefined,
    q: dq || undefined,
    classId: classId || undefined,
    status: status || undefined,
    page,
    pageSize: 20,
  };
  const list = useQuery({
    queryKey: ["lesson-plans", "list", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/lesson-plans", { params })).data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  return (
    <>
      <PageHeader
        title="Lesson Planning"
        subtitle="Weekly lesson plans by class, section and subject. Teachers write and submit them; coordinators return or approve them."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input w-40 font-semibold"
              value={sessionId}
              onChange={(e) => reset(setSessionId)(e.target.value)}
              aria-label="Session"
            >
              <option value="">Active session</option>
              {user?.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {can("lesson_plans", "CREATE") && (
              <button
                className="btn-primary"
                disabled={!sessionId}
                title={
                  !sessionId ? "Create an academic session first" : undefined
                }
                onClick={() => setAdding(true)}
              >
                <Plus size={16} />
                New plan
              </button>
            )}
          </div>
        }
      />

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-3">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Title, number or topic"
            value={q}
            onChange={(e) => reset(setQ)(e.target.value)}
          />
        </div>
        <select
          className="input"
          value={classId}
          onChange={(e) => reset(setClassId)(e.target.value)}
          aria-label="Class"
        >
          <option value="">All classes</option>
          {classes.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value)}
          aria-label="Status"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Awaiting review</option>
          <option value="APPROVED">Approved</option>
          <option value="RETURNED">Returned</option>
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {[
                "Plan",
                "Week",
                "Class",
                "Subject",
                "Teacher",
                "Lessons",
                "Status",
              ].map((h) => (
                <th key={h} className="whitespace-nowrap px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-slate-400"
                    size={18}
                  />
                </td>
              </tr>
            )}
            {list.isError && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-rose-600"
                >
                  {apiMessage(list.error, "Could not load lesson plans")}
                </td>
              </tr>
            )}
            {!list.isLoading && d?.items.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No lesson plans match these filters.
                </td>
              </tr>
            )}
            {d?.items.map((r) => (
              <tr
                key={r.id}
                className="border-b border-line last:border-0 hover:bg-slate-50/60"
              >
                <td className="px-4 py-3">
                  <Link
                    to={`/academics/lesson-plans/${r.id}`}
                    className="font-semibold hover:text-brand-700"
                  >
                    {r.title}
                  </Link>
                  <span className="block text-xs text-slate-500">
                    {r.planNo}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs">
                  {fmtWeek(r.weekStart, r.weekEnd)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {r.className} {r.sectionName}
                </td>
                <td className="px-4 py-3">{r.subject}</td>
                <td className="px-4 py-3">
                  {r.teacher}
                  <span className="block text-xs text-slate-500">
                    {r.teacherNo}
                  </span>
                </td>
                <td className="px-4 py-3">{r.lessons}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {d && d.total > d.pageSize && (
        <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
          <span>
            {d.total} plan{d.total === 1 ? "" : "s"} · page {d.page} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              className="btn border border-line"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={15} />
              Previous
            </button>
            <button
              className="btn border border-line"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {adding && (
        <NewPlanDialog
          sessionId={sessionId}
          options={options.data}
          loading={options.isLoading}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

function NewPlanDialog({
  sessionId,
  options,
  loading,
  onClose,
}: {
  sessionId: string;
  options?: { restricted: boolean; combos: Combo[]; teachers: { id: string; employeeNo: string; fullName: string }[] };
  loading: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const start = mondayOf(todayIso());
  const [f, setF] = useState({
    classId: "",
    sectionId: "",
    subjectId: "",
    employeeId: "",
    title: "",
    weekStart: start,
    weekEnd: addDaysIso(start, 4),
  });

  const classes = useMemo(() => {
    const map = new Map<string, string>();
    options?.combos.forEach((c) => map.set(c.classId, c.className));
    return [...map.entries()];
  }, [options]);
  const sections = useMemo(() => {
    const map = new Map<string, string>();
    options?.combos
      .filter((c) => c.classId === f.classId)
      .forEach((c) => map.set(c.sectionId, c.sectionName));
    return [...map.entries()];
  }, [options, f.classId]);
  const subjects = useMemo(() => {
    const map = new Map<string, Combo>();
    options?.combos
      .filter((c) => c.sectionId === f.sectionId)
      .forEach((c) => map.set(c.subjectId, c));
    return [...map.entries()];
  }, [options, f.sectionId]);

  const save = useMutation({
    mutationFn: async () => {
      const r = await api.post<{ data: { id: string } }>("/lesson-plans", {
        sessionId,
        sectionId: f.sectionId,
        subjectId: f.subjectId,
        employeeId: f.employeeId || undefined,
        title: f.title,
        weekStart: f.weekStart,
        weekEnd: f.weekEnd,
        items: [],
      });
      return r.data.data;
    },
    onSuccess: (r) => {
      toast.success("Lesson plan created. Add the weekly lessons next.");
      onClose();
      navigate(`/academics/lesson-plans/${r.id}`);
    },
    onError: (e) => toast.error(apiMessage(e, "Could not create the plan")),
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-start overflow-y-auto bg-slate-900/50 p-4 sm:place-items-center">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
        className="card w-full max-w-xl p-6"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">New lesson plan</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 hover:bg-slate-100"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center">
            <Loader2
              className="mx-auto animate-spin text-slate-400"
              size={18}
            />
          </div>
        ) : !options || options.combos.length === 0 ? (
          <div className="mt-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
            You are not assigned to teach a subject in this session, so there is
            nothing to plan yet. Ask an administrator to add your teaching
            assignments.
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Class *">
                  <select
                    required
                    className="input mt-1.5 font-normal"
                    value={f.classId}
                    onChange={(e) =>
                      setF((s) => ({
                        ...s,
                        classId: e.target.value,
                        sectionId: "",
                        subjectId: "",
                        employeeId: "",
                      }))
                    }
                  >
                    <option value="">Select…</option>
                    {classes.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Section *">
                  <select
                    required
                    className="input mt-1.5 font-normal"
                    value={f.sectionId}
                    disabled={!f.classId}
                    onChange={(e) =>
                      setF((s) => ({
                        ...s,
                        sectionId: e.target.value,
                        subjectId: "",
                        employeeId: "",
                      }))
                    }
                  >
                    <option value="">Select…</option>
                    {sections.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Subject *">
                  <select
                    required
                    className="input mt-1.5 font-normal"
                    value={f.subjectId}
                    disabled={!f.sectionId}
                    onChange={(e) => {
                      const combo = subjects.find(([id]) => id === e.target.value)?.[1];
                      setF((s) => ({
                        ...s,
                        subjectId: e.target.value,
                        employeeId: combo?.teacher?.id ?? "",
                      }));
                    }}
                  >
                    <option value="">Select…</option>
                    {subjects.map(([id, c]) => (
                      <option key={id} value={id}>
                        {c.subjectName}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {options && !options.restricted && (
                <Field label="Teacher">
                  <select
                    className="input mt-1.5 font-normal"
                    value={f.employeeId}
                    onChange={(e) =>
                      setF((s) => ({ ...s, employeeId: e.target.value }))
                    }
                  >
                    <option value="">Use the assigned teacher</option>
                    {options.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.employeeNo})
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              <Field label="Title *">
                <input
                  required
                  minLength={3}
                  className="input mt-1.5 font-normal"
                  placeholder="Week 12: Fractions and decimals"
                  value={f.title}
                  onChange={(e) =>
                    setF((s) => ({ ...s, title: e.target.value }))
                  }
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Week starts *">
                  <input
                    required
                    type="date"
                    className="input mt-1.5 font-normal"
                    value={f.weekStart}
                    onChange={(e) => {
                      const v = e.target.value;
                      setF((s) => ({
                        ...s,
                        weekStart: v,
                        weekEnd: s.weekEnd < v ? v : s.weekEnd,
                      }));
                    }}
                  />
                </Field>
                <Field label="Week ends *">
                  <input
                    required
                    type="date"
                    min={f.weekStart}
                    className="input mt-1.5 font-normal"
                    value={f.weekEnd}
                    onChange={(e) =>
                      setF((s) => ({ ...s, weekEnd: e.target.value }))
                    }
                  />
                </Field>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                className="btn border border-slate-300"
                onClick={onClose}
              >
                Cancel
              </button>
              <button className="btn-primary" disabled={save.isPending}>
                {save.isPending && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                Create and add lessons
              </button>
            </div>
          </>
        )}
        {!loading && (!options || options.combos.length === 0) && (
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              className="btn border border-slate-300"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
