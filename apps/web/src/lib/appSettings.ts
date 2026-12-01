export type DateFormat = "DMY" | "MDY" | "YMD" | "DMON";

export interface AppSettings {
  currencySymbol: string;
  dateFormat: DateFormat;
  attendanceLowPercent: number;
  attendanceLowDays: number;
  printNote: string;
  registrationNo: string;
  principalName: string;
  tagline: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  currencySymbol: "Rs",
  dateFormat: "DMY",
  attendanceLowPercent: 75,
  attendanceLowDays: 5,
  printNote: "",
  registrationNo: "",
  principalName: "",
  tagline: "",
};

// The money and date helpers are plain functions used all over the app, so the school's settings live here.
let current: AppSettings = DEFAULT_SETTINGS;
export const setAppSettings = (s?: Partial<AppSettings>) => {
  current = { ...DEFAULT_SETTINGS, ...s };
};
export const appSettings = () => current;

const MON = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export function formatDate(x: Date, fmt: DateFormat) {
  const d = String(x.getDate()).padStart(2, "0");
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const y = x.getFullYear();
  if (fmt === "MDY") return `${m}/${d}/${y}`;
  if (fmt === "YMD") return `${y}-${m}-${d}`;
  if (fmt === "DMON") return `${x.getDate()} ${MON[x.getMonth()]} ${y}`;
  return `${d}/${m}/${y}`;
}
