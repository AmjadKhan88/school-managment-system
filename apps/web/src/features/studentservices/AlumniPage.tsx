import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { useAuth } from "@/store/auth";
import { PickedStudent, StudentPicker } from "./shared";

interface Alumnus {
  id: string;
  studentId: string;
  name: string;
  admissionNo: string;
  fatherName: string;
  graduationYear: number;
  lastClass: string | null;
  occupation: string | null;
  organization: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  achievements: string | null;
  notes: string | null;
  canContact: boolean;
}
interface Paged {
  items: Alumnus[];
  total: number;
  page: number;
  pageSize: number;
  years: { year: number; count: number }[];
}

export default function AlumniPage() {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Alumnus | "new" | null>(null);
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(q);
  const params = {
    q: dq || undefined,
    year: year || undefined,
    page,
    pageSize: 20,
  };
  const list = useQuery({
    queryKey: ["student-services", "alumni", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/student-services/alumni", { params }))
        .data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/student-services/alumni/${id}`),
    onSuccess: () => {
      toast.success("Removed from the register");
      qc.invalidateQueries({ queryKey: ["student-services", "alumni"] });
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const exportXlsx = async () => {
    setExporting(true);
    try {
      await downloadFile(
        "/student-services/alumni/export",
        { q: params.q, year: params.year },
        "alumni.xlsx",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Alumni Management"
        subtitle="Keep in touch with students who have passed out."
        actions={
          <div className="flex gap-2">
            {can("alumni", "EXPORT") && (
              <button
                className="btn border border-slate-300"
                onClick={exportXlsx}
                disabled={exporting}
              >
                {exporting ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <FileSpreadsheet size={16} />
                )}
                Export Excel
              </button>
            )}
            {can("alumni", "CREATE") && (
              <button className="btn-primary" onClick={() => setDialog("new")}>
                <Plus size={16} />
                Add alumnus
              </button>
            )}
          </div>
        }
      />
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Name, job, organisation or city"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="input"
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setPage(1);
          }}
          aria-label="Graduation year"
        >
          <option value="">All years</option>
          {d?.years.map((y) => (
            <option key={y.year} value={y.year}>
              {y.year} ({y.count})
            </option>
          ))}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Alumnus", "Year", "Now", "City", "Contact"].map((h) => (
                <th key={h} className="whitespace-nowrap px-4 py-3">
                  {h}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {list.isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-slate-400"
                    size={18}
                  />
                </td>
              </tr>
            )}
            {d?.items.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No alumni yet. Add students from the passed-out archive.
                </td>
              </tr>
            )}
            {d?.items.map((a) => (
              <tr key={a.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-semibold">
                  {a.name}
                  <span className="block text-xs font-normal text-slate-500">
                    {a.admissionNo}
                    {a.lastClass ? ` · left from ${a.lastClass}` : ""}
                  </span>
                </td>
                <td className="px-4 py-3">{a.graduationYear}</td>
                <td className="px-4 py-3">
                  {a.occupation ?? "—"}
                  {a.organization && (
                    <span className="block text-xs text-slate-500">
                      {a.organization}
                    </span>
                  )}
                  {a.achievements && (
                    <span
                      className="block max-w-xs truncate text-xs text-slate-400"
                      title={a.achievements}
                    >
                      {a.achievements}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{a.city ?? "—"}</td>
                <td className="px-4 py-3 text-xs">
                  {a.canContact ? (
                    <>
                      {a.phone ?? "—"}
                      {a.email && (
                        <span className="block text-slate-500">{a.email}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-400">
                      Prefers not to be contacted
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-right">
                  <div className="inline-flex gap-1">
                    {can("alumni", "EDIT") && (
                      <button
                        className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
                        onClick={() => setDialog(a)}
                        aria-label={`Edit ${a.name}`}
                      >
                        <Pencil size={15} />
                      </button>
                    )}
                    {can("alumni", "DELETE") && (
                      <button
                        className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove ${a.name}`}
                        onClick={() =>
                          window.confirm(
                            `Remove ${a.name} from the alumni register? The student record is not affected.`,
                          ) && remove.mutate(a.id)
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {d && d.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-slate-600">
            <span>
              Showing {(d.page - 1) * d.pageSize + 1}–
              {Math.min(d.page * d.pageSize, d.total)} of {d.total}
            </span>
            <div className="flex items-center gap-1">
              <button
                className="rounded-md p-2 hover:bg-slate-100 disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2">
                Page {page} of {pages}
              </span>
              <button
                className="rounded-md p-2 hover:bg-slate-100 disabled:opacity-40"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      {dialog && (
        <AlumniDialog
          alumnus={dialog === "new" ? null : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function AlumniDialog({
  alumnus,
  onClose,
}: {
  alumnus: Alumnus | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [student, setStudent] = useState<PickedStudent | null>(null);
  const [f, setF] = useState({
    graduationYear: alumnus ? String(alumnus.graduationYear) : "",
    lastClass: alumnus?.lastClass ?? "",
    occupation: alumnus?.occupation ?? "",
    organization: alumnus?.organization ?? "",
    city: alumnus?.city ?? "",
    phone: alumnus?.phone ?? "",
    email: alumnus?.email ?? "",
    achievements: alumnus?.achievements ?? "",
    notes: alumnus?.notes ?? "",
    canContact: alumnus?.canContact ?? true,
  });
  const set =
    (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF((s) => ({ ...s, [k]: e.target.value }));
  const pick = (s: PickedStudent | null) => {
    setStudent(s);
    if (s)
      setF((x) => ({
        ...x,
        graduationYear: x.graduationYear || (s.year ? String(s.year) : ""),
        lastClass: x.lastClass || s.lastClass,
      }));
  };
  const save = useMutation<void, unknown>({
    mutationFn: async () => {
      if (alumnus) {
        await api.put(`/student-services/alumni/${alumnus.id}`, f);
      } else {
        await api.post("/student-services/alumni", {
          studentId: student!.id,
          ...f,
        });
      }
    },
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["student-services", "alumni"] });
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title={alumnus ? `Edit ${alumnus.name}` : "Add an alumnus"}
      wide
      onClose={onClose}
      onSubmit={() =>
        alumnus || student ? save.mutate() : toast.error("Choose a student")
      }
      busy={save.isPending}
    >
      {!alumnus && (
        <Field label="Passed-out student *">
          <StudentPicker
            value={student}
            onChange={pick}
            candidates="alumni"
            placeholder="Search passed-out students"
          />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Graduation year *">
          <input
            required
            type="number"
            min="1950"
            className="input mt-1.5 font-normal"
            value={f.graduationYear}
            onChange={set("graduationYear")}
          />
        </Field>
        <Field label="Last class">
          <input
            className="input mt-1.5 font-normal"
            value={f.lastClass}
            onChange={set("lastClass")}
          />
        </Field>
        <Field label="Doing now (study or job)">
          <input
            className="input mt-1.5 font-normal"
            placeholder="Student of engineering, Teacher…"
            value={f.occupation}
            onChange={set("occupation")}
          />
        </Field>
        <Field label="University or organisation">
          <input
            className="input mt-1.5 font-normal"
            value={f.organization}
            onChange={set("organization")}
          />
        </Field>
        <Field label="City">
          <input
            className="input mt-1.5 font-normal"
            value={f.city}
            onChange={set("city")}
          />
        </Field>
        <Field label="Phone">
          <input
            className="input mt-1.5 font-normal"
            value={f.phone}
            onChange={set("phone")}
          />
        </Field>
        <Field label="Email" className="sm:col-span-2">
          <input
            type="email"
            className="input mt-1.5 font-normal"
            value={f.email}
            onChange={set("email")}
          />
        </Field>
        <Field label="Achievements" className="sm:col-span-2">
          <textarea
            rows={2}
            maxLength={500}
            className="input mt-1.5 font-normal"
            value={f.achievements}
            onChange={set("achievements")}
          />
        </Field>
        <Field label="Notes (for school staff)" className="sm:col-span-2">
          <input
            className="input mt-1.5 font-normal"
            value={f.notes}
            onChange={set("notes")}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={f.canContact}
          onChange={(e) => setF({ ...f, canContact: e.target.checked })}
        />
        The school may contact this person
      </label>
    </Modal>
  );
}
