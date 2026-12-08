import { fmtDate } from "@/features/students/shared";
import { Barcode } from "./shared";

export interface Card {
  id: string;
  admissionNo: string;
  fullName: string;
  fatherName: string;
  gender: string;
  dateOfBirth: string;
  bloodGroup: string | null;
  photoUrl: string | null;
  className: string;
  sectionName: string;
  rollNo: number | null;
  guardianPhone: string | null;
  emergencyPhone: string | null;
}
export interface School {
  name: string;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
}

const TEAL = "#04737D";
const exact = {
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact",
} as React.CSSProperties;

/** A 54 x 86 mm card. Flat colours, in millimetres, so it prints at its true size. */
export function IdCard({
  card,
  school,
  validUntil,
  side,
}: {
  card: Card;
  school: School;
  validUntil: string | null;
  side: "front" | "back";
}) {
  const frame: React.CSSProperties = {
    width: "54mm",
    height: "86mm",
    background: "#fff",
    border: "0.25mm solid #c9d1d8",
    borderRadius: "3mm",
    overflow: "hidden",
    position: "relative",
    color: "#1B2430",
    boxSizing: "border-box",
    ...exact,
  };

  if (side === "back") {
    return (
      <div style={frame}>
        <div
          style={{
            background: TEAL,
            color: "#fff",
            padding: "3mm",
            textAlign: "center",
            fontSize: "8pt",
            fontWeight: 700,
            ...exact,
          }}
        >
          If found, please return to
        </div>
        <div
          style={{
            padding: "4mm 4mm 0",
            textAlign: "center",
            fontSize: "8pt",
            lineHeight: 1.35,
          }}
        >
          {school.logoUrl && (
            <img
              src={school.logoUrl}
              alt=""
              style={{
                height: "11mm",
                margin: "0 auto 1.5mm",
                objectFit: "contain",
              }}
            />
          )}
          <p style={{ fontWeight: 700, fontSize: "9pt" }}>{school.name}</p>
          {school.address && <p>{school.address}</p>}
          {school.phone && <p>Phone: {school.phone}</p>}
        </div>
        <div
          style={{
            margin: "4mm 4mm 0",
            borderTop: "0.25mm dashed #b7c0c8",
            paddingTop: "3mm",
            fontSize: "7.5pt",
            lineHeight: 1.5,
          }}
        >
          <p>
            <strong>Parent phone:</strong> {card.guardianPhone ?? "—"}
          </p>
          <p>
            <strong>Emergency:</strong>{" "}
            {card.emergencyPhone ?? card.guardianPhone ?? "—"}
          </p>
          <p>
            <strong>Blood group:</strong> {card.bloodGroup ?? "—"}
          </p>
        </div>
        <div
          style={{
            position: "absolute",
            left: "4mm",
            right: "4mm",
            bottom: "5mm",
            textAlign: "center",
            fontSize: "6.5pt",
            color: "#6B7280",
          }}
        >
          <div
            style={{
              borderTop: "0.25mm solid #1B2430",
              width: "28mm",
              margin: "0 auto 1mm",
            }}
          />
          Principal
        </div>
      </div>
    );
  }

  const initials = card.fullName
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div style={frame}>
      <div
        style={{
          background: TEAL,
          color: "#fff",
          height: "17mm",
          display: "flex",
          alignItems: "center",
          gap: "2mm",
          padding: "0 3mm",
          ...exact,
        }}
      >
        {school.logoUrl && (
          <img
            src={school.logoUrl}
            alt=""
            style={{
              height: "10mm",
              width: "10mm",
              objectFit: "contain",
              background: "#fff",
              borderRadius: "2mm",
              padding: "0.5mm",
            }}
          />
        )}
        <p
          style={{
            fontSize: "7.5pt",
            fontWeight: 700,
            lineHeight: 1.2,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {school.name}
        </p>
      </div>
      <div
        style={{ display: "flex", justifyContent: "center", marginTop: "3mm" }}
      >
        <div
          style={{
            width: "25mm",
            height: "31mm",
            border: `0.6mm solid ${TEAL}`,
            borderRadius: "2mm",
            overflow: "hidden",
            background: "#E3F1F2",
            display: "grid",
            placeItems: "center",
            ...exact,
          }}
        >
          {card.photoUrl ? (
            <img
              src={card.photoUrl}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <span style={{ fontSize: "14pt", fontWeight: 700, color: TEAL }}>
              {initials}
            </span>
          )}
        </div>
      </div>
      <div style={{ padding: "2mm 3mm 0", textAlign: "center" }}>
        <p style={{ fontSize: "10pt", fontWeight: 800, lineHeight: 1.15 }}>
          {card.fullName}
        </p>
        <p style={{ fontSize: "8pt", fontWeight: 600, color: TEAL }}>
          {card.className} {card.sectionName}
          {card.rollNo ? ` · Roll ${card.rollNo}` : ""}
        </p>
      </div>
      <dl style={{ margin: "1.5mm 5mm 0", fontSize: "6.8pt", lineHeight: 1.5 }}>
        {[
          ["Adm. no", card.admissionNo],
          ["Father", card.fatherName],
          ["Date of birth", fmtDate(card.dateOfBirth)],
        ].map(([k, v]) => (
          <div key={k} style={{ display: "flex", gap: "2mm" }}>
            <dt style={{ width: "15mm", color: "#6B7280" }}>{k}</dt>
            <dd
              style={{
                fontWeight: 600,
                flex: 1,
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
              }}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <div
        style={{
          position: "absolute",
          left: "5mm",
          right: "5mm",
          bottom: "8mm",
        }}
      >
        <Barcode value={card.admissionNo} height={24} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: "6mm",
          background: "#E3F1F2",
          color: TEAL,
          fontSize: "6.5pt",
          fontWeight: 700,
          display: "grid",
          placeItems: "center",
          ...exact,
        }}
      >
        {validUntil
          ? `Valid until ${fmtDate(validUntil)}`
          : "Student identity card"}
      </div>
    </div>
  );
}
