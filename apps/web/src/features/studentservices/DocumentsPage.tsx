import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, fmtDate, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { useAuth } from "@/store/auth";
import { cap, PickedStudent, sizeOf, StudentPicker } from "./shared";

const TYPES = [
  "BIRTH_CERTIFICATE",
  "B_FORM",
  "PREVIOUS_RESULT",
  "TRANSFER_CERTIFICATE",
  "OTHER",
];
interface Doc {
  id: string;
  type: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  student: { id: string; name: string; admissionNo: string };
}
interface Paged {
  items: Doc[];
  total: number;
  page: number;
  pageSize: number;
}

export default function DocumentsPage() {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const dq = useDebounced(q);
  const params = {
    q: dq || undefined,
    type: type || undefined,
    page,
    pageSize: 20,
  };
  const list = useQuery({
    queryKey: ["student-services", "documents", params],
    queryFn: async () =>
      (
        await api.get<{ data: Paged }>("/student-services/documents", {
          params,
        })
      ).data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/student-services/documents/${id}`),
    onSuccess: () => {
      toast.success("Document deleted");
      qc.invalidateQueries({ queryKey: ["student-services", "documents"] });
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const get = async (x: Doc) => {
    try {
      await downloadFile(
        `/student-services/documents/${x.id}/download`,
        {},
        x.fileName,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Download failed");
    }
  };

  return (
    <>
      <PageHeader
        title="Student Documents"
        subtitle="Birth certificates, B-forms, previous results and other papers, kept with each student."
        actions={
          can("students", "EDIT") && (
            <button className="btn-primary" onClick={() => setUploading(true)}>
              <Upload size={16} />
              Upload document
            </button>
          )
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
            placeholder="Student name or admission number"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="input"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          aria-label="Kind of document"
        >
          <option value="">All kinds</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {cap(t)}
            </option>
          ))}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Student", "Kind", "File", "Size", "Added"].map((h) => (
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
                  No documents yet.
                </td>
              </tr>
            )}
            {d?.items.map((x) => (
              <tr key={x.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-semibold">
                  {x.student.name}
                  <span className="block text-xs font-normal text-slate-500">
                    {x.student.admissionNo}
                  </span>
                </td>
                <td className="px-4 py-3">{cap(x.type)}</td>
                <td className="px-4 py-3">
                  <FileText
                    size={14}
                    className="mr-1.5 inline text-slate-400"
                  />
                  {x.fileName}
                </td>
                <td className="px-4 py-3">{sizeOf(x.sizeBytes)}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  {fmtDate(x.createdAt)}
                </td>
                <td className="px-4 py-2 text-right">
                  <div className="inline-flex gap-1">
                    <button
                      className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      onClick={() => get(x)}
                    >
                      <Download size={13} className="mr-1 inline" />
                      Download
                    </button>
                    {can("students", "DELETE") && (
                      <button
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete document"
                        onClick={() =>
                          window.confirm(`Delete ${x.fileName}?`) &&
                          del.mutate(x.id)
                        }
                      >
                        <Trash2 size={14} />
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
      {uploading && <UploadDialog onClose={() => setUploading(false)} />}
    </>
  );
}

function UploadDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [student, setStudent] = useState<PickedStudent | null>(null);
  const [type, setType] = useState("BIRTH_CERTIFICATE");
  const [file, setFile] = useState<File | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("studentId", student!.id);
      fd.append("type", type);
      fd.append("file", file!);
      return api.post("/student-services/documents", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: () => {
      toast.success("Document uploaded");
      qc.invalidateQueries({ queryKey: ["student-services", "documents"] });
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title="Upload a document"
      onClose={onClose}
      onSubmit={() =>
        student && file
          ? save.mutate()
          : toast.error("Choose the student and the file")
      }
      busy={save.isPending}
      submitLabel="Upload"
    >
      <Field label="Student *">
        <StudentPicker value={student} onChange={setStudent} />
      </Field>
      <Field label="Kind of document *">
        <select
          className="input mt-1.5 font-normal"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {cap(t)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="File * (PDF, JPG or PNG, up to 5 MB)">
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          className="input mt-1.5 font-normal"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </Field>
      <p className="text-xs text-slate-500">
        A file is checked by what it really contains, not only its name. A
        student can have up to 12 documents.
      </p>
    </Modal>
  );
}
