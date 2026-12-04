import { ArrowDownLeft, ArrowUpRight, ChevronRight, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";
import { C } from "./palette";

/** A rounded arrow and a number: green for up, red for down. `invert` is for figures where down is good. */
export function Delta({
  value,
  suffix = "%",
  invert = false,
}: {
  value: number | null;
  suffix?: string;
  invert?: boolean;
}) {
  if (value === null)
    return <span className="text-sm font-semibold text-slate-400">New</span>;
  if (value === 0)
    return (
      <span className="inline-flex items-center gap-2 text-base font-semibold text-slate-500">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-100">
          <Minus size={15} strokeWidth={2.5} />
        </span>
        No change
      </span>
    );
  const up = value > 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownLeft;
  return (
    <span
      className="inline-flex items-center gap-2 text-base font-semibold"
      style={{ color: good ? C.up : C.down }}
    >
      <span
        className="grid h-7 w-7 place-items-center rounded-full"
        style={{ background: good ? C.upSoft : C.downSoft }}
      >
        <Icon size={15} strokeWidth={2.5} />
      </span>
      {up ? "" : "−"}
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

/** A top-row figure: title, big number, and a footer line. */
export function StatCard({
  title,
  value,
  footer,
  to,
  tone,
}: {
  title: string;
  value: ReactNode;
  footer: ReactNode;
  to?: string;
  tone?: string;
}) {
  const body = (
    <>
      <p className="text-base font-semibold text-ink-950">{title}</p>
      <p
        className={cn(
          "mt-3 truncate text-[32px] font-normal leading-none tracking-tight text-ink-950",
          tone,
        )}
      >
        {value}
      </p>
      <div className="mt-6 flex items-center justify-between gap-3">
        {footer}
      </div>
    </>
  );
  return to ? (
    <Link
      to={to}
      className="card block p-6 transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      {body}
    </Link>
  ) : (
    <div className="card p-6">{body}</div>
  );
}

export const Vs = ({ children }: { children: ReactNode }) => (
  <span className="text-sm text-slate-500">{children}</span>
);

export function ChartCard({
  title,
  to,
  className,
  children,
}: {
  title: string;
  to?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("card p-6", className)}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold text-ink-950">{title}</h2>
        {to && (
          <Link
            to={to}
            className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink-950"
          >
            Report
            <ChevronRight size={16} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-[180px] place-items-center text-center text-sm text-slate-500">
    {children}
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("animate-pulse rounded-2xl bg-slate-200/70", className)} />
);

/** Horizontal bars with the figure on the right. */
export function HBars({
  rows,
  color = C.teal,
}: {
  rows: { label: string; value: number }[];
  color?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li
          key={r.label}
          className="grid grid-cols-[88px_1fr_36px] items-center gap-3 text-sm"
        >
          <span className="truncate text-slate-600">{r.label}</span>
          <span className="h-3.5 rounded-full" style={{ background: C.track }}>
            <span
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(4, (r.value / max) * 100)}%`,
                background: color,
              }}
            />
          </span>
          <span className="text-right font-semibold text-ink-950">
            {r.value}
          </span>
        </li>
      ))}
    </ul>
  );
}

export const Dot = ({ color }: { color: string }) => (
  <span
    className="h-3 w-3 shrink-0 rounded-full"
    style={{ background: color }}
  />
);
