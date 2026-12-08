import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Printer,
  Search,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { localToday } from "@/features/finance/shared";
import { Field, fmtDate, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { TITLE } from "./certificateText";
import { cap, PickedStudent, STATUS_PILL, StudentPicker } from "./shared";

interface Cert {
  id: string;
  certificateNo: string;
  type: string;
  issuedOn: string;
  purpose: string | null;
  status: "ISSUED" | "REVOKED";
  revokeReason: string | null;
  student: { name: string; admissionNo: string };
}
interface Paged {
  items: Cert[];
  total: number;
  page: number;
  pageSize: number;
}

export default function CertificatesPage() {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [issuing, setIssuing] = useState(false);
  const dq = useDebounced(q);
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };
  const params = {
    q: dq || undefined,
    type: type || undefined,
    status: status || undefined,
    page,
    pageSize: 20,
  };
  const list = useQuery({
    queryKey: ["student-services", "certificates", params],
    queryFn: async () =>
      (
        await api.get<{ data: Paged }>("/student-services/certificates", {
          params,
        })
      ).data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const revoke = useMutation({
    mutationFn: (v: { id: string; reason: string }) =>
      api.post(`/student-services/certificates/${v.id}/revoke`, {
        reason: v.reason,
      }),
    onSuccess: () => {
      toast.success("Certificate revoked");
      qc.invalidateQueries({ queryKey: ["student-services", "certificates"] });
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const askRevoke = (c: Cert) => {
    const reason = window.prompt(
      `Revoke ${c.certificateNo}? It will print as REVOKED. Reason:`,
    );
    if (reason && reason.trim().length >= 3)
      revoke.mutate({ id: c.id, reason: reason.trim() });
    else if (reason !== null)
      toast.error("Please give a reason of at least 3 characters");
  };

  return (
    <>
      <PageHeader
        title="Student Certificates"
        subtitle="Bonafide, character and school leaving certificates, each with its own number."
        actions={
          can("certificates", "CREATE") && (
            <button className="btn-primary" onClick={() => setIssuing(true)}>
              <Plus size={16} />
              Issue certificate
            </button>
          )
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
            placeholder="Number, name or admission no"
            value={q}
            onChange={(e) => reset(setQ)(e.target.value)}
          />
        </div>
        <select
          className="input"
          value={type}
          onChange={(e) => reset(setType)(e.target.value)}
          aria-label="Kind"
        >
          <option value="">All kinds</option>
          {Object.entries(TITLE).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value)}
          aria-label="Status"
        >
          <option value="">Issued and revoked</option>
          <option value="ISSUED">Issued</option>
          <option value="REVOKED">Revoked</option>
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Certificate", "Student", "Kind", "Issued", "Status"].map(
                (h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3">
                    {h}
                  </th>
                ),
              )}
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
                  No certificates yet.
                </td>
              </tr>
            )}
            {d?.items.map((c) => (
              <tr
                key={c.id}
                className={cn(
                  "border-b border-line last:border-0",
                  c.status === "REVOKED" && "text-slate-400",
                )}
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold">
                  {c.certificateNo}
                </td>
                <td className="px-4 py-3 font-semibold">
                  {c.student.name}
                  <span className="block text-xs font-normal text-slate-500">
                    {c.student.admissionNo}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {TITLE[c.type]}
                  {c.purpose && (
                    <span className="block text-xs text-slate-500">
                      for {c.purpose}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {fmtDate(c.issuedOn)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      STATUS_PILL[c.status],
                    )}
                  >
                    {cap(c.status)}
                  </span>
                  {c.revokeReason && (
                    <span className="block text-xs text-slate-500">
                      {c.revokeReason}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-right">
                  <div className="inline-flex gap-1">
                    <button
                      className="rounded-md px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                      onClick={() =>
                        window.open(`/print/certificates/${c.id}`, "_blank")
                      }
                    >
                      <Printer size={13} className="mr-1 inline" />
                      Print
                    </button>
                    {c.status === "ISSUED" &&
                      can("certificates", "APPROVE") && (
                        <button
                          className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          disabled={revoke.isPending}
                          onClick={() => askRevoke(c)}
                        >
                          Revoke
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
      {issuing && <IssueDialog onClose={() => setIssuing(false)} />}
    </>
  );
}

function IssueDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [type, setType] = useState("BONAFIDE");
  const [student, setStudent] = useState<PickedStudent | null>(null);
  const [f, setF] = useState({
    issuedOn: localToday(),
    purpose: "",
    conduct: "GOOD",
    leavingDate: "",
    leavingReason: "",
    remarks: "",
  });
  const save = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ data: { id: string; certificateNo: string } }>(
          "/student-services/certificates",
          { type, studentId: student!.id, ...f },
        )
      ).data.data,
    onSuccess: (r) => {
      toast.success(`${r.certificateNo} issued`);
      qc.invalidateQueries({ queryKey: ["student-services", "certificates"] });
      window.open(`/print/certificates/${r.id}`, "_blank");
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title="Issue a certificate"
      wide
      onClose={onClose}
      onSubmit={() =>
        student ? save.mutate() : toast.error("Choose a student")
      }
      busy={save.isPending}
      submitLabel="Issue and print"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind *">
          <select
            className="input mt-1.5 font-normal"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setStudent(null);
            }}
          >
            {Object.entries(TITLE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date of issue *">
          <input
            required
            type="date"
            max={localToday()}
            className="input mt-1.5 font-normal"
            value={f.issuedOn}
            onChange={(e) => setF({ ...f, issuedOn: e.target.value })}
          />
        </Field>
        <Field
          label={
            type === "BONAFIDE"
              ? "Student * (current students only)"
              : "Student *"
          }
          className="sm:col-span-2"
        >
          <StudentPicker
            value={student}
            onChange={setStudent}
            status={type === "BONAFIDE" ? "ACTIVE" : undefined}
          />
        </Field>
        {type === "CHARACTER" && (
          <Field label="Conduct *">
            <select
              className="input mt-1.5 font-normal"
              value={f.conduct}
              onChange={(e) => setF({ ...f, conduct: e.target.value })}
            >
              <option value="EXCELLENT">Excellent</option>
              <option value="VERY_GOOD">Very good</option>
              <option value="GOOD">Good</option>
              <option value="SATISFACTORY">Satisfactory</option>
            </select>
          </Field>
        )}
        {type === "SCHOOL_LEAVING" && (
          <>
            <Field label="Date the student left *">
              <input
                required
                type="date"
                className="input mt-1.5 font-normal"
                value={f.leavingDate}
                onChange={(e) => setF({ ...f, leavingDate: e.target.value })}
              />
            </Field>
            <Field label="Reason for leaving" className="sm:col-span-2">
              <input
                className="input mt-1.5 font-normal"
                maxLength={160}
                placeholder="Family moved to another city"
                value={f.leavingReason}
                onChange={(e) => setF({ ...f, leavingReason: e.target.value })}
              />
            </Field>
          </>
        )}
        {type !== "SCHOOL_LEAVING" && (
          <Field label="Purpose (printed on it)" className="sm:col-span-2">
            <input
              className="input mt-1.5 font-normal"
              maxLength={120}
              placeholder="admission to another school, a passport application…"
              value={f.purpose}
              onChange={(e) => setF({ ...f, purpose: e.target.value })}
            />
          </Field>
        )}
        <Field label="Remarks (printed on it)" className="sm:col-span-2">
          <input
            className="input mt-1.5 font-normal"
            maxLength={200}
            value={f.remarks}
            onChange={(e) => setF({ ...f, remarks: e.target.value })}
          />
        </Field>
      </div>
      <p className="text-xs text-slate-500">
        The wording is saved when you issue it, so a later reprint never
        changes, even if the student's class or the principal changes.
      </p>
    </Modal>
  );
}
