import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, todayIso, useClasses, useDebounced } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import {
  AUDIENCE_LABEL,
  CalendarEvent,
  CalendarList,
  dateRange,
  datesCovered,
  EVENT_TYPES,
  EventType,
  eventTime,
  fmtDay,
  isoDay,
  monthGrid,
  TYPE_LABEL,
  TYPE_STYLE,
  useSections,
} from "./shared";

const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function AcademicCalendarPage() {
  const can = useAuth((s) => s.can);
  const { user, sessionId: storeSession } = useAuth();
  const [sessionId, setSessionId] = useState(storeSession ?? "");
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1));
  });
  const [view, setView] = useState<"month" | "list">("month");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [dialog, setDialog] = useState<{
    event: CalendarEvent | null;
    date?: string;
  } | null>(null);

  useEffect(() => {
    if (!sessionId && user?.sessions[0]) setSessionId(user.sessions[0].id);
  }, [sessionId, user]);

  const grid = useMemo(
    () => monthGrid(cursor.getUTCFullYear(), cursor.getUTCMonth()),
    [cursor],
  );
  const params = {
    sessionId: sessionId || undefined,
    from: isoDay(grid.start),
    to: isoDay(grid.end),
    type: type || undefined,
    q: dq || undefined,
  };
  const list = useQuery({
    queryKey: ["calendar", params],
    queryFn: async () =>
      (await api.get<{ data: CalendarList }>("/calendar", { params })).data
        .data,
  });
  const data = list.data;
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    data?.items.forEach((e) =>
      datesCovered(e.startDate.slice(0, 10), e.endDate.slice(0, 10)).forEach(
        (d) => {
          const rows = map.get(d) ?? [];
          rows.push(e);
          map.set(d, rows);
        },
      ),
    );
    map.forEach((rows) =>
      rows.sort(
        (a, b) =>
          Number(b.allDay) - Number(a.allDay) ||
          (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
          a.title.localeCompare(b.title),
      ),
    );
    return map;
  }, [data]);
  const monthLabel = cursor.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const move = (n: number) =>
    setCursor(
      new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + n, 1)),
    );

  return (
    <>
      <PageHeader
        title="Academic Calendar"
        subtitle="The school diary: holidays, exams, meetings, activities and parent evenings. Events can apply to the whole school, one class or one section."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input w-40 font-semibold"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              aria-label="Session"
            >
              <option value="">Active session</option>
              {user?.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {can("calendar", "CREATE") && (
              <button
                className="btn-primary"
                disabled={!sessionId && !data?.session}
                title={
                  !sessionId && !data?.session
                    ? "Create an academic session first"
                    : undefined
                }
                onClick={() => setDialog({ event: null, date: todayIso() })}
              >
                <Plus size={16} />
                New event
              </button>
            )}
          </div>
        }
      />

      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="rounded-md border border-line p-2 hover:bg-slate-50"
            onClick={() => move(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="min-w-40 rounded-md px-3 py-2 text-sm font-bold hover:bg-slate-50"
            onClick={() => {
              const n = new Date();
              setCursor(
                new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1)),
              );
            }}
          >
            {monthLabel}
          </button>
          <button
            type="button"
            className="rounded-md border border-line p-2 hover:bg-slate-50"
            onClick={() => move(1)}
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="relative min-w-52 flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Search events"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          className="input w-44"
          value={type}
          onChange={(e) => setType(e.target.value)}
          aria-label="Event type"
        >
          <option value="">All event types</option>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <div className="flex rounded-lg border border-line p-1">
          {(["month", "list"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-semibold capitalize",
                view === v
                  ? "bg-brand-600 text-white"
                  : "text-slate-600 hover:bg-slate-50",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-3 text-xs text-slate-600">
        {EVENT_TYPES.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", TYPE_STYLE[t].dot)} />
            {TYPE_LABEL[t]}
          </span>
        ))}
      </div>

      {list.isError && (
        <div className="card mb-4 p-6 text-center text-sm text-rose-600">
          {apiMessage(list.error, "Could not load the calendar")}
        </div>
      )}

      {view === "month" ? (
        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line bg-slate-50 text-center text-xs font-bold text-slate-500">
            {WEEK_DAYS.map((d) => (
              <div key={d} className="px-2 py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {grid.days.map((d) => {
              const events = byDate.get(d.date) ?? [];
              const today = d.date === todayIso();
              return (
                <div
                  key={d.date}
                  className={cn(
                    "group min-h-[122px] border-b border-r border-line p-1.5 last:border-r-0",
                    !d.inMonth && "bg-slate-50/60",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-bold",
                        today
                          ? "bg-brand-600 text-white"
                          : d.inMonth
                            ? "text-slate-700"
                            : "text-slate-400",
                      )}
                    >
                      {d.day}
                    </span>
                    {can("calendar", "CREATE") && (
                      <button
                        type="button"
                        className="rounded p-0.5 text-slate-400 opacity-0 hover:bg-slate-100 hover:text-slate-700 focus:opacity-100 group-hover:opacity-100"
                        aria-label={`Add an event on ${d.date}`}
                        onClick={() => setDialog({ event: null, date: d.date })}
                      >
                        <Plus size={13} />
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {events.slice(0, 3).map((e) => (
                      <button
                        key={`${d.date}-${e.id}`}
                        type="button"
                        onClick={() => setDialog({ event: e })}
                        className={cn(
                          "flex w-full items-center gap-1 truncate rounded border px-1.5 py-1 text-left text-[11px] font-semibold",
                          TYPE_STYLE[e.type].chip,
                          !e.isPublished && "border-dashed opacity-70",
                        )}
                        title={`${e.title} · ${eventTime(e)}`}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            TYPE_STYLE[e.type].dot,
                          )}
                        />
                        <span className="truncate">{e.title}</span>
                      </button>
                    ))}
                    {events.length > 3 && (
                      <button
                        type="button"
                        className="pl-1 text-[11px] font-semibold text-slate-500 hover:text-brand-700"
                        onClick={() => setView("list")}
                      >
                        +{events.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {list.isLoading && (
            <div className="p-8 text-center">
              <Loader2
                className="mx-auto animate-spin text-slate-400"
                size={18}
              />
            </div>
          )}
          {!list.isLoading && data?.items.length === 0 && (
            <div className="border-t border-line p-6 text-center text-sm text-slate-500">
              No events in this month. Use “New event” to add one.
            </div>
          )}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
              <tr>
                {["Date", "Event", "Type", "Applies to", "Time", "Location", ""].map(
                  (h) => (
                    <th key={h} className="whitespace-nowrap px-4 py-3">
                      {h}
                    </th>
                  ),
                )}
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
              {!list.isLoading && data?.items.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No events match these filters.
                  </td>
                </tr>
              )}
              {data?.items.map((e) => (
                <tr
                  key={e.id}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-slate-50/60"
                  onClick={() => setDialog({ event: e })}
                >
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-slate-600">
                    {dateRange(e.startDate, e.endDate)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold">{e.title}</span>
                    {!e.isPublished && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                        Draft
                      </span>
                    )}
                    {e.description && (
                      <span className="block max-w-md truncate text-xs text-slate-500">
                        {e.description}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        TYPE_STYLE[e.type].soft,
                      )}
                    >
                      {TYPE_LABEL[e.type]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    {e.audience === "SCHOOL"
                      ? AUDIENCE_LABEL.SCHOOL
                      : e.audience === "CLASS"
                        ? e.class?.name
                        : `${e.class?.name} · ${e.section?.name}`}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    {eventTime(e)}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {e.location ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} />
                        {e.location}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {can("calendar", "EDIT") && (
                      <Pencil size={14} className="inline text-slate-400" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <EventDialog
          event={dialog.event}
          date={dialog.date}
          sessionId={sessionId || data?.session?.id || ""}
          canEdit={can("calendar", "EDIT")}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function EventDialog({
  event,
  date,
  sessionId,
  canEdit,
  onClose,
}: {
  event: CalendarEvent | null;
  date?: string;
  sessionId: string;
  canEdit: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const classes = useClasses();
  const start = event ? event.startDate.slice(0, 10) : date ?? todayIso();
  const [f, setF] = useState({
    title: event?.title ?? "",
    description: event?.description ?? "",
    type: (event?.type ?? "OTHER") as EventType,
    startDate: start,
    endDate: event ? event.endDate.slice(0, 10) : start,
    allDay: event?.allDay ?? true,
    startTime: event?.startTime ?? "",
    endTime: event?.endTime ?? "",
    location: event?.location ?? "",
    audience: (event?.audience ?? "SCHOOL") as
      | "SCHOOL"
      | "CLASS"
      | "SECTION",
    classId: event?.class?.id ?? "",
    sectionId: event?.section?.id ?? "",
    isPublished: event?.isPublished ?? true,
  });
  const sections = useSections(
    f.audience === "SCHOOL" ? "" : f.classId,
  );
  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) =>
    setF((s) => ({ ...s, [key]: value }));
  const readonly = !!event && !canEdit;

  const save = useMutation<unknown, unknown, void>({
    mutationFn: () => {
      const audience = f.audience;
      const body = {
        title: f.title,
        description: f.description || null,
        type: f.type,
        startDate: f.startDate,
        endDate: f.endDate,
        allDay: f.allDay,
        startTime: f.allDay ? null : f.startTime || null,
        endTime: f.allDay ? null : f.endTime || null,
        location: f.location || null,
        audience,
        classId: audience === "SCHOOL" ? null : f.classId || null,
        sectionId: audience === "SECTION" ? f.sectionId || null : null,
        isPublished: f.isPublished,
      };
      return event
        ? api.put(`/calendar/${event.id}`, body)
        : api.post("/calendar", { ...body, sessionId });
    },
    onSuccess: () => {
      toast.success(event ? "Event updated" : "Event added to the calendar");
      qc.invalidateQueries({ queryKey: ["calendar"] });
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e, "Could not save the event")),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/calendar/${event!.id}`),
    onSuccess: () => {
      toast.success("Event deleted");
      qc.invalidateQueries({ queryKey: ["calendar"] });
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (readonly) return;
    if (!event && !sessionId) {
      toast.error("Select an academic session first");
      return;
    }
    save.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-start overflow-y-auto bg-slate-900/50 p-4 sm:place-items-center">
      <form
        onSubmit={submit}
        className="card w-full max-w-2xl p-6"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">
              {event ? (readonly ? event.title : "Edit event") : "New event"}
            </h2>
            {!event && (
              <p className="text-xs text-slate-500">
                Add it to the school diary.
              </p>
            )}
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

        <fieldset disabled={readonly} className="mt-4 space-y-4">
          <Field label="Title *">
            <input
              required
              className="input mt-1.5 font-normal"
              value={f.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="Parent–teacher meeting"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <select
                className="input mt-1.5 font-normal"
                value={f.type}
                onChange={(e) => set("type", e.target.value as EventType)}
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Applies to">
              <select
                className="input mt-1.5 font-normal"
                value={f.audience}
                onChange={(e) => {
                  const a = e.target.value as typeof f.audience;
                  setF((s) => ({
                    ...s,
                    audience: a,
                    classId: a === "SCHOOL" ? "" : s.classId,
                    sectionId: a === "SECTION" ? s.sectionId : "",
                  }));
                }}
              >
                <option value="SCHOOL">Whole school</option>
                <option value="CLASS">One class</option>
                <option value="SECTION">One section</option>
              </select>
            </Field>
          </div>

          {f.audience !== "SCHOOL" && (
            <div className="grid gap-3 sm:grid-cols-2">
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
                    }))
                  }
                >
                  <option value="">Select…</option>
                  {classes.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              {f.audience === "SECTION" && (
                <Field label="Section *">
                  <select
                    required
                    className="input mt-1.5 font-normal"
                    value={f.sectionId}
                    disabled={!f.classId}
                    onChange={(e) => set("sectionId", e.target.value)}
                  >
                    <option value="">Select…</option>
                    {sections.data
                      ?.filter((s) => s.isActive || s.id === f.sectionId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </Field>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Starts *">
              <input
                required
                type="date"
                className="input mt-1.5 font-normal"
                value={f.startDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setF((s) => ({
                    ...s,
                    startDate: v,
                    endDate: s.endDate < v ? v : s.endDate,
                  }));
                }}
              />
            </Field>
            <Field label="Ends *">
              <input
                required
                type="date"
                className="input mt-1.5 font-normal"
                min={f.startDate}
                value={f.endDate}
                onChange={(e) => set("endDate", e.target.value)}
              />
            </Field>
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={f.allDay}
              onChange={(e) => set("allDay", e.target.checked)}
            />
            All day
          </label>

          {!f.allDay && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start time *">
                <input
                  required
                  type="time"
                  className="input mt-1.5 font-normal"
                  value={f.startTime}
                  onChange={(e) => set("startTime", e.target.value)}
                />
              </Field>
              <Field label="End time *">
                <input
                  required
                  type="time"
                  className="input mt-1.5 font-normal"
                  value={f.endTime}
                  onChange={(e) => set("endTime", e.target.value)}
                />
              </Field>
            </div>
          )}

          <Field label="Location">
            <input
              className="input mt-1.5 font-normal"
              value={f.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder="Main hall"
            />
          </Field>

          <Field label="Description">
            <textarea
              className="input mt-1.5 min-h-20 font-normal"
              value={f.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Anything staff, students or parents should know."
            />
          </Field>

          {canEdit && (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={f.isPublished}
                onChange={(e) => set("isPublished", e.target.checked)}
              />
              Published (visible to staff without calendar editing rights)
            </label>
          )}
          {readonly && event && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              <p>
                <span className="font-semibold">When:</span>{" "}
                {dateRange(event.startDate, event.endDate)} · {eventTime(event)}
              </p>
              <p className="mt-1">
                <span className="font-semibold">Applies to:</span>{" "}
                {event.audience === "SCHOOL"
                  ? AUDIENCE_LABEL.SCHOOL
                  : event.audience === "CLASS"
                    ? event.class?.name
                    : `${event.class?.name} · ${event.section?.name}`}
              </p>
              <p className="mt-1">
                <span className="font-semibold">First day:</span>{" "}
                {fmtDay(event.startDate.slice(0, 10), {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>
          )}
        </fieldset>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <div>
            {event && canEdit && (
              <button
                type="button"
                className="btn border border-rose-200 text-rose-700 hover:bg-rose-50"
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm(`Delete “${event.title}”?`))
                    remove.mutate();
                }}
              >
                {remove.isPending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Trash2 size={15} />
                )}
                Delete
              </button>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn border border-slate-300"
              onClick={onClose}
            >
              {readonly ? "Close" : "Cancel"}
            </button>
            {!readonly && (
              <button className="btn-primary" disabled={save.isPending}>
                {save.isPending && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                {event ? "Save changes" : "Add event"}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
