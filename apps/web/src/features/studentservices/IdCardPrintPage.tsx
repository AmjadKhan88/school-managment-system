import { useQuery } from "@tanstack/react-query";
import { Loader2, Printer } from "lucide-react";
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { api, apiMessage } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { Card, IdCard } from "./IdCard";

const PER_ROW = 3;
const PER_PAGE = 9;

export default function IdCardPrintPage() {
  const [sp] = useSearchParams();
  const user = useAuth((s) => s.user);
  const side = sp.get("side") === "back" ? "back" : "front";
  const params = Object.fromEntries(
    [...sp.entries()].filter(([k]) => k !== "side"),
  );
  const q = useQuery({
    queryKey: ["print", "id-cards", params],
    queryFn: async () =>
      (
        await api.get<{ data: { validUntil: string | null; cards: Card[] } }>(
          "/student-services/id-cards",
          { params },
        )
      ).data.data,
  });

  // Open the print window once the cards are on screen.
  useEffect(() => {
    if (q.data?.cards.length) {
      const t = setTimeout(() => window.print(), 600);
      return () => clearTimeout(t);
    }
  }, [q.data]);

  if (q.isLoading)
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="animate-spin text-slate-400" />
      </div>
    );
  if (q.isError || !q.data)
    return (
      <p className="p-8 text-center text-sm text-rose-600">
        {apiMessage(q.error, "Could not load the cards")}
      </p>
    );

  // The backs are printed on the other side of the sheet, so each row runs the other way round to line up.
  const rows: Card[][] = [];
  for (let i = 0; i < q.data.cards.length; i += PER_ROW)
    rows.push(q.data.cards.slice(i, i + PER_ROW));
  const ordered = rows.flatMap((r) => (side === "back" ? [...r].reverse() : r));
  const pages: Card[][] = [];
  for (let i = 0; i < ordered.length; i += PER_PAGE)
    pages.push(ordered.slice(i, i + PER_PAGE));
  const school = {
    name: user?.school.name ?? "",
    logoUrl: user?.school.logoUrl ?? null,
    address: user?.school.address ?? null,
    phone: user?.school.phone ?? null,
  };

  return (
    <div className="bg-white">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 print:hidden">
        <p className="text-sm text-slate-600">
          {q.data.cards.length} cards, {side === "front" ? "fronts" : "backs"}.
          In the print window choose A4, scale 100%, and turn off headers and
          footers.
        </p>
        <button className="btn-primary" onClick={() => window.print()}>
          <Printer size={16} />
          Print
        </button>
      </div>
      {pages.map((page, p) => (
        <section
          key={p}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 54mm)",
            gap: "6mm",
            justifyContent: "center",
            padding: "10mm 0",
            breakAfter: p < pages.length - 1 ? "page" : "auto",
          }}
        >
          {page.map((c) => (
            <IdCard
              key={c.id}
              card={c}
              school={school}
              validUntil={q.data.validUntil}
              side={side}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
