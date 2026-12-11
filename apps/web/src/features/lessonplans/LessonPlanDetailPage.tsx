import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Field } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  addDaysIso,
  emptyItem,
  fmtWeek,
  PlanDetail,
  PlanItem,
  StatusBadge,
} from "./shared";

interface Draft {
  title: string;
  weekStart: string;
  weekEnd: string;
  objectives: string;
  notes: string;
  items: PlanItem[];
}

const toDraft = (d: PlanDetail): Draft => ({
  title: d.title,
  weekStart: d.weekStart.slice(0, 10),
  weekEnd: d.weekEnd.slice(0, 10),
  objectives: d.objectives ?? "",
  notes: d.notes ?? "",
  items: d.items.map((i) => ({
    date: i.date.slice(0, 10),
    topic: i.topic,
    objectives: i.objectives ?? "",
    activities: i.activities ?? "",
    resources: i.resources ?? "",
    assessment: i.assessment ?? "",
    homework: i.homework ?? "",
  })),
});

export default function LessonPlanDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);

  const q = useQuery({
    queryKey: ["lesson-plans", "one", id],
    queryFn: async () =>
      (await api.get<{ data: PlanDetail }>(`/lesson-plans/${id}`)).data.data,
  });
  const d = q.data;
  useEffect(() => {
    if (d && loadedFor !== d.id) {
      setDraft(toDraft(d));
      setLoadedFor(d.id);
    }
  }, [d, loadedFor]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["lesson-plans"] });
  const save = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error("The plan is still loading");
      return api.put(`/lesson-plans/${id}`, {
        title: draft.title,
        weekStart: draft.weekStart,
        weekEnd: draft.weekEnd,
        objectives: draft.objectives || null,
        notes: draft.notes || null,
        items: draft.items.map((i) => ({
          date: i.date,
          topic: i.topic,
          objectives: i.objectives || null,
          activities: i.activities || null,
          resources: i.resources || null,
          assessment: i.assessment || null,
          homework: i.homework || null,
        })),
      });
    },
    onSuccess: () => {
      toast.success("Lesson plan saved");
      setLoadedFor(null); // pick up the server's copy after the refresh
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e, "Could not save the plan")),
  });
  const submit = useMutation({
    mutationFn: () => api.post(`/lesson-plans/${id}/submit`),
    onSuccess: () => {
      toast.success("Submitted for review");
      setLoadedFor(null);
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e, "Could not submit the plan")),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/lesson-plans/${id}`),
    onSuccess: () => {
      toast.success("Lesson plan deleted");
      navigate("/academics/lesson-plans");
    },
    onError: (e) => toast.error(apiMessage(e)),
  });

  if (q.isLoading)
    return (
      <div className="card p-10 text-center">
        <Loader2 className="mx-auto animate-spin text-slate-400" size={18} />
      </div>
    );
  if (q.isError || !d)
    return (
      <div className="card p-10 text-center text-sm text-rose-600">
        {apiMessage(q.error, "Could not load the lesson plan")}
      </div>
    );

  const edit = d.permissions.canEdit && !!draft;
  const patch = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((s) => (s ? { ...s, [key]: value } : s));
  const patchItem = (index: number, key: keyof PlanItem, value: string) =>
    setDraft((s) =>
      s
        ? {
            ...s,
            items: s.items.map((it, i) =>
              i === index ? { ...it, [key]: value } : it,
            ),
          }
        : s,
    );
  const addItem = () =>
    setDraft((s) => {
      if (!s) return s;
      const planned = addDaysIso(s.weekStart, Math.min(s.items.length, 6));
      const date = planned > s.weekEnd ? s.weekEnd : planned;
      return { ...s, items: [...s.items, emptyItem(date)] };
    });

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/academics/lesson-plans"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-brand-700"
        >
          <ArrowLeft size={16} />
          All lesson plans
        </Link>
        <div className="flex flex-wrap gap-2">
          {d.permissions.canReview && (
            <button className="btn-outline" onClick={() => setReviewing(true)}>
              <CheckCircle2 size={16} />
              Review plan
            </button>
          )}
          {d.permissions.canSubmit && (
            <button
              className="btn border border-brand-600 text-brand-700 hover:bg-brand-50"
              disabled={submit.isPending}
              onClick={() => submit.mutate()}
            >
              {submit.isPending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
              Submit for review
            </button>
          )}
          {edit && (
            <button
              className="btn-primary"
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Save size={15} />
              )}
              Save
            </button>
          )}
          {d.permissions.canDelete && (
            <button
              className="btn border border-rose-200 text-rose-700 hover:bg-rose-50"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Delete “${d.title}”?`)) remove.mutate();
              }}
            >
              <Trash2 size={15} />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink-950">
              {d.title}
            </h1>
            <StatusBadge status={d.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {d.planNo} · {d.className} {d.sectionName} · {d.subject} ·{" "}
            {fmtWeek(d.weekStart, d.weekEnd)}
          </p>
        </div>
        <div className="rounded-lg border border-line bg-white px-4 py-2 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Teacher
          </span>
          <p className="font-semibold">
            {d.teacher}{" "}
            <span className="text-xs font-normal text-slate-500">
              {d.teacherNo}
            </span>
          </p>
        </div>
      </div>

      {d.status === "RETURNED" && d.reviewNote && (
        <div className="card mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-bold">Returned for changes</p>
          <p className="mt-1">{d.reviewNote}</p>
        </div>
      )}
      {d.status === "APPROVED" && (
        <div className="card mb-4 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-bold">Approved</p>
          {d.reviewNote && <p className="mt-1">{d.reviewNote}</p>}
        </div>
      )}
      {d.status === "SUBMITTED" && (
        <div className="card mb-4 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Waiting for a coordinator to review this plan.
        </div>
      )}

      <div className="card mb-4 grid gap-4 p-4 sm:grid-cols-2">
        <Field label="Title">
          <input
            className="input mt-1.5 font-normal"
            value={draft?.title ?? ""}
            disabled={!edit}
            onChange={(e) => patch("title", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Week starts">
            <input
              type="date"
              className="input mt-1.5 font-normal"
              value={draft?.weekStart ?? ""}
              disabled={!edit}
              onChange={(e) => {
                const v = e.target.value;
                setDraft((s) =>
                  s
                    ? {
                        ...s,
                        weekStart: v,
                        weekEnd: s.weekEnd < v ? v : s.weekEnd,
                      }
                    : s,
                );
              }}
            />
          </Field>
          <Field label="Week ends">
            <input
              type="date"
              className="input mt-1.5 font-normal"
              value={draft?.weekEnd ?? ""}
              min={draft?.weekStart}
              disabled={!edit}
              onChange={(e) => patch("weekEnd", e.target.value)}
            />
          </Field>
        </div>
        <Field label="Weekly objectives">
          <textarea
            className="input mt-1.5 min-h-20 font-normal"
            value={draft?.objectives ?? ""}
            disabled={!edit}
            onChange={(e) => patch("objectives", e.target.value)}
            placeholder="What should the class understand by the end of the week?"
          />
        </Field>
        <Field label="Notes">
          <textarea
            className="input mt-1.5 min-h-20 font-normal"
            value={draft?.notes ?? ""}
            disabled={!edit}
            onChange={(e) => patch("notes", e.target.value)}
            placeholder="Resources needed, differentiation, reminders…"
          />
        </Field>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-bold">
          Lessons{" "}
          <span className="text-sm font-normal text-slate-500">
            ({draft?.items.length ?? 0})
          </span>
        </h2>
        {edit && (
          <button className="btn-outline" onClick={addItem}>
            <Plus size={15} />
            Add lesson
          </button>
        )}
      </div>

      {draft && draft.items.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">
          No lessons yet.{" "}
          {edit
            ? "Add at least one lesson, then submit the plan."
            : "The teacher has not added lessons."}
        </div>
      ) : (
        <div className="space-y-3">
          {draft?.items.map((item, index) => (
            <div key={index} className="card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  Lesson {index + 1}
                </span>
                {edit && (
                  <button
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Remove lesson ${index + 1}`}
                    onClick={() =>
                      setDraft((s) =>
                        s
                          ? {
                              ...s,
                              items: s.items.filter((_, i) => i !== index),
                            }
                          : s,
                      )
                    }
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                <Field label="Date">
                  <input
                    type="date"
                    className="input mt-1.5 font-normal"
                    value={item.date}
                    min={draft?.weekStart}
                    max={draft?.weekEnd}
                    disabled={!edit}
                    onChange={(e) =>
                      patchItem(index, "date", e.target.value)
                    }
                  />
                </Field>
                <Field label="Topic *">
                  <input
                    className="input mt-1.5 font-normal"
                    value={item.topic}
                    disabled={!edit}
                    onChange={(e) =>
                      patchItem(index, "topic", e.target.value)
                    }
                    placeholder="Equivalent fractions"
                  />
                </Field>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {(
                  [
                    ["objectives", "Learning objectives"],
                    ["activities", "Activities"],
                    ["resources", "Resources"],
                    ["assessment", "Assessment"],
                    ["homework", "Homework"],
                  ] as const
                ).map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    className={key === "objectives" ? "md:col-span-1" : ""}
                  >
                    <textarea
                      className="input mt-1.5 min-h-16 font-normal"
                      value={(item[key] as string) ?? ""}
                      disabled={!edit}
                      onChange={(e) => patchItem(index, key, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {reviewing && (
        <ReviewDialog
          title={d.title}
          onClose={() => setReviewing(false)}
          onDone={() => {
            setReviewing(false);
            setLoadedFor(null);
            refresh();
          }}
        />
      )}
    </>
  );
}

function ReviewDialog({
  title,
  onClose,
  onDone,
}: {
  title: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { id } = useParams();
  const [decision, setDecision] = useState<"APPROVED" | "RETURNED">("APPROVED");
  const [note, setNote] = useState("");
  const review = useMutation({
    mutationFn: () =>
      api.post(`/lesson-plans/${id}/review`, {
        decision,
        note: note || null,
      }),
    onSuccess: () => {
      toast.success(
        decision === "APPROVED" ? "Lesson plan approved" : "Returned to the teacher",
      );
      onDone();
    },
    onError: (e) => toast.error(apiMessage(e, "Could not review the plan")),
  });
  return (
    <div className="fixed inset-0 z-50 grid place-items-start overflow-y-auto bg-slate-900/50 p-4 sm:place-items-center">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          review.mutate();
        }}
        className="card w-full max-w-lg p-6"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Review lesson plan</h2>
            <p className="text-xs text-slate-500">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 hover:bg-slate-100"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 space-y-4">
          <Field label="Decision">
            <select
              className="input mt-1.5 font-normal"
              value={decision}
              onChange={(e) =>
                setDecision(e.target.value as typeof decision)
              }
            >
              <option value="APPROVED">Approve</option>
              <option value="RETURNED">Return for changes</option>
            </select>
          </Field>
          <Field label={decision === "RETURNED" ? "What must change? *" : "Comment"}>
            <textarea
              required={decision === "RETURNED"}
              className={cn("input mt-1.5 min-h-24 font-normal")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                decision === "RETURNED"
                  ? "Add the assessment activity for Thursday…"
                  : "Optional comment for the teacher"
              }
            />
          </Field>
          {decision === "RETURNED" && (
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <RotateCcw size={13} />
              The teacher can correct the plan and submit it again.
            </p>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className="btn border border-slate-300"
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="btn-primary" disabled={review.isPending}>
            {review.isPending && (
              <Loader2 size={15} className="animate-spin" />
            )}
            {decision === "APPROVED" ? "Approve plan" : "Return plan"}
          </button>
        </div>
      </form>
    </div>
  );
}
