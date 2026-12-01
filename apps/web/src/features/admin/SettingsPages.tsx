import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/features/students/shared";
import { DateFormat, formatDate } from "@/lib/appSettings";
import { useAuth } from "@/store/auth";
import { useSaveSettings, useSettings } from "./settingsShared";

const FORMATS: [DateFormat, string][] = [
  ["DMY", "Day/Month/Year"],
  ["MDY", "Month/Day/Year"],
  ["YMD", "Year-Month-Day"],
  ["DMON", "Day Month Year"],
];
const SAMPLE = new Date(2026, 10, 12);

function Frame({
  title,
  subtitle,
  children,
  onSave,
  saving,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  onSave: () => void;
  saving: boolean;
}) {
  const can = useAuth((s) => s.can);
  const s = useSettings();
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {s.isLoading ? (
        <Loader2 className="mx-auto mt-10 animate-spin text-slate-400" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="card max-w-2xl space-y-5 p-5"
        >
          {children}
          {can("settings", "EDIT") && (
            <div className="flex justify-end">
              <button className="btn-primary" disabled={saving}>
                {saving && <Loader2 size={15} className="animate-spin" />}Save
              </button>
            </div>
          )}
        </form>
      )}
    </>
  );
}

export function SystemSettingsPage() {
  const s = useSettings();
  const save = useSaveSettings();
  const editable = useAuth((x) => x.can("settings", "EDIT"));
  const [symbol, setSymbol] = useState("Rs");
  const [fmt, setFmt] = useState<DateFormat>("DMY");
  useEffect(() => {
    if (s.data) {
      setSymbol(s.data.currencySymbol);
      setFmt(s.data.dateFormat);
    }
  }, [s.data]);
  return (
    <Frame
      title="System Settings"
      subtitle="How money and dates are written across the whole system."
      saving={save.isPending}
      onSave={() => save.mutate({ currencySymbol: symbol, dateFormat: fmt })}
    >
      <Field label="Currency symbol">
        <input
          required
          disabled={!editable}
          maxLength={6}
          className="input mt-1.5 w-32 font-normal"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
        />
      </Field>
      <Field label="Date format">
        <select
          disabled={!editable}
          className="input mt-1.5 font-normal"
          value={fmt}
          onChange={(e) => setFmt(e.target.value as DateFormat)}
        >
          {FORMATS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
        Preview: <strong>{symbol || "Rs"} 12,500</strong> paid on{" "}
        <strong>{formatDate(SAMPLE, fmt)}</strong>
      </p>
      <p className="text-xs text-slate-500">
        This applies to every screen after you save. WhatsApp, SMS and email
        reminders still write amounts with "Rs".
      </p>
    </Frame>
  );
}

export function AcademicSettingsPage() {
  const s = useSettings();
  const save = useSaveSettings();
  const editable = useAuth((x) => x.can("settings", "EDIT"));
  const [pct, setPct] = useState("75");
  const [days, setDays] = useState("5");
  useEffect(() => {
    if (s.data) {
      setPct(String(s.data.attendanceLowPercent));
      setDays(String(s.data.attendanceLowDays));
    }
  }, [s.data]);
  return (
    <Frame
      title="Academic Settings"
      subtitle="Rules the attendance reports and the parent portal use."
      saving={save.isPending}
      onSave={() =>
        save.mutate({
          attendanceLowPercent: Number(pct),
          attendanceLowDays: Number(days),
        })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Low attendance is below (%)">
          <input
            required
            type="number"
            min="1"
            max="100"
            disabled={!editable}
            className="input mt-1.5 font-normal"
            value={pct}
            onChange={(e) => setPct(e.target.value)}
          />
        </Field>
        <Field label="Only students with at least this many recorded days">
          <input
            required
            type="number"
            min="1"
            max="200"
            disabled={!editable}
            className="input mt-1.5 font-normal"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </Field>
      </div>
      <p className="text-xs text-slate-500">
        Used by the Low Attendance report (as its starting value) and for the
        red warning on a parent's portal home. The minimum days stop a single
        early absence from raising an alert.
      </p>
      <p className="text-sm text-slate-600">
        Sessions, classes, subjects and the grading scale are set up under{" "}
        <Link
          to="/academics/sessions"
          className="font-semibold text-brand-700 hover:underline"
        >
          Academic Management
        </Link>
        .
      </p>
    </Frame>
  );
}

export function FeeSettingsPage() {
  const s = useSettings();
  const save = useSaveSettings();
  const editable = useAuth((x) => x.can("settings", "EDIT"));
  const [note, setNote] = useState("");
  useEffect(() => {
    if (s.data) setNote(s.data.printNote);
  }, [s.data]);
  return (
    <Frame
      title="Fee Settings"
      subtitle="What is printed on fee receipts and vouchers."
      saving={save.isPending}
      onSave={() => save.mutate({ printNote: note })}
    >
      <Field label="Note printed at the bottom of receipts">
        <textarea
          rows={3}
          maxLength={300}
          disabled={!editable}
          className="input mt-1.5 font-normal"
          placeholder="Fees are due by the 10th of every month. A late fine applies after that."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <p className="text-xs text-slate-500">
        Shown on fee receipts and on the vouchers and receipts parents see in
        the portal. Fee amounts, due dates, late fines, discounts and
        scholarships are set under{" "}
        <Link
          to="/fees/structure"
          className="font-semibold text-brand-700 hover:underline"
        >
          Fee Management
        </Link>
        .
      </p>
    </Frame>
  );
}
