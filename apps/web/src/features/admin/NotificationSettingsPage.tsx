import { useMutation, useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  Send,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";

type Channel = "WHATSAPP" | "SMS" | "EMAIL";
interface Status {
  WHATSAPP: {
    configured: boolean;
    detail: string | null;
    webhookReady: boolean;
  };
  SMS: { configured: boolean; detail: string | null };
  EMAIL: { configured: boolean; detail: string | null };
  webhookPath: string;
}

const INFO: Record<Channel, { label: string; vars: string }> = {
  WHATSAPP: {
    label: "WhatsApp Business",
    vars: "WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and for delivery receipts WHATSAPP_VERIFY_TOKEN and WHATSAPP_APP_SECRET",
  },
  SMS: {
    label: "SMS (Twilio)",
    vars: "TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM",
  },
  EMAIL: {
    label: "Email (SMTP)",
    vars: "SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM",
  },
};

export default function NotificationSettingsPage() {
  const can = useAuth((s) => s.can);
  const q = useQuery({
    queryKey: ["admin", "notifications"],
    queryFn: async () =>
      (await api.get<{ data: Status }>("/settings/notifications")).data.data,
  });
  const [channel, setChannel] = useState<Channel>("EMAIL");
  const [to, setTo] = useState("");
  const [result, setResult] = useState<{
    status: string;
    error: string | null;
    link: string | null;
  } | null>(null);

  const test = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          data: { status: string; error: string | null; link: string | null };
        }>("/settings/notifications/test", { channel, to })
      ).data.data,
    onSuccess: (r) => {
      setResult(r);
      if (r.status === "SENT") toast.success("Test message sent");
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const s = q.data;
  return (
    <>
      <PageHeader
        title="Notification Settings"
        subtitle="Which channels the server can send through. Sign-in details for each channel are kept in the server's .env file, never here."
      />
      {q.isLoading && (
        <Loader2 className="mx-auto mt-10 animate-spin text-slate-400" />
      )}
      {s && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            {(["WHATSAPP", "SMS", "EMAIL"] as Channel[]).map((c) => (
              <section key={c} className="card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink-950">
                    {INFO[c].label}
                  </h2>
                  {s[c].configured ? (
                    <CheckCircle2 className="text-emerald-600" size={18} />
                  ) : (
                    <XCircle className="text-slate-300" size={18} />
                  )}
                </div>
                <p
                  className={cn(
                    "mt-1 text-xs font-semibold",
                    s[c].configured ? "text-emerald-700" : "text-slate-500",
                  )}
                >
                  {s[c].configured
                    ? "Connected"
                    : c === "WHATSAPP"
                      ? "Not connected. Messages are prepared for manual sending."
                      : "Not set up"}
                </p>
                {s[c].detail && (
                  <p className="mt-1 text-xs text-slate-500">{s[c].detail}</p>
                )}
                {!s[c].configured && (
                  <p className="mt-2 text-xs text-slate-500">
                    Add to the server's .env: {INFO[c].vars}.
                  </p>
                )}
                {c === "WHATSAPP" && s.WHATSAPP.configured && (
                  <p
                    className={cn(
                      "mt-2 text-xs",
                      s.WHATSAPP.webhookReady
                        ? "text-emerald-700"
                        : "text-amber-700",
                    )}
                  >
                    {s.WHATSAPP.webhookReady
                      ? "Delivery receipts are ready."
                      : "Add WHATSAPP_VERIFY_TOKEN and WHATSAPP_APP_SECRET to get delivered and read receipts."}
                  </p>
                )}
              </section>
            ))}
          </div>
          <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            WhatsApp delivery receipts: in Meta's WhatsApp settings, register
            the webhook{" "}
            <strong>
              {window.location.origin.replace(/:\d+$/, "")}
              {s.webhookPath}
            </strong>{" "}
            (use your live API address) and subscribe to{" "}
            <strong>messages</strong>.
          </p>

          {can("settings", "EDIT") && (
            <section className="card max-w-xl p-5">
              <h2 className="text-base font-bold text-ink-950">
                Send a test message
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Check that a channel really works before you use it on parents.
              </p>
              <div className="mt-4 space-y-4">
                <div role="group" className="flex gap-2">
                  {(["WHATSAPP", "SMS", "EMAIL"] as Channel[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={channel === c}
                      onClick={() => {
                        setChannel(c);
                        setResult(null);
                      }}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-2 text-sm font-semibold",
                        channel === c
                          ? "border-brand-600 bg-brand-50 text-brand-700"
                          : "border-slate-200 text-slate-500",
                      )}
                    >
                      {INFO[c].label.split(" ")[0]}
                    </button>
                  ))}
                </div>
                <Field
                  label={
                    channel === "EMAIL"
                      ? "Send to this email"
                      : "Send to this phone number"
                  }
                >
                  <input
                    className="input mt-1.5 font-normal"
                    placeholder={
                      channel === "EMAIL" ? "you@example.com" : "0300 1234567"
                    }
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </Field>
                <button
                  className="btn-primary"
                  disabled={test.isPending || to.trim().length < 5}
                  onClick={() => test.mutate()}
                >
                  {test.isPending ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Send size={16} />
                  )}
                  Send test
                </button>
                {result?.status === "SENT" && (
                  <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                    Sent. Check the inbox or phone.
                  </p>
                )}
                {result?.status === "FAILED" && (
                  <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
                    It failed: {result.error}
                    {channel === "WHATSAPP" &&
                      " (WhatsApp only delivers plain text to people who messaged you in the last 24 hours.)"}
                  </p>
                )}
                {result?.status === "MANUAL" && result.link && (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                    WhatsApp is not connected, so nothing was sent.{" "}
                    <a
                      className="inline-flex items-center gap-1 font-semibold underline"
                      href={result.link}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle size={14} />
                      Open WhatsApp
                    </a>{" "}
                    to send it yourself.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
