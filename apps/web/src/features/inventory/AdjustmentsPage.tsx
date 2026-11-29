import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Plus } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, fmtDate } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { Item, REASON_LABEL, useItemSearch } from "./shared";

interface Tx {
  id: string;
  quantity: number;
  balanceAfter: number;
  date: string;
  refNo: string | null;
  reason: string | null;
  note: string | null;
  item: { name: string; code: string; unit: string };
}
interface Paged {
  items: Tx[];
  total: number;
  page: number;
  pageSize: number;
}

export default function AdjustmentsPage() {
  const can = useAuth((s) => s.can);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(false);
  const params = { type: "ADJUSTMENT", page, pageSize: 25 };
  const list = useQuery({
    queryKey: ["inventory", "adjustments", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/inventory/transactions", { params }))
        .data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  return (
    <>
      <PageHeader
        title="Stock Adjustments"
        subtitle="After a count, fix the quantity here. Every correction is recorded with its reason."
        actions={
          can("inventory", "EDIT") && (
            <button className="btn-primary" onClick={() => setDialog(true)}>
              <Plus size={16} />
              New adjustment
            </button>
          )
        }
      />
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Date", "Item", "Change", "New stock", "Reason"].map((h) => (
                <th key={h} className="whitespace-nowrap px-4 py-3">
                  {h}
                </th>
              ))}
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
                  No adjustments yet.
                </td>
              </tr>
            )}
            {d?.items.map((t) => (
              <tr key={t.id} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-4 py-3">
                  {fmtDate(t.date)}
                  <span className="block text-xs text-slate-500">
                    {t.refNo}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {t.item.name}
                  <span className="block font-mono text-xs text-slate-500">
                    {t.item.code}
                  </span>
                </td>
                <td
                  className={cn(
                    "px-4 py-3 font-semibold",
                    t.quantity < 0 ? "text-rose-600" : "text-emerald-700",
                  )}
                >
                  {t.quantity > 0 ? "+" : ""}
                  {t.quantity} {t.item.unit}
                </td>
                <td className="px-4 py-3">{t.balanceAfter}</td>
                <td className="px-4 py-3">
                  {t.reason ? REASON_LABEL[t.reason] : "—"}
                  {t.note && (
                    <span className="block text-xs text-slate-500">
                      {t.note}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {d && d.total > d.pageSize && (
          <div className="flex items-center justify-end gap-1 border-t border-line px-4 py-3 text-sm text-slate-600">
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
        )}
      </div>
      {dialog && <AdjustDialog onClose={() => setDialog(false)} />}
    </>
  );
}

function AdjustDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [item, setItem] = useState<Item | null>(null);
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("COUNT");
  const [note, setNote] = useState("");
  const found = useItemSearch(item ? "" : search);
  const delta =
    item && counted !== "" ? Number(counted) - item.currentStock : null;

  const save = useMutation({
    mutationFn: () =>
      api.post("/inventory/adjustments", {
        itemId: item!.id,
        countedQty: Number(counted),
        reason,
        note: note || undefined,
      }),
    onSuccess: () => {
      toast.success("Stock adjusted");
      qc.invalidateQueries();
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title="New adjustment"
      onClose={onClose}
      onSubmit={() => item && save.mutate()}
      busy={save.isPending}
      submitLabel="Adjust stock"
    >
      {item ? (
        <div className="flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm">
          <span>
            <strong>{item.name}</strong> · system shows{" "}
            <strong>
              {item.currentStock} {item.unit}
            </strong>
          </span>
          <button
            type="button"
            className="text-xs font-semibold text-brand-700 hover:underline"
            onClick={() => {
              setItem(null);
              setCounted("");
            }}
          >
            Change
          </button>
        </div>
      ) : (
        <div>
          <Field label="Item *">
            <input
              autoFocus
              className="input mt-1.5 font-normal"
              placeholder="Search by name or code"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
          <ul className="mt-1 space-y-0.5">
            {found.data?.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                  onClick={() => setItem(i)}
                >
                  <span className="font-semibold">{i.name}</span>
                  <span className="text-xs text-slate-500">
                    {" "}
                    · {i.currentStock} {i.unit}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Field label="Quantity you counted *">
        <input
          required
          type="number"
          min="0"
          className="input mt-1.5 font-normal"
          value={counted}
          onChange={(e) => setCounted(e.target.value)}
        />
      </Field>
      {delta !== null && (
        <p
          className={cn(
            "text-sm font-semibold",
            delta === 0
              ? "text-slate-500"
              : delta < 0
                ? "text-rose-600"
                : "text-emerald-700",
          )}
        >
          {delta === 0
            ? "Matches the system. Nothing to adjust."
            : `This changes the stock by ${delta > 0 ? "+" : ""}${delta}.`}
        </p>
      )}
      <Field label="Reason *">
        <select
          className="input mt-1.5 font-normal"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          {Object.entries(REASON_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Field>
      <Field label={reason === "OTHER" ? "Explain *" : "Note"}>
        <input
          required={reason === "OTHER"}
          className="input mt-1.5 font-normal"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
    </Modal>
  );
}
