import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, Printer, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, useClasses } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { Card, IdCard } from "./IdCard";
import { imageToDataUrl } from "./shared";

interface Data {
  session: { id: string; name: string } | null;
  validUntil: string | null;
  truncated: boolean;
  cards: Card[];
}

export default function IdCardsPage() {
  const qc = useQueryClient();
  const { user, sessionId: current, can } = useAuth();
  const [sessionId, setSessionId] = useState(current ?? "");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [side, setSide] = useState<"front" | "back">("front");
  const classes = useClasses();
  const sections = useQuery({
    queryKey: ["/academics/sections", classId],
    enabled: !!classId,
    queryFn: async () =>
      (
        await api.get<{ data: { id: string; name: string }[] }>(
          "/academics/sections",
          { params: { classId } },
        )
      ).data.data,
  });

  const params = {
    sessionId: sessionId || undefined,
    classId: classId || undefined,
    sectionId: sectionId || undefined,
  };
  const q = useQuery({
    queryKey: ["student-services", "id-cards", params],
    enabled: !!classId,
    queryFn: async () =>
      (await api.get<{ data: Data }>("/student-services/id-cards", { params }))
        .data.data,
  });
  const d = q.data;
  const noPhoto = d?.cards.filter((c) => !c.photoUrl).length ?? 0;

  const photo = useMutation({
    mutationFn: async (v: { id: string; file: File }) =>
      api.post(`/student-services/students/${v.id}/photo`, {
        dataUrl: await imageToDataUrl(v.file, 240, 320),
      }),
    onSuccess: () => {
      toast.success("Photo saved");
      qc.invalidateQueries({ queryKey: ["student-services", "id-cards"] });
    },
    onError: (e) => toast.error(apiMessage(e, "Could not use that image")),
  });

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const print = (which: "front" | "back") => {
    const qs = new URLSearchParams({ side: which });
    if (sessionId) qs.set("sessionId", sessionId);
    if (picked.size) qs.set("ids", [...picked].join(","));
    else {
      qs.set("classId", classId);
      if (sectionId) qs.set("sectionId", sectionId);
    }
    window.open(`/print/id-cards?${qs.toString()}`, "_blank");
  };
  const school = {
    name: user?.school.name ?? "",
    logoUrl: user?.school.logoUrl ?? null,
    address: user?.school.address ?? null,
    phone: user?.school.phone ?? null,
  };

  return (
    <>
      <PageHeader
        title="Student ID Cards"
        subtitle="Check the cards, add any missing photos, then print on A4: nine cards to a sheet."
        actions={
          can("students", "VIEW") &&
          d &&
          d.cards.length > 0 && (
            <div className="flex gap-2">
              <button
                className="btn border border-slate-300"
                onClick={() => print("back")}
              >
                <Printer size={16} />
                Print backs
              </button>
              <button className="btn-primary" onClick={() => print("front")}>
                <Printer size={16} />
                Print fronts{picked.size ? ` (${picked.size})` : ""}
              </button>
            </div>
          )
        }
      />
      <div className="card mb-4 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Session">
          <select
            className="input mt-1.5 font-normal"
            value={sessionId}
            onChange={(e) => {
              setSessionId(e.target.value);
              setPicked(new Set());
            }}
          >
            {user?.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.isActive ? " (current)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Class *">
          <select
            className="input mt-1.5 font-normal"
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSectionId("");
              setPicked(new Set());
            }}
          >
            <option value="">Choose a class…</option>
            {classes.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Section">
          <select
            className="input mt-1.5 font-normal"
            disabled={!classId}
            value={sectionId}
            onChange={(e) => {
              setSectionId(e.target.value);
              setPicked(new Set());
            }}
          >
            <option value="">All sections</option>
            {sections.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Preview side">
          <select
            className="input mt-1.5 font-normal"
            value={side}
            onChange={(e) => setSide(e.target.value as "front" | "back")}
          >
            <option value="front">Front</option>
            <option value="back">Back</option>
          </select>
        </Field>
      </div>

      {!classId && (
        <div className="card p-8 text-center text-sm text-slate-500">
          Choose a class to see its cards.
        </div>
      )}
      {q.isLoading && (
        <Loader2 className="mx-auto mt-8 animate-spin text-slate-400" />
      )}
      {q.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(q.error, "Could not load")}
        </div>
      )}
      {d && d.cards.length === 0 && (
        <div className="card p-8 text-center text-sm text-slate-500">
          No active students are enrolled in this selection.
        </div>
      )}

      {d && d.cards.length > 0 && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={picked.size === d.cards.length}
                onChange={(e) =>
                  setPicked(
                    e.target.checked
                      ? new Set(d.cards.map((c) => c.id))
                      : new Set(),
                  )
                }
              />
              Select all
            </label>
            <span className="text-slate-500">
              {d.cards.length} students
              {picked.size ? `, ${picked.size} selected` : " (all will print)"}
            </span>
            {noPhoto > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                <TriangleAlert size={13} />
                {noPhoto} without a photo
              </span>
            )}
            {d.truncated && (
              <span className="text-xs text-amber-700">
                Showing the first 150. Print by section for the rest.
              </span>
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {d.cards.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-xl p-3",
                  picked.has(c.id) && "bg-brand-50 ring-2 ring-brand-500",
                )}
              >
                <IdCard
                  card={c}
                  school={school}
                  validUntil={d.validUntil}
                  side={side}
                />
                <div className="flex w-full items-center justify-between text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={picked.has(c.id)}
                      onChange={() => toggle(c.id)}
                    />
                    Print
                  </label>
                  {can("students", "EDIT") && (
                    <PhotoButton
                      hasPhoto={!!c.photoUrl}
                      busy={photo.isPending && photo.variables?.id === c.id}
                      onPick={(file) => photo.mutate({ id: c.id, file })}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function PhotoButton({
  hasPhoto,
  busy,
  onPick,
}: {
  hasPhoto: boolean;
  busy: boolean;
  onPick: (f: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = "";
        }}
      />
      <button
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold",
          hasPhoto
            ? "text-slate-600 hover:bg-slate-100"
            : "bg-amber-100 text-amber-800 hover:bg-amber-200",
        )}
        disabled={busy}
        onClick={() => ref.current?.click()}
      >
        {busy ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Camera size={13} />
        )}
        {hasPhoto ? "Change photo" : "Add photo"}
      </button>
    </>
  );
}
