import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { Fragment, useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { localToday } from "@/features/finance/shared";
import { Field, fmtDate, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { Line, LineItems } from "./shared";

interface IssueRow {
  id: string;
  issueNo: string;
  issueDate: string;
  recipientType: string;
  recipientName: string;
  purpose: string | null;
  outstanding: boolean;
  lines: {
    id: string;
    item: string;
    unit: string;
    quantity: number;
    returnedQty: number;
  }[];
}
interface Paged {
  items: IssueRow[];
  total: number;
  page: number;
  pageSize: number;
}
const TYPES: [string, string][] = [
  ["STAFF", "Staff member"],
  ["DEPARTMENT", "Department"],
  ["CLASS", "Class"],
  ["OTHER", "Someone else"],
];

export default function IssuancePage() {
  const can = useAuth((s) => s.can);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"new" | IssueRow | null>(null);
  const dq = useDebounced(q);
  const params = { q: dq || undefined, page, pageSize: 20 };
  const list = useQuery({
    queryKey: ["inventory", "issues", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/inventory/issues", { params })).data
        .data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title="Stock Issuance"
        subtitle="Give stock to staff, departments or classes. Returns come back against the issue."
        actions={
          can("inventory", "CREATE") && (
            <button className="btn-primary" onClick={() => setDialog("new")}>
              <Plus size={16} />
              Issue stock
            </button>
          )
        }
      />
      <div className="card mb-4 p-4">
        <div className="relative max-w-md">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Issue no, recipient or item"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Issue", "Issued to", "Items", "Purpose"].map((h) => (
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
                <td colSpan={5} className="px-4 py-10 text-center">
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
                  colSpan={5}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  Nothing has been issued yet.
                </td>
              </tr>
            )}
            {d?.items.map((i) => (
              <Fragment key={i.id}>
                <tr className="border-b border-line">
                  <td className="px-4 py-3">
                    <button
                      className="flex items-center gap-1 font-semibold"
                      onClick={() => setOpen(open === i.id ? null : i.id)}
                    >
                      <ChevronDown
                        size={14}
                        className={cn(
                          "transition",
                          open === i.id && "rotate-180",
                        )}
                      />
                      {i.issueNo}
                    </button>
                    <span className="block pl-5 text-xs text-slate-500">
                      {fmtDate(i.issueDate)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {i.recipientName}
                    <span className="block text-xs text-slate-500">
                      {TYPES.find((t) => t[0] === i.recipientType)?.[1]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {i.lines.length} item{i.lines.length === 1 ? "" : "s"}
                    {i.outstanding && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                        Not all returned
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{i.purpose ?? "—"}</td>
                  <td className="px-4 py-2 text-right">
                    {i.outstanding && can("inventory", "EDIT") && (
                      <button
                        className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        onClick={() => setDialog(i)}
                      >
                        Return
                      </button>
                    )}
                  </td>
                </tr>
                {open === i.id && (
                  <tr className="border-b border-line bg-slate-50">
                    <td colSpan={5} className="px-6 py-3">
                      <table className="w-full text-xs">
                        <tbody>
                          {i.lines.map((l) => (
                            <tr key={l.id}>
                              <td className="py-0.5">{l.item}</td>
                              <td className="text-right">
                                {l.quantity} {l.unit} issued
                              </td>
                              <td className="text-right">
                                {l.returnedQty} returned
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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
      {dialog === "new" && <NewIssue onClose={() => setDialog(null)} />}
      {dialog && dialog !== "new" && (
        <ReturnDialog issue={dialog} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

function NewIssue({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [type, setType] = useState("STAFF");
  const [name, setName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState(localToday());
  const [purpose, setPurpose] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const ds = useDebounced(search.trim());
  const found = useQuery({
    queryKey: ["inventory", "employee-search", ds],
    enabled: type === "STAFF" && ds.length >= 2 && !employeeId,
    queryFn: async () =>
      (
        await api.get<{ data: { id: string; name: string; detail: string }[] }>(
          "/inventory/employee-search",
          { params: { q: ds } },
        )
      ).data.data,
  });

  const save = useMutation({
    mutationFn: () =>
      api.post<{ data: { issueNo: string } }>("/inventory/issues", {
        recipientType: type,
        recipientName: name,
        employeeId: employeeId || undefined,
        issueDate: date,
        purpose: purpose || undefined,
        lines: lines.map((l) => ({
          itemId: l.itemId,
          quantity: Number(l.quantity),
        })),
      }),
    onSuccess: (r) => {
      toast.success(`${r.data.data.issueNo} issued`);
      qc.invalidateQueries();
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title="Issue stock"
      wide
      onClose={onClose}
      onSubmit={() =>
        !lines.length
          ? toast.error("Add at least one item")
          : !name
            ? toast.error("Say who it is for")
            : save.mutate()
      }
      busy={save.isPending}
      submitLabel="Issue"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Issued to *">
          <select
            className="input mt-1.5 font-normal"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setName("");
              setEmployeeId("");
              setSearch("");
            }}
          >
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        {type === "STAFF" ? (
          <div className="sm:col-span-2">
            <Field label="Staff member *">
              {employeeId ? (
                <div className="mt-1.5 flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm">
                  <span>{name}</span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-brand-700 hover:underline"
                    onClick={() => {
                      setEmployeeId("");
                      setName("");
                    }}
                  >
                    Change
                  </button>
                </div>
              ) : (
                <input
                  className="input mt-1.5 font-normal"
                  placeholder="Name or employee number"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
            </Field>
            {!employeeId && (
              <ul className="mt-1 space-y-0.5">
                {found.data?.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                      onClick={() => {
                        setEmployeeId(p.id);
                        setName(p.name);
                      }}
                    >
                      <span className="font-semibold">{p.name}</span>
                      <span className="text-xs text-slate-500">
                        {" "}
                        · {p.detail}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <Field
            label={
              type === "CLASS"
                ? "Class *"
                : type === "DEPARTMENT"
                  ? "Department *"
                  : "Name *"
            }
            className="sm:col-span-2"
          >
            <input
              required
              className="input mt-1.5 font-normal"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        )}
        <Field label="Date *">
          <input
            required
            type="date"
            max={localToday()}
            className="input mt-1.5 font-normal"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="Purpose" className="sm:col-span-2">
          <input
            className="input mt-1.5 font-normal"
            placeholder="optional"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
          />
        </Field>
      </div>
      <LineItems lines={lines} setLines={setLines} />
    </Modal>
  );
}

function ReturnDialog({
  issue,
  onClose,
}: {
  issue: IssueRow;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [qty, setQty] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () =>
      api.post(`/inventory/issues/${issue.id}/return`, {
        lines: Object.entries(qty)
          .filter(([, v]) => Number(v) > 0)
          .map(([lineId, v]) => ({ lineId, quantity: Number(v) })),
      }),
    onSuccess: () => {
      toast.success("Returned to stock");
      qc.invalidateQueries();
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const any = Object.values(qty).some((v) => Number(v) > 0);
  return (
    <Modal
      title={`Return stock: ${issue.issueNo}`}
      onClose={onClose}
      onSubmit={() =>
        any ? save.mutate() : toast.error("Enter a quantity to return")
      }
      busy={save.isPending}
      submitLabel="Return to stock"
    >
      <p className="text-sm text-slate-600">
        {issue.recipientName}. Enter how many of each item are coming back.
      </p>
      <ul className="divide-y divide-line">
        {issue.lines
          .filter((l) => l.returnedQty < l.quantity)
          .map((l) => (
            <li
              key={l.id}
              className="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <span>
                {l.item}
                <span className="block text-xs text-slate-500">
                  {l.quantity - l.returnedQty} {l.unit} still out
                </span>
              </span>
              <input
                type="number"
                min="0"
                max={l.quantity - l.returnedQty}
                className="input w-24 py-1"
                aria-label={`Quantity of ${l.item} to return`}
                value={qty[l.id] ?? ""}
                onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })}
              />
            </li>
          ))}
      </ul>
    </Modal>
  );
}
