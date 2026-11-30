import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, fmtDate, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { fmtMoney, Item, TYPE_LABEL, useCategories } from "./shared";

interface Paged {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
}
interface Ledger {
  id: string;
  type: string;
  quantity: number;
  balanceAfter: number;
  date: string;
  refNo: string | null;
  reason: string | null;
  note: string | null;
}

export default function ItemsPage() {
  const can = useAuth((s) => s.can);
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [low, setLow] = useState(false);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Item | "new" | null>(null);
  const [ledger, setLedger] = useState<Item | null>(null);
  const dq = useDebounced(q);
  const categories = useCategories();
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const sum = useQuery({
    queryKey: ["inventory", "summary"],
    queryFn: async () =>
      (
        await api.get<{
          data: { items: number; lowStock: number; stockValue: string };
        }>("/inventory/summary")
      ).data.data,
  });
  const params = {
    q: dq || undefined,
    categoryId: categoryId || undefined,
    status: status || undefined,
    low: low ? "yes" : undefined,
    page,
    pageSize: 20,
  };
  const list = useQuery({
    queryKey: ["inventory", "items", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/inventory/items", { params })).data
        .data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title="Inventory Items"
        subtitle="Everything the school keeps in stock."
        actions={
          can("inventory", "CREATE") && (
            <button className="btn-primary" onClick={() => setDialog("new")}>
              <Plus size={16} />
              Add item
            </button>
          )
        }
      />
      {sum.data && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="card p-3">
            <p className="text-xs font-semibold text-slate-500">Active items</p>
            <p className="mt-0.5 text-xl font-extrabold text-ink-950">
              {sum.data.items}
            </p>
          </div>
          <button
            className={cn("card p-3 text-left", low && "ring-2 ring-brand-500")}
            onClick={() => reset(setLow)(!low)}
          >
            <p className="text-xs font-semibold text-slate-500">Low on stock</p>
            <p
              className={cn(
                "mt-0.5 text-xl font-extrabold",
                sum.data.lowStock > 0 ? "text-rose-600" : "text-ink-950",
              )}
            >
              {sum.data.lowStock}
            </p>
          </button>
          <div className="card p-3">
            <p className="text-xs font-semibold text-slate-500">
              Stock value (estimate)
            </p>
            <p className="mt-0.5 text-xl font-extrabold text-ink-950">
              {fmtMoney(sum.data.stockValue)}
            </p>
          </div>
        </div>
      )}
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-3">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Name, code or location"
            value={q}
            onChange={(e) => reset(setQ)(e.target.value)}
          />
        </div>
        <select
          className="input"
          value={categoryId}
          onChange={(e) => reset(setCategoryId)(e.target.value)}
          aria-label="Category"
        >
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value)}
          aria-label="Status"
        >
          <option value="">Active and inactive</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {[
                "Item",
                "Category",
                "In stock",
                "Minimum",
                "Last cost",
                "Location",
              ].map((h) => (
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
                <td colSpan={7} className="px-4 py-10 text-center">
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
                  colSpan={7}
                  className="px-4 py-10 text-center text-rose-600"
                >
                  {apiMessage(list.error, "Could not load")}
                </td>
              </tr>
            )}
            {d?.items.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No items match.
                </td>
              </tr>
            )}
            {d?.items.map((i) => (
              <tr
                key={i.id}
                className={cn(
                  "border-b border-line last:border-0",
                  !i.isActive && "text-slate-400",
                )}
              >
                <td className="px-4 py-3">
                  <span className="font-semibold">{i.name}</span>
                  <span className="block font-mono text-xs text-slate-500">
                    {i.code}
                  </span>
                </td>
                <td className="px-4 py-3">{i.category.name}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <strong className={i.low ? "text-rose-600" : ""}>
                    {i.currentStock}
                  </strong>{" "}
                  {i.unit}
                  {i.low && (
                    <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                      Low
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{i.minStock || "—"}</td>
                <td className="px-4 py-3">
                  {i.lastUnitCost ? fmtMoney(i.lastUnitCost) : "—"}
                </td>
                <td className="px-4 py-3">{i.location ?? "—"}</td>
                <td className="px-4 py-2 text-right">
                  <div className="inline-flex gap-1">
                    <button
                      className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      onClick={() => setLedger(i)}
                    >
                      <History size={13} className="mr-1 inline" />
                      History
                    </button>
                    {can("inventory", "EDIT") && (
                      <button
                        className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
                        onClick={() => setDialog(i)}
                        aria-label={`Edit ${i.name}`}
                      >
                        <Pencil size={15} />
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
        <ItemDialog
          item={dialog === "new" ? null : dialog}
          onClose={() => setDialog(null)}
        />
      )}
      {ledger && <LedgerDialog item={ledger} onClose={() => setLedger(null)} />}
    </>
  );
}

function ItemDialog({
  item,
  onClose,
}: {
  item: Item | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const categories = useCategories();
  const [f, setF] = useState({
    name: item?.name ?? "",
    categoryId: item?.category.id ?? "",
    unit: item?.unit ?? "pcs",
    minStock: item ? String(item.minStock) : "0",
    location: item?.location ?? "",
    description: item?.description ?? "",
    openingStock: "",
    openingCost: "",
    isActive: item?.isActive ?? true,
  });
  const set =
    (k: keyof typeof f) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      setF((s) => ({ ...s, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: async () => {
      const { openingStock, openingCost, ...rest } = f;
      if (item) {
        await api.put(`/inventory/items/${item.id}`, rest);
      } else {
        await api.post("/inventory/items", {
          ...rest,
          openingStock,
          openingCost,
        });
      }
    },
    onSuccess: () => {
      toast.success("Item saved");
      qc.invalidateQueries({ queryKey: ["inventory"] });
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title={item ? "Edit item" : "Add item"}
      wide
      onClose={onClose}
      onSubmit={() => save.mutate()}
      busy={save.isPending}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name *" className="sm:col-span-2">
          <input
            required
            className="input mt-1.5 font-normal"
            value={f.name}
            onChange={set("name")}
          />
        </Field>
        <Field label="Category *">
          <select
            required
            className="input mt-1.5 font-normal"
            value={f.categoryId}
            onChange={set("categoryId")}
          >
            <option value="">Select…</option>
            {categories.data
              ?.filter((c) => c.isActive || c.id === f.categoryId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Unit *">
          <input
            required
            className="input mt-1.5 font-normal"
            placeholder="pcs, box, ream…"
            value={f.unit}
            onChange={set("unit")}
          />
        </Field>
        <Field label="Minimum level (alert at or below)">
          <input
            type="number"
            min="0"
            className="input mt-1.5 font-normal"
            value={f.minStock}
            onChange={set("minStock")}
          />
        </Field>
        <Field label="Where it is kept">
          <input
            className="input mt-1.5 font-normal"
            placeholder="Store room, shelf 3"
            value={f.location}
            onChange={set("location")}
          />
        </Field>
        {!item && (
          <Field label="Stock on hand now">
            <input
              type="number"
              min="0"
              className="input mt-1.5 font-normal"
              placeholder="0"
              value={f.openingStock}
              onChange={set("openingStock")}
            />
          </Field>
        )}
        {!item && (
          <Field label="Cost of each (optional)">
            <input
              type="number"
              min="0"
              step="0.01"
              className="input mt-1.5 font-normal"
              value={f.openingCost}
              onChange={set("openingCost")}
            />
          </Field>
        )}
        <Field label="Notes" className="sm:col-span-2">
          <textarea
            rows={2}
            className="input mt-1.5 font-normal"
            value={f.description}
            onChange={set("description")}
          />
        </Field>
        {item && (
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={f.isActive}
              onChange={(e) => setF({ ...f, isActive: e.target.checked })}
            />
            Active
          </label>
        )}
      </div>
      {item && (
        <p className="text-xs text-slate-500">
          To change the quantity use Purchases, Issuance or Stock Adjustments,
          so every change is recorded.
        </p>
      )}
    </Modal>
  );
}

function LedgerDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["inventory", "ledger", item.id],
    queryFn: async () =>
      (await api.get<{ data: Ledger[] }>(`/inventory/items/${item.id}/ledger`))
        .data.data,
  });
  return (
    <Modal
      title={`${item.name}: stock history`}
      wide
      onClose={onClose}
      onSubmit={onClose}
      submitLabel="Close"
    >
      {q.isLoading && (
        <Loader2 className="animate-spin text-slate-400" size={18} />
      )}
      <div className="max-h-96 overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs font-semibold text-slate-500">
            <tr>
              <th className="py-1">Date</th>
              <th>What</th>
              <th className="text-right">Change</th>
              <th className="text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.length === 0 && (
              <tr>
                <td colSpan={4} className="py-4 text-slate-500">
                  No movements yet.
                </td>
              </tr>
            )}
            {q.data?.map((t) => (
              <tr key={t.id} className="border-t border-line align-top">
                <td className="whitespace-nowrap py-1.5 pr-2">
                  {fmtDate(t.date)}
                </td>
                <td>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-semibold",
                      TYPE_LABEL[t.type][1],
                    )}
                  >
                    {TYPE_LABEL[t.type][0]}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {[t.refNo, t.note].filter(Boolean).join(" · ")}
                  </span>
                </td>
                <td
                  className={cn(
                    "text-right font-semibold",
                    t.quantity < 0 ? "text-rose-600" : "text-emerald-700",
                  )}
                >
                  {t.quantity > 0 ? "+" : ""}
                  {t.quantity}
                </td>
                <td className="text-right">{t.balanceAfter}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
