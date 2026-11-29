import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { ReportData, ReportTable } from "@/features/attendance/ReportTable";
import { localToday } from "@/features/finance/shared";
import { Field } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { downloadFile } from "@/lib/download";
import { useAuth } from "@/store/auth";
import { useCategories, useSuppliers } from "./shared";

type RType = "stock" | "movements" | "purchases" | "issues" | "lowstock";
const TABS: [RType, string][] = [
  ["stock", "Current stock"],
  ["movements", "Movements"],
  ["purchases", "Purchases"],
  ["issues", "Issued"],
  ["lowstock", "Low stock"],
];
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
};

export default function InventoryReportsPage() {
  const can = useAuth((s) => s.can);
  const [type, setType] = useState<RType>("stock");
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(localToday());
  const [categoryId, setCategoryId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [exporting, setExporting] = useState(false);
  const categories = useCategories();
  const suppliers = useSuppliers();

  const ranged = ["movements", "purchases", "issues"].includes(type);
  const params: Record<string, unknown> = {
    ...(ranged ? { from, to } : {}),
    categoryId: ["stock", "movements", "lowstock"].includes(type)
      ? categoryId || undefined
      : undefined,
    supplierId: type === "purchases" ? supplierId || undefined : undefined,
  };
  const q = useQuery({
    queryKey: ["inventory", "report", type, params],
    queryFn: async () =>
      (
        await api.get<{ data: ReportData }>(`/inventory/reports/${type}`, {
          params,
        })
      ).data.data,
  });
  const exportXlsx = async () => {
    setExporting(true);
    try {
      await downloadFile(
        `/inventory/reports/${type}/export`,
        params,
        `inventory-${type}.xlsx`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Inventory Reports"
        subtitle="Reports use the recorded stock movements, purchases and issues."
        actions={
          <div className="no-print flex gap-2">
            <button
              className="btn border border-slate-300"
              onClick={() => window.print()}
              disabled={!q.data}
            >
              <Printer size={16} />
              Print
            </button>
            {can("inventory", "EXPORT") && (
              <button
                className="btn-primary"
                onClick={exportXlsx}
                disabled={exporting}
              >
                {exporting ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <FileSpreadsheet size={16} />
                )}
                Export Excel
              </button>
            )}
          </div>
        }
      />
      <div className="no-print mb-4 flex flex-wrap gap-1 border-b border-line">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setType(k)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold",
              type === k
                ? "border-brand-600 text-brand-700"
                : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="no-print card mb-4 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {ranged && (
          <>
            <Field label="From">
              <input
                type="date"
                className="input mt-1.5 font-normal"
                max={to}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label="To">
              <input
                type="date"
                className="input mt-1.5 font-normal"
                min={from}
                max={localToday()}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
          </>
        )}
        {["stock", "movements", "lowstock"].includes(type) && (
          <Field label="Category">
            <select
              className="input mt-1.5 font-normal"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {type === "purchases" && (
          <Field label="Supplier">
            <select
              className="input mt-1.5 font-normal"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              <option value="">All suppliers</option>
              {suppliers.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      {q.isLoading && (
        <Loader2 className="mx-auto mt-10 animate-spin text-slate-400" />
      )}
      {q.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(q.error, "Could not load the report")}
        </div>
      )}
      {q.data && (
        <>
          <h2 className="mb-2 hidden text-base font-bold print:block">
            {q.data.title}
          </h2>
          <ReportTable data={q.data} />
          {q.data.note && (
            <p className="no-print mt-3 text-xs text-slate-500">
              {q.data.note}
            </p>
          )}
        </>
      )}
    </>
  );
}
