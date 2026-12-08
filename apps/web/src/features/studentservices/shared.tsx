import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { useDebounced } from "@/features/students/shared";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";

export interface PickedStudent {
  id: string;
  name: string;
  detail: string;
  status: string;
  lastClass: string;
  year: number | null;
}

export function useStudentSearch(
  q: string,
  opts?: { status?: string; candidates?: string },
) {
  const dq = useDebounced(q.trim());
  return useQuery({
    queryKey: [
      "student-services",
      "search",
      dq,
      opts?.status,
      opts?.candidates,
    ],
    enabled: dq.length >= 2,
    queryFn: async () =>
      (
        await api.get<{ data: PickedStudent[] }>(
          "/student-services/students/search",
          {
            params: {
              q: dq,
              status: opts?.status || undefined,
              candidates: opts?.candidates || undefined,
            },
          },
        )
      ).data.data,
  });
}

/** Type a name or admission number, then pick the student. */
export function StudentPicker({
  value,
  onChange,
  status,
  candidates,
  placeholder = "Name or admission number",
}: {
  value: PickedStudent | null;
  onChange: (s: PickedStudent | null) => void;
  status?: string;
  candidates?: string;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const found = useStudentSearch(value ? "" : q, { status, candidates });
  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm">
        <span>
          <strong>{value.name}</strong> · {value.detail}
        </span>
        <button
          type="button"
          className="text-xs font-semibold text-brand-700 hover:underline"
          onClick={() => {
            onChange(null);
            setQ("");
          }}
        >
          Change
        </button>
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          className="input pl-9"
          placeholder={placeholder}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {q.trim().length >= 2 && (
        <ul className="mt-1 space-y-0.5 rounded-lg border border-line bg-white p-1">
          {found.data?.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                onClick={() => onChange(s)}
              >
                <span className="font-semibold">{s.name}</span>
                <span className="text-xs text-slate-500"> · {s.detail}</span>
              </button>
            </li>
          ))}
          {found.data?.length === 0 && (
            <li className="px-3 py-1.5 text-sm text-slate-500">
              Nobody found.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** Crops the picked image to fill the box and shrinks it, so a photo is small enough to store. */
export async function imageToDataUrl(
  file: File,
  w: number,
  h: number,
  quality = 0.82,
) {
  const img = await createImageBitmap(file);
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas
    .getContext("2d")!
    .drawImage(
      img,
      (img.width - sw) / 2,
      (img.height - sh) / 2,
      sw,
      sh,
      0,
      0,
      w,
      h,
    );
  return canvas.toDataURL("image/jpeg", quality);
}

// ---------------- Code 39 barcode ----------------
// Each character is nine bars and spaces, three of them wide (two bars and one space).
const P: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  G: "nnnnnwwnw",
  H: "wnnnnwwnn",
  I: "nnwnnwwnn",
  J: "nnnnwwwnn",
  K: "wnnnnnnww",
  L: "nnwnnnnww",
  M: "wnwnnnnwn",
  N: "nnnnwnnww",
  O: "wnnnwnnwn",
  P: "nnwnwnnwn",
  Q: "nnnnnnwww",
  R: "wnnnnnwwn",
  S: "nnwnnnwwn",
  T: "nnnnwnwwn",
  U: "wwnnnnnnw",
  V: "nwwnnnnnw",
  W: "wwwnnnnnn",
  X: "nwnnwnnnw",
  Y: "wwnnwnnnn",
  Z: "nwwnwnnnn",
  "-": "nwnnnnwnw",
  ".": "wwnnnnwnn",
  " ": "nwwnnnwnn",
  "*": "nwnnwnwnn",
};
export const canBarcode = (v: string) =>
  v.length > 0 && [...v.toUpperCase()].every((c) => c !== "*" && P[c]);

export function Barcode({
  value,
  height = 26,
}: {
  value: string;
  height?: number;
}) {
  if (!canBarcode(value)) return null;
  const NARROW = 1;
  const WIDE = 2.5;
  const bars: { x: number; w: number }[] = [];
  let x = 10; // quiet zone
  for (const ch of `*${value.toUpperCase()}*`) {
    [...P[ch]].forEach((c, i) => {
      const w = c === "w" ? WIDE : NARROW;
      if (i % 2 === 0) bars.push({ x, w });
      x += w;
    });
    x += NARROW; // gap between characters
  }
  const total = x - NARROW + 10;
  return (
    <svg
      viewBox={`0 0 ${total} ${height}`}
      preserveAspectRatio="none"
      style={{ width: "100%", height }}
      role="img"
      aria-label={`Barcode ${value}`}
    >
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#000" />
      ))}
    </svg>
  );
}

export const STATUS_PILL: Record<string, string> = {
  ISSUED: "bg-emerald-100 text-emerald-700",
  REVOKED: "bg-rose-100 text-rose-700",
};
export const cap = (s: string) =>
  s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
export const sizeOf = (b: number) =>
  b < 1024 * 1024
    ? `${Math.max(1, Math.round(b / 1024))} KB`
    : `${(b / 1024 / 1024).toFixed(1)} MB`;
export const cx = cn;
