import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  DatabaseBackup,
  Download,
  FolderSearch,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { downloadFile } from "@/lib/download";
import { useAuth } from "@/store/auth";

type Kind = "MANUAL" | "SCHEDULED" | "PRE_RESTORE" | "IMPORTED";
interface Run {
  id: string;
  fileName: string;
  kind: Kind;
  status: "RUNNING" | "DONE" | "FAILED";
  encrypted: boolean;
  sizeBytes: number | null;
  tables: number | null;
  rows: number | null;
  note: string | null;
  error: string | null;
  createdByName: string | null;
  createdAt: string;
  finishedAt: string | null;
  restoredAt: string | null;
  restoredByName: string | null;
}
interface Data {
  items: Run[];
  settings: { enabled: boolean; hour: number; keep: number };
  serverTime: string;
  serverHour: number;
  encryption: boolean;
  totalBytes: number;
}

const KIND: Record<Kind, [string, string]> = {
  MANUAL: ["Manual", "bg-sky-100 text-sky-700"],
  SCHEDULED: ["Scheduled", "bg-emerald-100 text-emerald-700"],
  PRE_RESTORE: ["Before a restore", "bg-amber-100 text-amber-700"],
  IMPORTED: ["Copied in", "bg-violet-100 text-violet-700"],
};
const size = (b: number | null) =>
  b === null
    ? "—"
    : b < 1024 * 1024
      ? `${Math.max(1, Math.round(b / 1024))} KB`
      : `${(b / 1024 / 1024).toFixed(1)} MB`;
const when = (s: string) => new Date(s).toLocaleString();

export default function BackupPage() {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const [restore, setRestore] = useState<Run | null>(null);
  const q = useQuery({
    queryKey: ["admin", "backups"],
    queryFn: async () => (await api.get<{ data: Data }>("/backup")).data.data,
    refetchInterval: (query) =>
      query.state.data?.items.some((b) => b.status === "RUNNING")
        ? 3000
        : false, // while a backup is being written
  });
  const d = q.data;
  const refresh = () =>
    qc.invalidateQueries({ queryKey: ["admin", "backups"] });

  const create = useMutation({
    mutationFn: () => api.post("/backup", {}),
    onSuccess: () => {
      toast.success("Backup started");
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const scan = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          data: {
            added: string[];
            skipped: { file: string; reason: string }[];
          };
        }>("/backup/scan")
      ).data.data,
    onSuccess: (r) => {
      toast.success(
        r.added.length
          ? `Found ${r.added.length} backup file${r.added.length === 1 ? "" : "s"}`
          : "No new backup files in the folder",
      );
      r.skipped.forEach((s) =>
        toast.error(`${s.file}: ${s.reason}`, { duration: 8000 }),
      );
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const verify = useMutation({
    mutationFn: async (id: string) =>
      (
        await api.post<{
          data: { ok: boolean; error?: string; rows?: number; tables?: number };
        }>(`/backup/${id}/verify`)
      ).data.data,
    onSuccess: (r) =>
      r.ok
        ? toast.success(
            `The backup is intact: ${r.rows?.toLocaleString()} records in ${r.tables} tables`,
          )
        : toast.error(r.error ?? "The backup is damaged", { duration: 8000 }),
    onError: (e) => toast.error(apiMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.delete(`/backup/${id}`),
    onSuccess: () => {
      toast.success("Backup deleted");
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const download = async (b: Run) => {
    try {
      await downloadFile(`/backup/${b.id}/download`, {}, b.fileName);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Download failed");
    }
  };

  const last = d?.items.find((b) => b.status === "DONE");
  return (
    <>
      <PageHeader
        title="Backup and Restore"
        subtitle="Keep a copy of all school data, and put it back if something goes wrong."
        actions={
          <div className="flex gap-2">
            {can("backup", "CREATE") && (
              <button
                className="btn border border-slate-300"
                disabled={scan.isPending}
                onClick={() => scan.mutate()}
              >
                {scan.isPending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <FolderSearch size={16} />
                )}
                Scan folder
              </button>
            )}
            {can("backup", "CREATE") && (
              <button
                className="btn-primary"
                disabled={
                  create.isPending ||
                  !!d?.items.some((b) => b.status === "RUNNING")
                }
                onClick={() => create.mutate()}
              >
                {create.isPending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <DatabaseBackup size={16} />
                )}
                Back up now
              </button>
            )}
          </div>
        }
      />
      {q.isLoading && (
        <Loader2 className="mx-auto mt-10 animate-spin text-slate-400" />
      )}
      {q.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(q.error, "Could not load")}
        </div>
      )}

      {d && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500">
                Last backup
              </p>
              <p className="mt-0.5 text-base font-extrabold text-ink-950">
                {last ? when(last.createdAt) : "None yet"}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500">
                Stored on the server
              </p>
              <p className="mt-0.5 text-base font-extrabold text-ink-950">
                {d.items.filter((b) => b.status === "DONE").length} backups ·{" "}
                {size(d.totalBytes)}
              </p>
            </div>
            <div
              className={cn(
                "card p-4",
                !d.encryption && "border-amber-200 bg-amber-50",
              )}
            >
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Lock size={12} />
                Protection
              </p>
              <p className="mt-0.5 text-base font-extrabold text-ink-950">
                {d.encryption ? "Encrypted" : "Not encrypted"}
              </p>
              {!d.encryption && (
                <p className="text-xs text-amber-800">
                  Backup files hold every student, parent and staff record. Set
                  BACKUP_ENCRYPTION_KEY on the server to encrypt them.
                </p>
              )}
            </div>
          </div>

          <Schedule data={d} onSaved={refresh} />

          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
                <tr>
                  {["When", "Type", "Status", "Size", "Contents", "By"].map(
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
                {d.items.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      No backups yet. Press Back up now.
                    </td>
                  </tr>
                )}
                {d.items.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0">
                    <td className="whitespace-nowrap px-4 py-3">
                      {when(b.createdAt)}
                      <span className="block font-mono text-[11px] text-slate-400">
                        {b.fileName}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          KIND[b.kind][1],
                        )}
                      >
                        {KIND[b.kind][0]}
                      </span>
                      {b.encrypted && (
                        <Lock
                          size={12}
                          className="ml-1.5 inline text-slate-400"
                          aria-label="Encrypted"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {b.status === "RUNNING" && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                          <Loader2 size={13} className="animate-spin" />
                          Writing…
                        </span>
                      )}
                      {b.status === "DONE" && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Ready
                        </span>
                      )}
                      {b.status === "FAILED" && (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          Failed
                        </span>
                      )}
                      {b.error && (
                        <span className="block max-w-xs text-xs text-rose-600">
                          {b.error}
                        </span>
                      )}
                      {b.restoredAt && (
                        <span className="block text-[11px] text-amber-700">
                          Restored {when(b.restoredAt)}
                          {b.restoredByName ? ` by ${b.restoredByName}` : ""}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{size(b.sizeBytes)}</td>
                    <td className="px-4 py-3 text-xs">
                      {b.rows !== null
                        ? `${b.rows.toLocaleString()} records, ${b.tables} tables`
                        : "—"}
                      {b.note && (
                        <span className="block text-slate-500">{b.note}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {b.createdByName ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        {b.status === "DONE" && can("backup", "EXPORT") && (
                          <button
                            className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            onClick={() => download(b)}
                          >
                            <Download size={13} className="mr-1 inline" />
                            Download
                          </button>
                        )}
                        {b.status === "DONE" && (
                          <button
                            className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            disabled={verify.isPending}
                            onClick={() => verify.mutate(b.id)}
                          >
                            <ShieldCheck size={13} className="mr-1 inline" />
                            Verify
                          </button>
                        )}
                        {b.status === "DONE" && can("backup", "APPROVE") && (
                          <button
                            className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                            onClick={() => setRestore(b)}
                          >
                            <RotateCcw size={13} className="mr-1 inline" />
                            Restore
                          </button>
                        )}
                        {b.status !== "RUNNING" && can("backup", "DELETE") && (
                          <button
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Delete backup"
                            onClick={() =>
                              window.confirm(
                                `Delete ${b.fileName}? The file is removed from the server.`,
                              ) && del.mutate(b.id)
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
          </div>

          <div className="rounded-lg bg-slate-50 p-4 text-xs text-slate-600">
            <p className="font-semibold">Good to know</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                Backups are stored on this server. Download one regularly and
                keep it somewhere else, such as another computer or cloud drive.
              </li>
              <li>
                A backup holds the database only. Uploaded photos and documents
                are files on the server (the uploads folder), so copy that
                folder as well.
              </li>
              <li>
                To recover on a new server, copy the .sbk file into the server's
                backups folder, press Scan folder, then restore it.
              </li>
            </ul>
          </div>
        </div>
      )}
      {restore && (
        <RestoreDialog run={restore} onClose={() => setRestore(null)} />
      )}
    </>
  );
}

function Schedule({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const can = useAuth((s) => s.can);
  const [enabled, setEnabled] = useState(data.settings.enabled);
  const [hour, setHour] = useState(String(data.settings.hour));
  const [keep, setKeep] = useState(String(data.settings.keep));
  useEffect(() => {
    setEnabled(data.settings.enabled);
    setHour(String(data.settings.hour));
    setKeep(String(data.settings.keep));
  }, [data.settings.enabled, data.settings.hour, data.settings.keep]);
  const save = useMutation({
    mutationFn: () =>
      api.put("/backup/settings", {
        enabled,
        hour: Number(hour),
        keep: Number(keep),
      }),
    onSuccess: () => {
      toast.success("Schedule saved");
      onSaved();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const editable = can("backup", "EDIT");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="card p-5"
    >
      <h2 className="text-base font-bold text-ink-950">Daily backup</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end">
        <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="h-4 w-4"
            disabled={!editable}
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Back up every day
        </label>
        <Field label="From this hour (server clock)">
          <select
            disabled={!editable || !enabled}
            className="input mt-1.5 font-normal"
            value={hour}
            onChange={(e) => setHour(e.target.value)}
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, "0")}:00
              </option>
            ))}
          </select>
        </Field>
        <Field label="Keep the newest">
          <input
            type="number"
            min="1"
            max="90"
            disabled={!editable || !enabled}
            className="input mt-1.5 font-normal"
            value={keep}
            onChange={(e) => setKeep(e.target.value)}
          />
        </Field>
        {editable && (
          <button className="btn-primary" disabled={save.isPending}>
            {save.isPending && <Loader2 size={15} className="animate-spin" />}
            Save
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        The server clock now reads{" "}
        {new Date(data.serverTime).toLocaleTimeString()}. The backup runs once a
        day, as soon as the server is running at or after the chosen hour. Only
        scheduled backups beyond the newest {keep || "N"} are deleted. Manual
        backups are always kept until you delete them.
      </p>
    </form>
  );
}

function RestoreDialog({ run, onClose }: { run: Run; onClose: () => void }) {
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const go = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ data: { safetyBackup: string; rows: number } }>(
          `/backup/${run.id}/restore`,
          { password, confirm },
        )
      ).data.data,
    onSuccess: (r) => {
      toast.success(
        `Restored ${r.rows.toLocaleString()} records. Please sign in again.`,
        { duration: 6000 },
      );
      useAuth.getState().clear();
      setTimeout(() => window.location.assign("/login"), 1200);
    },
    onError: (e) => toast.error(apiMessage(e), { duration: 9000 }),
  });
  const ready = confirm === "RESTORE" && password.length > 0;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-start overflow-y-auto bg-slate-900/60 p-4 sm:place-items-center"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) go.mutate();
        }}
        className="card w-full max-w-lg border-rose-200 p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-rose-700">
            <AlertTriangle size={20} />
            Restore this backup?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-700">
          Backup from <strong>{when(run.createdAt)}</strong> (
          {run.rows?.toLocaleString()} records).
        </p>
        <ul className="mt-3 list-disc space-y-1 rounded-lg bg-rose-50 p-4 pl-8 text-sm text-rose-900">
          <li>
            <strong>Everything now in the system is replaced</strong> by what
            was in this backup. Anything entered since that time is lost:
            students, payments, attendance, marks, everything.
          </li>
          <li>
            <strong>Everyone is signed out</strong>, including you. Accounts
            created since the backup no longer exist.
          </li>
          <li>
            Uploaded photos and documents are not part of a backup and are not
            changed.
          </li>
          <li>
            A safety backup of the current data is made first, so you can undo
            this by restoring it. If anything fails, nothing is changed.
          </li>
        </ul>
        <div className="mt-4 space-y-4">
          <Field label="Type RESTORE to confirm">
            <input
              autoFocus
              className="input mt-1.5 font-mono font-normal"
              autoComplete="off"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <Field label="Your password">
            <input
              type="password"
              autoComplete="current-password"
              className="input mt-1.5 font-normal"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className="btn border border-slate-300"
            onClick={onClose}
            disabled={go.isPending}
          >
            Cancel
          </button>
          <button
            className="btn bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
            disabled={!ready || go.isPending}
          >
            {go.isPending ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Restoring… do not close this page
              </>
            ) : (
              "Restore now"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
