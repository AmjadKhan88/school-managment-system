import { prisma } from "../../config/prisma";

export const DATE_FORMATS = ["DMY", "MDY", "YMD", "DMON"] as const;

export interface AppSettings {
  currencySymbol: string;
  dateFormat: (typeof DATE_FORMATS)[number];
  attendanceLowPercent: number;
  attendanceLowDays: number;
  printNote: string;
  registrationNo: string;
  principalName: string;
  tagline: string;
}

export const DEFAULTS: AppSettings = {
  currencySymbol: "Rs",
  dateFormat: "DMY",
  attendanceLowPercent: 75,
  attendanceLowDays: 5,
  printNote: "",
  registrationNo: "",
  principalName: "",
  tagline: "",
};

/** The key each setting is stored under in school_settings. */
export const KEY: Record<keyof AppSettings, string> = {
  currencySymbol: "system.currencySymbol",
  dateFormat: "system.dateFormat",
  attendanceLowPercent: "academic.attendanceLowPercent",
  attendanceLowDays: "academic.attendanceLowDays",
  printNote: "fees.printNote",
  registrationNo: "school.registrationNo",
  principalName: "school.principalName",
  tagline: "school.tagline",
};
const NUMERIC: (keyof AppSettings)[] = [
  "attendanceLowPercent",
  "attendanceLowDays",
];
const keys = Object.keys(KEY) as (keyof AppSettings)[];

export async function loadSettings(schoolId: string): Promise<AppSettings> {
  const rows = await prisma.schoolSetting.findMany({
    where: { schoolId, key: { in: Object.values(KEY) } },
  });
  const out: Record<string, string | number> = { ...DEFAULTS };
  keys.forEach((k) => {
    const row = rows.find((r) => r.key === KEY[k]);
    if (!row) return;
    if (NUMERIC.includes(k)) {
      const n = Number(row.value);
      if (!isNaN(n)) out[k] = n;
    } else out[k] = row.value;
  });
  return out as unknown as AppSettings;
}

/** Saves only the settings given, then returns all of them. */
export async function saveSettings(
  schoolId: string,
  patch: Partial<AppSettings>,
) {
  const entries = keys.filter((k) => patch[k] !== undefined);
  await prisma.$transaction(
    entries.map((k) =>
      prisma.schoolSetting.upsert({
        where: { schoolId_key: { schoolId, key: KEY[k] } },
        create: { schoolId, key: KEY[k], value: String(patch[k]) },
        update: { value: String(patch[k]) },
      }),
    ),
  );
  return loadSettings(schoolId);
}
