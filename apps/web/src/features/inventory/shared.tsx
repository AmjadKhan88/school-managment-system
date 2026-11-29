import { useQuery } from "@tanstack/react-query";
import { Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { useDebounced } from "@/features/students/shared";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";

export { fmtMoney } from "@/features/fees/shared";

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}
export interface Item {
  id: string;
  code: string;
  name: string;
  category: { id: string; name: string };
  unit: string;
  minStock: number;
  currentStock: number;
  lastUnitCost: string | null;
  location: string | null;
  description: string | null;
  isActive: boolean;
  low: boolean;
}
export interface Supplier {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  isActive: boolean;
}

export const useCategories = () =>
  useQuery({
    queryKey: ["inventory", "categories"],
    queryFn: async () =>
      (await api.get<{ data: Category[] }>("/inventory/categories")).data.data,
  });
export const useSuppliers = () =>
  useQuery({
    queryKey: ["inventory", "suppliers"],
    queryFn: async () =>
      (await api.get<{ data: Supplier[] }>("/inventory/suppliers")).data.data,
  });
export const useExpenseCategories = () =>
  useQuery({
    queryKey: ["inventory", "expense-categories"],
    queryFn: async () =>
      (
        await api.get<{ data: { id: string; name: string }[] }>(
          "/inventory/expense-categories",
        )
      ).data.data,
  });

export const TYPE_LABEL: Record<string, [string, string]> = {
  OPENING: ["Opening stock", "bg-slate-200 text-slate-600"],
  PURCHASE: ["Purchase", "bg-emerald-100 text-emerald-700"],
  PURCHASE_CANCEL: ["Purchase cancelled", "bg-rose-100 text-rose-700"],
  ISSUE: ["Issued", "bg-sky-100 text-sky-700"],
  RETURN: ["Returned", "bg-teal-100 text-teal-700"],
  ADJUSTMENT: ["Adjustment", "bg-amber-100 text-amber-700"],
};
export const REASON_LABEL: Record<string, string> = {
  COUNT: "Count correction",
  DAMAGED: "Damaged",
  LOST: "Lost",
  EXPIRED: "Expired",
  OTHER: "Other",
};

/** Search active items by name or code. */
export function useItemSearch(q: string) {
  const dq = useDebounced(q.trim());
  return useQuery({
    queryKey: ["inventory", "pick", dq],
    enabled: dq.length >= 2,
    queryFn: async () =>
      (
        await api.get<{ data: { items: Item[] } }>("/inventory/items", {
          params: { q: dq, status: "ACTIVE", pageSize: 8 },
        })
      ).data.data.items,
  });
}

export interface Line {
  itemId: string;
  name: string;
  unit: string;
  stock: number;
  quantity: string;
  unitCost: string;
}

/** Search box plus the list of chosen items with quantity (and cost for purchases). */
export function LineItems({
  lines,
  setLines,
  withCost,
}: {
  lines: Line[];
  setLines: (l: Line[]) => void;
  withCost?: boolean;
}) {
  const [q, setQ] = useState("");
  const found = useItemSearch(q);
  const add = (i: Item) => {
    if (lines.some((l) => l.itemId === i.id)) return;
    setLines([
      ...lines,
      {
        itemId: i.id,
        name: i.name,
        unit: i.unit,
        stock: i.currentStock,
        quantity: "1",
        unitCost: withCost ? (i.lastUnitCost ?? "") : "",
      },
    ]);
    setQ("");
  };
  const set = (id: string, k: "quantity" | "unitCost", v: string) =>
    setLines(lines.map((l) => (l.itemId === id ? { ...l, [k]: v } : l)));
  const total = lines.reduce(
    (t, l) => t + Number(l.quantity || 0) * Number(l.unitCost || 0),
    0,
  );

  return (
    <div>
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          className="input pl-9"
          placeholder="Search an item by name or code to add it"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {q.trim().length >= 2 && (
        <ul className="mt-1 space-y-0.5 rounded-lg border border-line bg-white p-1">
          {found.data?.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                className="w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                onClick={() => add(i)}
              >
                <span className="font-semibold">{i.name}</span>
                <span className="text-xs text-slate-500">
                  {" "}
                  · {i.code} · {i.currentStock} {i.unit} in stock
                </span>
              </button>
            </li>
          ))}
          {found.data?.length === 0 && (
            <li className="px-3 py-1.5 text-sm text-slate-500">
              No item found.
            </li>
          )}
        </ul>
      )}
      {lines.length > 0 && (
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs font-semibold text-slate-500">
            <tr>
              <th className="py-1">Item</th>
              <th className="w-24">Quantity</th>
              {withCost && <th className="w-28">Unit cost</th>}
              {withCost && <th className="w-24 text-right">Total</th>}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.itemId} className="border-t border-line">
                <td className="py-1.5 pr-2">
                  {l.name}
                  <span
                    className={cn(
                      "block text-xs",
                      !withCost && Number(l.quantity) > l.stock
                        ? "font-semibold text-rose-600"
                        : "text-slate-500",
                    )}
                  >
                    {l.stock} {l.unit} in stock
                  </span>
                </td>
                <td>
                  <input
                    required
                    type="number"
                    min="1"
                    className="input py-1"
                    aria-label={`Quantity of ${l.name}`}
                    value={l.quantity}
                    onChange={(e) => set(l.itemId, "quantity", e.target.value)}
                  />
                </td>
                {withCost && (
                  <td className="px-1">
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      className="input py-1"
                      aria-label={`Unit cost of ${l.name}`}
                      value={l.unitCost}
                      onChange={(e) =>
                        set(l.itemId, "unitCost", e.target.value)
                      }
                    />
                  </td>
                )}
                {withCost && (
                  <td className="text-right font-semibold">
                    {(
                      Number(l.quantity || 0) * Number(l.unitCost || 0)
                    ).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </td>
                )}
                <td className="text-right">
                  <button
                    type="button"
                    className="rounded-md p-1.5 text-rose-500 hover:bg-rose-50"
                    aria-label={`Remove ${l.name}`}
                    onClick={() =>
                      setLines(lines.filter((x) => x.itemId !== l.itemId))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
            {withCost && (
              <tr className="border-t border-line font-bold">
                <td colSpan={3} className="py-2 text-right">
                  Total
                </td>
                <td className="text-right">
                  {total.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}
                </td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
