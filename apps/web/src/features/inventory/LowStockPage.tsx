import { useQuery } from "@tanstack/react-query";
import { Loader2, Printer, ShoppingCart } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/common/PageHeader";
import { api, apiMessage } from "@/lib/api";
import { fmtMoney } from "./shared";

interface Row {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  minStock: number;
  shortfall: number;
  lastUnitCost: string | null;
}

export default function LowStockPage() {
  const q = useQuery({
    queryKey: ["inventory", "low-stock"],
    queryFn: async () =>
      (await api.get<{ data: Row[] }>("/inventory/low-stock")).data.data,
  });
  return (
    <>
      <PageHeader
        title="Low Stock Alerts"
        subtitle="Items at or below the minimum level you set."
        actions={
          <div className="no-print flex gap-2">
            <button
              className="btn border border-slate-300"
              onClick={() => window.print()}
              disabled={!q.data?.length}
            >
              <Printer size={16} />
              Print
            </button>
            <Link to="/inventory/purchases" className="btn-primary">
              <ShoppingCart size={16} />
              Buy stock
            </Link>
          </div>
        }
      />
      {q.isLoading && (
        <Loader2 className="mx-auto mt-8 animate-spin text-slate-400" />
      )}
      {q.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(q.error, "Could not load")}
        </div>
      )}
      {q.data?.length === 0 && (
        <div className="card p-8 text-center text-sm text-emerald-700">
          Everything is above its minimum level.
        </div>
      )}
      {!!q.data?.length && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
              <tr>
                {[
                  "Item",
                  "Category",
                  "In stock",
                  "Minimum",
                  "Short by",
                  "Last cost",
                ].map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.data.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-semibold">
                    {r.name}
                    <span className="block font-mono text-xs font-normal text-slate-500">
                      {r.code}
                    </span>
                  </td>
                  <td className="px-4 py-3">{r.category}</td>
                  <td className="px-4 py-3 font-bold text-rose-600">
                    {r.currentStock} {r.unit}
                  </td>
                  <td className="px-4 py-3">{r.minStock}</td>
                  <td className="px-4 py-3 font-semibold">{r.shortfall}</td>
                  <td className="px-4 py-3">
                    {r.lastUnitCost ? fmtMoney(r.lastUnitCost) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
