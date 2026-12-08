import { useQuery } from "@tanstack/react-query";
import { Loader2, Printer } from "lucide-react";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { fmtDate } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { certificateParagraphs, Snapshot, TITLE } from "./certificateText";

interface Cert {
  id: string;
  certificateNo: string;
  type: string;
  issuedOn: string;
  status: "ISSUED" | "REVOKED";
  revokeReason: string | null;
  snapshot: Snapshot;
}

export default function CertificatePrintPage() {
  const { id = "" } = useParams();
  const user = useAuth((s) => s.user);
  const q = useQuery({
    queryKey: ["print", "certificate", id],
    queryFn: async () =>
      (await api.get<{ data: Cert }>(`/student-services/certificates/${id}`))
        .data.data,
  });
  useEffect(() => {
    if (q.data) {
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
        {apiMessage(q.error, "Could not load the certificate")}
      </p>
    );

  const c = q.data;
  const s = c.snapshot;
  const ink = "#1B2430";
  const school = user?.school;
  const exact = {
    WebkitPrintColorAdjust: "exact",
    printColorAdjust: "exact",
  } as React.CSSProperties;
  return (
    <div className="bg-slate-100 print:bg-white">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 print:hidden">
        <p className="text-sm text-slate-600">
          {c.certificateNo}. In the print window choose A4 and turn off headers
          and footers.
        </p>
        <button className="btn-primary" onClick={() => window.print()}>
          <Printer size={16} />
          Print
        </button>
      </div>
      <div
        className="mx-auto my-6 print:my-0"
        style={{
          width: "210mm",
          minHeight: "297mm",
          background: "#fff",
          padding: "12mm",
          boxSizing: "border-box",
          color: ink,
          ...exact,
        }}
      >
        <div
          style={{
            border: "1.2mm double #04737D",
            minHeight: "271mm",
            padding: "14mm 16mm",
            position: "relative",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {c.status === "REVOKED" && (
            <div
              style={{
                position: "absolute",
                top: "45%",
                left: 0,
                right: 0,
                textAlign: "center",
                transform: "rotate(-18deg)",
                color: "#DC2626",
                opacity: 0.35,
                fontSize: "48pt",
                fontWeight: 800,
                letterSpacing: "4mm",
                pointerEvents: "none",
              }}
            >
              REVOKED
            </div>
          )}
          <header style={{ textAlign: "center" }}>
            {school?.logoUrl && (
              <img
                src={school.logoUrl}
                alt=""
                style={{
                  height: "22mm",
                  margin: "0 auto 3mm",
                  objectFit: "contain",
                }}
              />
            )}
            <p
              style={{
                fontSize: "20pt",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.5mm",
              }}
            >
              {s.schoolName}
            </p>
            <p style={{ fontSize: "9.5pt", color: "#4B5563" }}>
              {[school?.address, school?.phone, school?.email]
                .filter(Boolean)
                .join("  ·  ")}
            </p>
            <div
              style={{
                margin: "8mm auto 0",
                width: "40mm",
                borderTop: "0.6mm solid #04737D",
              }}
            />
            <h1
              style={{
                marginTop: "6mm",
                fontSize: "22pt",
                fontWeight: 700,
                color: "#04737D",
              }}
            >
              {TITLE[c.type]}
            </h1>
          </header>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "10mm",
              fontSize: "10.5pt",
            }}
          >
            <span>
              Certificate no: <strong>{c.certificateNo}</strong>
            </span>
            <span>
              Date: <strong>{fmtDate(c.issuedOn)}</strong>
            </span>
          </div>
          <main
            style={{
              marginTop: "14mm",
              fontSize: "13pt",
              lineHeight: 1.9,
              textAlign: "justify",
              flex: 1,
            }}
          >
            {certificateParagraphs(s).map((p, i) => (
              <p key={i} style={{ marginBottom: "6mm" }}>
                {p}
              </p>
            ))}
          </main>
          <footer
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              marginTop: "20mm",
              fontSize: "10.5pt",
            }}
          >
            <div style={{ fontSize: "8pt", color: "#6B7280" }}>
              This certificate is valid only with the school stamp.
            </div>
            <div style={{ textAlign: "center", minWidth: "60mm" }}>
              <div
                style={{ borderTop: `0.3mm solid ${ink}`, paddingTop: "1.5mm" }}
              >
                <strong>{s.principalName || "Principal"}</strong>
                <br />
                Principal
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
