import { Download, FileSpreadsheet, Loader2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/common/PageHeader";
import {
  CATEGORIES,
  QUICK_EXPORTS,
  REPORT_CARDS,
  ReportAction,
} from "@/config/reports";
import { cn } from "@/lib/cn";
import { downloadFile } from "@/lib/download";
import { useAuth } from "@/store/auth";

export default function ReportsPage() {
  const { sessionId, can } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");

  const run = async (
    id: string,
    action: Extract<ReportAction, { kind: "download" }>,
  ) => {
    setBusy(id);
    try {
      await downloadFile(
        action.url,
        { sessionId: sessionId || undefined, ...action.params?.() },
        action.file,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Download failed");
    } finally {
      setBusy(null);
    }
  };

  // Only what this person's role may see, narrowed by the search box.
  const quick = QUICK_EXPORTS.filter((x) => can(x.module));
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    return CATEGORIES.map((category) => ({
      category,
      cards: REPORT_CARDS.filter(
        (c) =>
          c.category === category &&
          can(c.module) &&
          (!term ||
            `${c.title} ${c.description} ${c.category}`
              .toLowerCase()
              .includes(term)),
      ),
    })).filter((g) => g.cards.length > 0);
  }, [q, can]);
  const total = groups.reduce((n, g) => n + g.cards.length, 0);

  return (
    <>
      <PageHeader
        title="All Reports"
        subtitle="Explore all available reports."
        actions={
          <div className="relative w-64 max-w-full">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              className="input pl-9"
              placeholder="Find a report"
              aria-label="Find a report"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        }
      />

      {quick.length > 0 && (
        <section className="card p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-600 text-white">
              <FileSpreadsheet size={19} />
            </span>
            <h2 className="text-lg font-bold text-ink-950">Export to Excel</h2>
          </div>
          <p className="mt-3 max-w-3xl text-sm text-slate-600">
            Download any report as an Excel (.xlsx) file with default filters
            (current month, session or year). Open a report to choose your own
            filters and to save it as CSV or PDF.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {quick.map(({ label, action }) => (
              <button
                key={label}
                onClick={() => run(label, action)}
                disabled={busy !== null}
                className="btn-outline"
              >
                {busy === label ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Download size={16} />
                )}
                {label}
              </button>
            ))}
          </div>
        </section>
      )}

      {total === 0 && (
        <div className="card mt-5 p-8 text-center text-sm text-slate-500">
          {q
            ? `No report matches "${q}".`
            : "Your role does not include any reports. Use the menu to open the areas you work in."}
        </div>
      )}

      {groups.map(({ category, cards }) => (
        <section key={category} className="mt-7">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
            {category}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {cards.map(
              ({
                slug,
                title,
                description,
                icon: Icon,
                tile,
                highlight,
                action,
              }) => {
                const body = (
                  <>
                    <span
                      className={cn(
                        "grid h-[68px] w-[68px] shrink-0 place-items-center rounded-2xl",
                        tile,
                      )}
                    >
                      <Icon size={32} strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-[17px] font-bold leading-snug text-ink-950">
                        {title}
                        {highlight && (
                          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                            New
                          </span>
                        )}
                        {action.kind === "download" && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                            Downloads a file
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-sm leading-snug text-slate-600">
                        {description}
                      </span>
                    </span>
                  </>
                );
                const base = cn(
                  "card group flex items-center gap-4 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift sm:p-5",
                  highlight && "border-amber-200 bg-amber-50/70",
                );
                return action.kind === "page" ? (
                  <Link key={slug} to={action.to} className={base}>
                    {body}
                  </Link>
                ) : (
                  <button
                    key={slug}
                    onClick={() => run(slug, action)}
                    disabled={busy !== null}
                    className={cn(base, "w-full")}
                  >
                    {body}
                  </button>
                );
              },
            )}
          </div>
        </section>
      ))}
    </>
  );
}
