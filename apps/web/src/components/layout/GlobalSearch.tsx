import { CornerDownLeft, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ICONS, type IconName } from "@/config/icons";
import { NAVIGATION } from "@/config/navigation";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";

interface MenuEntry {
  label: string;
  section: string;
  path: string;
  icon: IconName;
}

const QUICK_PATHS = [
  "/dashboard",
  "/students/all",
  "/fees/collection",
  "/attendance/students",
  "/academics/calendar",
];

const normalise = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Ranks an item against the query; -1 means the item does not match. */
function score(item: MenuEntry, query: string) {
  if (!query) return 0;
  const label = normalise(item.label);
  const section = normalise(item.section);
  const path = item.path.toLowerCase();
  const haystack = `${label} ${section} ${path}`;
  const tokens = query.split(" ").filter(Boolean);
  if (!tokens.every((token) => haystack.includes(token))) return -1;

  if (label === query) return 100;
  if (label.startsWith(query)) return 80;
  if (label.includes(query)) return 60;
  if (section.includes(query)) return 30;
  if (path.includes(query)) return 20;
  return 10;
}

function searchMenus(entries: MenuEntry[], rawQuery: string) {
  const query = normalise(rawQuery);
  if (!query) return [];
  return entries
    .map((item) => ({ item, rank: score(item, query) }))
    .filter((row) => row.rank >= 0)
    .sort(
      (a, b) =>
        b.rank - a.rank || a.item.label.localeCompare(b.item.label),
    )
    .slice(0, 10)
    .map((row) => row.item);
}

export function GlobalSearch() {
  const can = useAuth((s) => s.can);
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => {
    const out: MenuEntry[] = [];
    for (const section of NAVIGATION) {
      for (const item of section.items) {
        if (item.action === "logout" || !can(item.module, "VIEW")) continue;
        out.push({
          label: item.label,
          section: section.title,
          path: item.path,
          icon: item.icon,
        });
      }
    }
    return out;
  }, [can, user]);

  const quickLinks = useMemo(
    () =>
      QUICK_PATHS.map((path) => entries.find((item) => item.path === path))
        .filter((item): item is MenuEntry => !!item)
        .slice(0, 5),
    [entries],
  );

  const results = useMemo(
    () => searchMenus(entries, query),
    [entries, query],
  );
  const showingQuickLinks = !normalise(query);
  const displayed = showingQuickLinks ? quickLinks : results;

  useEffect(() => {
    setOpen(false);
    setMobileOpen(false);
    setQuery("");
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (
        boxRef.current &&
        !boxRef.current.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey))
        return;
      event.preventDefault();
      if (window.matchMedia("(min-width: 768px)").matches) {
        inputRef.current?.focus();
        setOpen(true);
      } else {
        setMobileOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setActive(0);
  }, [query, mobileOpen]);

  const go = (item: MenuEntry) => {
    setOpen(false);
    setMobileOpen(false);
    setQuery("");
    navigate(item.path);
  };

  const close = () => {
    setOpen(false);
    setMobileOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      inputRef.current?.blur();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (displayed.length === 0) return;
      setActive((current) => {
        const next =
          event.key === "ArrowDown" ? current + 1 : current - 1;
        return (next + displayed.length) % displayed.length;
      });
      return;
    }
    if (event.key === "Enter" && (open || mobileOpen)) {
      const item = displayed[active] ?? displayed[0];
      if (item) {
        event.preventDefault();
        go(item);
      }
    }
  };

  const resultsList = (prefix: string) => (
    <div className="max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
      <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        {showingQuickLinks ? "Quick links" : "Matching pages"}
      </p>
      {!showingQuickLinks && displayed.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-slate-500">
          No menu matches “{query.trim()}”.
        </p>
      ) : (
        <div id={`${prefix}-results`} role="listbox" aria-label="Menu results">
          {displayed.map((item, index) => {
            const Icon = ICONS[item.icon];
            return (
              <button
                key={`${item.path}-${item.label}`}
                id={`${prefix}-option-${index}`}
                type="button"
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => go(item)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                  index === active
                    ? "bg-brand-50 text-brand-700"
                    : "text-slate-700 hover:bg-slate-50",
                )}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-white">
                  <Icon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {item.label}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {item.section}
                  </span>
                </span>
                {index === active && (
                  <CornerDownLeft size={14} className="shrink-0 text-slate-400" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div ref={boxRef} className="relative hidden w-full md:block">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search menus and pages"
          aria-expanded={open}
          aria-controls="global-search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            open && displayed[active]
              ? `global-search-option-${active}`
              : undefined
          }
          autoComplete="off"
          spellCheck={false}
          className="input h-10 py-2 pl-9 pr-16"
          placeholder="Search menus and pages…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActive(0);
              inputRef.current?.focus();
            }}
            className="absolute right-12 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
            Ctrl K
          </kbd>
        )}
        {open && (
          <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-lift">
            {resultsList("global-search")}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
              <span>
                <kbd className="rounded border border-line bg-white px-1">↑</kbd>{" "}
                <kbd className="rounded border border-line bg-white px-1">↓</kbd>{" "}
                to move
              </span>
              <span>
                <kbd className="rounded border border-line bg-white px-1">
                  Enter
                </kbd>{" "}
                to open
              </span>
              <span className="ml-auto">Search only shows pages you can access.</span>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
        aria-label="Search menus and pages"
      >
        <Search size={20} />
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={close}
          />
          <div className="relative mx-auto mt-16 w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-xl border border-line bg-white shadow-lift">
            <div className="flex items-center gap-2 border-b border-line p-3">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input
                autoFocus
                type="text"
                role="combobox"
                aria-label="Search menus and pages"
                aria-expanded="true"
                aria-controls="global-search-mobile-results"
                aria-autocomplete="list"
                aria-activedescendant={
                  displayed[active]
                    ? `global-search-mobile-option-${active}`
                    : undefined
                }
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-slate-400"
                placeholder="Search menus and pages…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
              />
              <button
                type="button"
                onClick={close}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close search"
              >
                <X size={18} />
              </button>
            </div>
            {resultsList("global-search-mobile")}
            <p className="border-t border-line bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
              Search only shows pages you can access.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
