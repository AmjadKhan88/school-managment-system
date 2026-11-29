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
import { PAY_METHODS } from "@/features/payroll/shared";
import { Field, fmtDate, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import {
  fmtMoney,
  Line,
  LineItems,
  useExpenseCategories,
  useSuppliers,
} from "./shared";

interface Purchase {
  id: string;
  purchaseNo: string;
  purchaseDate: string;
  supplier: string | null;
  invoiceNo: string | null;
  notes: string | null;
  total: string;
  status: "ACTIVE" | "CANCELLED";
  cancelReason: string | null;
  expense: { expenseNo: string; status: string } | null;
  lines: {
    item: string;
    unit: string;
    quantity: number;
    unitCost: string;
    lineTotal: string;
  }[];
}
interface Paged {
  items: Purchase[];
  total: number;
  page: number;
  pageSize: number;
}

export default function PurchasesPage() {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"new" | Purchase | null>(null);
  const dq = useDebounced(q);

  const params = {
    q: dq || undefined,
    status: status || undefined,
    page,
    pageSize: 20,
  };
  const list = useQuery({
    queryKey: ["inventory", "purchases", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/inventory/purchases", { params })).data
        .data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const cancel = useMutation({
    mutationFn: (v: { id: string; reason: string }) =>
      api.post(`/inventory/purchases/${v.id}/cancel`, { reason: v.reason }),
    onSuccess: () => {
      toast.success("Purchase cancelled. The stock was taken back out.");
      qc.invalidateQueries();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const askCancel = (p: Purchase) => {
    const reason = window.prompt(
      `Cancel ${p.purchaseNo}? The stock it added is taken back out${p.expense ? " and its expense is voided" : ""}. Reason:`,
    );
    if (reason && reason.trim().length >= 3)
      cancel.mutate({ id: p.id, reason: reason.trim() });
    else if (reason !== null)
      toast.error("Please give a reason of at least 3 characters");
  };

  return (
    <>
      <PageHeader
        title="Stock Purchases"
        subtitle="Buying stock adds it to the store. Payment can be recorded as an expense."
        actions={
          can("inventory", "CREATE") && (
            <button className="btn-primary" onClick={() => setDialog("new")}>
              <Plus size={16} />
              New purchase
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
            placeholder="Purchase no, invoice, supplier or item"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="input"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Status"
        >
          <option value="">All</option>
          <option value="ACTIVE">Active</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Purchase", "Supplier", "Total", "Expense", "Status"].map(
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
                  No purchases yet.
                </td>
              </tr>
            )}
            {d?.items.map((p) => (
              <Fragment key={p.id}>
                <tr
                  className={cn(
                    "border-b border-line",
                    p.status === "CANCELLED" && "text-slate-400",
                  )}
                >
                  <td className="px-4 py-3">
                    <button
                      className="flex items-center gap-1 font-semibold"
                      onClick={() => setOpen(open === p.id ? null : p.id)}
                    >
                      <ChevronDown
                        size={14}
                        className={cn(
                          "transition",
                          open === p.id && "rotate-180",
                        )}
                      />
                      {p.purchaseNo}
                    </button>
                    <span className="block pl-5 text-xs text-slate-500">
                      {fmtDate(p.purchaseDate)}
                      {p.invoiceNo ? ` · invoice ${p.invoiceNo}` : ""}
                    </span>
                  </td>
                  <td className="px-4 py-3">{p.supplier ?? "—"}</td>
                  <td className="px-4 py-3 font-semibold">
                    {fmtMoney(p.total)}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {p.expense ? (
                      <>
                        {p.expense.expenseNo}
                        <span className="block text-slate-500">
                          {p.expense.status.toLowerCase()}
                        </span>
                      </>
                    ) : p.status === "ACTIVE" ? (
                      <span className="text-amber-700">Not recorded</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        p.status === "ACTIVE"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-600",
                      )}
                    >
                      {p.status === "ACTIVE" ? "Active" : "Cancelled"}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">
                    <div className="inline-flex gap-1">
                      {p.status === "ACTIVE" &&
                        !p.expense &&
                        Number(p.total) > 0 &&
                        can("inventory", "EDIT") &&
                        can("expenses", "CREATE") && (
                          <button
                            className="rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                            onClick={() => setDialog(p)}
                          >
                            Record expense
                          </button>
                        )}
                      {p.status === "ACTIVE" && can("inventory", "APPROVE") && (
                        <button
                          className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          disabled={cancel.isPending}
                          onClick={() => askCancel(p)}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                {open === p.id && (
                  <tr className="border-b border-line bg-slate-50">
                    <td colSpan={6} className="px-6 py-3">
                      <table className="w-full text-xs">
                        <tbody>
                          {p.lines.map((l, i) => (
                            <tr key={i}>
                              <td className="py-0.5">{l.item}</td>
                              <td className="text-right">
                                {l.quantity} {l.unit}
                              </td>
                              <td className="text-right">
                                × {fmtMoney(l.unitCost)}
                              </td>
                              <td className="text-right font-semibold">
                                {fmtMoney(l.lineTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {p.notes && (
                        <p className="mt-2 text-xs text-slate-600">{p.notes}</p>
                      )}
                      {p.cancelReason && (
                        <p className="mt-2 text-xs text-rose-700">
                          Cancelled: {p.cancelReason}
                        </p>
                      )}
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
      {dialog === "new" && <NewPurchase onClose={() => setDialog(null)} />}
      {dialog && dialog !== "new" && (
        <PostDialog purchase={dialog} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

/** Method, date, category and reference for recording a purchase as an expense. */
function PaymentFields({
  f,
  setF,
}: {
  f: { categoryId: string; method: string; paidOn: string; reference: string };
  setF: (v: {
    categoryId: string;
    method: string;
    paidOn: string;
    reference: string;
  }) => void;
}) {
  const cats = useExpenseCategories();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Expense category *">
        <select
          required
          className="input mt-1.5 font-normal"
          value={f.categoryId}
          onChange={(e) => setF({ ...f, categoryId: e.target.value })}
        >
          <option value="">Select…</option>
          {cats.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Method *">
        <select
          className="input mt-1.5 font-normal"
          value={f.method}
          onChange={(e) => setF({ ...f, method: e.target.value })}
        >
          {PAY_METHODS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Paid on *">
        <input
          required
          type="date"
          max={localToday()}
          className="input mt-1.5 font-normal"
          value={f.paidOn}
          onChange={(e) => setF({ ...f, paidOn: e.target.value })}
        />
      </Field>
      <Field label="Payment reference">
        <input
          className="input mt-1.5 font-normal"
          value={f.reference}
          onChange={(e) => setF({ ...f, reference: e.target.value })}
        />
      </Field>
    </div>
  );
}

function NewPurchase({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const suppliers = useSuppliers();
  const [f, setF] = useState({
    supplierId: "",
    purchaseDate: localToday(),
    invoiceNo: "",
    notes: "",
  });
  const [lines, setLines] = useState<Line[]>([]);
  const [record, setRecord] = useState(false);
  const [pay, setPay] = useState({
    categoryId: "",
    method: "CASH",
    paidOn: localToday(),
    reference: "",
  });

  const save = useMutation({
    mutationFn: () =>
      api.post<{ data: { purchaseNo: string; expenseNo: string | null } }>(
        "/inventory/purchases",
        {
          ...f,
          supplierId: f.supplierId || undefined,
          lines: lines.map((l) => ({
            itemId: l.itemId,
            quantity: Number(l.quantity),
            unitCost: Number(l.unitCost || 0),
          })),
          post: record
            ? { ...pay, reference: pay.reference || undefined }
            : undefined,
        },
      ),
    onSuccess: (r) => {
      toast.success(
        `${r.data.data.purchaseNo} saved. Stock added${r.data.data.expenseNo ? `, expense ${r.data.data.expenseNo} recorded` : ""}.`,
      );
      qc.invalidateQueries();
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title="New purchase"
      wide
      onClose={onClose}
      onSubmit={() =>
        lines.length ? save.mutate() : toast.error("Add at least one item")
      }
      busy={save.isPending}
      submitLabel="Save purchase"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Supplier">
          <select
            className="input mt-1.5 font-normal"
            value={f.supplierId}
            onChange={(e) => setF({ ...f, supplierId: e.target.value })}
          >
            <option value="">None</option>
            {suppliers.data
              ?.filter((s) => s.isActive)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Purchase date *">
          <input
            required
            type="date"
            max={localToday()}
            className="input mt-1.5 font-normal"
            value={f.purchaseDate}
            onChange={(e) => setF({ ...f, purchaseDate: e.target.value })}
          />
        </Field>
        <Field label="Supplier invoice no">
          <input
            className="input mt-1.5 font-normal"
            value={f.invoiceNo}
            onChange={(e) => setF({ ...f, invoiceNo: e.target.value })}
          />
        </Field>
      </div>
      <LineItems lines={lines} setLines={setLines} withCost />
      <Field label="Notes">
        <input
          className="input mt-1.5 font-normal"
          value={f.notes}
          onChange={(e) => setF({ ...f, notes: e.target.value })}
        />
      </Field>
      {can("expenses", "CREATE") && (
        <div className="rounded-lg border border-line p-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={record}
              onChange={(e) => setRecord(e.target.checked)}
            />
            Also record the payment as an expense now
          </label>
          <p className="mt-1 text-xs text-slate-500">
            Leave unticked for a credit purchase. You can record the expense
            later when you pay the supplier.
          </p>
          {record && (
            <div className="mt-3">
              <PaymentFields f={pay} setF={setPay} />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function PostDialog({
  purchase,
  onClose,
}: {
  purchase: Purchase;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [pay, setPay] = useState({
    categoryId: "",
    method: "CASH",
    paidOn: localToday(),
    reference: purchase.invoiceNo ?? "",
  });
  const save = useMutation({
    mutationFn: () =>
      api.post<{ data: { expenseNo: string } }>(
        `/inventory/purchases/${purchase.id}/post`,
        { ...pay, reference: pay.reference || undefined },
      ),
    onSuccess: (r) => {
      toast.success(`Recorded as expense ${r.data.data.expenseNo}`);
      qc.invalidateQueries();
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title={`Record ${purchase.purchaseNo} as an expense`}
      onClose={onClose}
      onSubmit={() => save.mutate()}
      busy={save.isPending}
      submitLabel={`Record ${fmtMoney(purchase.total)}`}
    >
      <p className="text-sm text-slate-600">
        {purchase.supplier ?? "No supplier"} · {fmtMoney(purchase.total)}. It
        appears in Expenses, the Cash Book and the finance reports.
      </p>
      <PaymentFields f={pay} setF={setPay} />
    </Modal>
  );
}
