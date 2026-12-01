import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
} from "lucide-react";
import { Fragment, useState } from "react";
import { PageHeader } from "@/components/common/PageHeader";
import { localToday } from "@/features/finance/shared";
import { useDebounced } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";

interface Entry {
  id: string;
  createdAt: string;
  user: { name: string; email: string } | null;
  action: string;
  entity: string;
  entityId: string | null;
  ipAddress: string | null;
  oldValues: unknown;
  newValues: unknown;
}
interface Paged {
  items: Entry[];
  total: number;
  page: number;
  pageSize: number;
}

const label = (a: string) =>
  a.charAt(0) + a.slice(1).toLowerCase().replace(/_/g, " ");

export default function AuditLogsPage() {
  const [q, setQ] = useState("");
  const [userId, setUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const dq = useDebounced(q);
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const actors = useQuery({
    queryKey: ["admin", "audit-actors"],
    queryFn: async () =>
      (
        await api.get<{ data: { id: string; fullName: string }[] }>(
          "/audit/actors",
        )
      ).data.data,
  });
  const params = {
    q: dq || undefined,
    userId: userId || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
    pageSize: 30,
  };
  const list = useQuery({
    queryKey: ["admin", "audit", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/audit", { params })).data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const has = (v: unknown) =>
    v !== null &&
    v !== undefined &&
    !(typeof v === "object" && Object.keys(v as object).length === 0);

  return (
    <>
      <PageHeader
        title="Audit Logs"
        subtitle="A record of who changed what, and when. Entries cannot be edited or deleted."
      />
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Action, record or record id"
            value={q}
            onChange={(e) => reset(setQ)(e.target.value)}
          />
        </div>
        <select
          className="input"
          value={userId}
          onChange={(e) => reset(setUserId)(e.target.value)}
          aria-label="Person"
        >
          <option value="">Everyone</option>
          {actors.data?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.fullName}
            </option>
          ))}
        </select>
        <input
          type="date"
          className="input"
          aria-label="From"
          max={to || localToday()}
          value={from}
          onChange={(e) => reset(setFrom)(e.target.value)}
        />
        <input
          type="date"
          className="input"
          aria-label="To"
          min={from}
          max={localToday()}
          value={to}
          onChange={(e) => reset(setTo)(e.target.value)}
        />
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["When", "Who", "What happened", "Record", "IP address"].map(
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
                <td colSpan={5} className="px-4 py-10 text-center">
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
                  colSpan={5}
                  className="px-4 py-10 text-center text-rose-600"
                >
                  {apiMessage(list.error, "Could not load")}
                </td>
              </tr>
            )}
            {d?.items.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No entries match.
                </td>
              </tr>
            )}
            {d?.items.map((a) => (
              <Fragment key={a.id}>
                <tr className="border-b border-line">
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    {a.user?.name ?? (
                      <span className="text-slate-400">System</span>
                    )}
                    {a.user && (
                      <span className="block text-xs text-slate-500">
                        {a.user.email}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      className="flex items-center gap-1 text-left font-semibold"
                      disabled={!has(a.oldValues) && !has(a.newValues)}
                      onClick={() => setOpen(open === a.id ? null : a.id)}
                    >
                      {(has(a.oldValues) || has(a.newValues)) && (
                        <ChevronDown
                          size={14}
                          className={cn(
                            "transition",
                            open === a.id && "rotate-180",
                          )}
                        />
                      )}
                      {label(a.action)}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {a.entity}
                    {a.entityId && (
                      <span className="block font-mono text-slate-400">
                        {a.entityId.slice(0, 14)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {a.ipAddress ?? "—"}
                  </td>
                </tr>
                {open === a.id && (
                  <tr className="border-b border-line bg-slate-50">
                    <td colSpan={5} className="px-6 py-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        {has(a.oldValues) && (
                          <div>
                            <p className="mb-1 text-xs font-semibold text-slate-500">
                              Before
                            </p>
                            <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 text-xs">
                              {JSON.stringify(a.oldValues, null, 2)}
                            </pre>
                          </div>
                        )}
                        {has(a.newValues) && (
                          <div>
                            <p className="mb-1 text-xs font-semibold text-slate-500">
                              {has(a.oldValues) ? "After" : "Details"}
                            </p>
                            <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 text-xs">
                              {JSON.stringify(a.newValues, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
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
    </>
  );
}
