export const PHOTO_MAX_BYTES = 60 * 1024;

const MAGIC: Record<string, (b: Buffer) => boolean> = {
  png: (b) =>
    b
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpeg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) =>
    b.subarray(0, 4).toString("latin1") === "RIFF" &&
    b.subarray(8, 12).toString("latin1") === "WEBP",
};

/** Checks the declared type, the real first bytes and the size of an image sent as a data URL. */
export function parseImageDataUrl(
  url: string,
  maxBytes: number,
): { ok: true; bytes: number } | { ok: false; error: string } {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    url,
  );
  if (!m) return { ok: false, error: "Use a PNG, JPG or WebP image" };
  const buf = Buffer.from(m[2], "base64");
  if (!MAGIC[m[1]](buf))
    return {
      ok: false,
      error: `The file is not a real ${m[1].toUpperCase()} image`,
    };
  if (buf.length > maxBytes)
    return {
      ok: false,
      error: `The photo is too large. Use an image under ${Math.round(maxBytes / 1024)} KB.`,
    };
  return { ok: true, bytes: buf.length };
}

export const iso = (d: Date) => d.toISOString().slice(0, 10);

/** "son", "daughter" or "child" for the wording of a certificate. */
export const childWord = (gender: string) =>
  gender === "MALE" ? "son" : gender === "FEMALE" ? "daughter" : "child";
export const possessive = (gender: string) =>
  gender === "MALE" ? "his" : gender === "FEMALE" ? "her" : "their";

export interface SnapshotInput {
  type: "BONAFIDE" | "CHARACTER" | "SCHOOL_LEAVING";
  purpose?: string | null;
  conduct: string;
  leavingDate?: Date | null;
  leavingReason?: string | null;
  remarks?: string | null;
}
export interface SnapshotStudent {
  fullName: string;
  fatherName: string;
  admissionNo: string;
  dateOfBirth: Date;
  gender: string;
  admissionDate: Date;
}

/** Everything printed on a certificate, fixed at the moment it is issued. */
export function buildSnapshot(
  i: SnapshotInput,
  s: SnapshotStudent,
  place: { className: string; sectionName: string; sessionName: string } | null,
  ctx: { schoolName: string; principalName: string },
) {
  return {
    type: i.type,
    studentName: s.fullName,
    fatherName: s.fatherName,
    gender: s.gender,
    admissionNo: s.admissionNo,
    dateOfBirth: iso(s.dateOfBirth),
    admissionDate: iso(s.admissionDate),
    className: place?.className ?? "",
    sectionName: place?.sectionName ?? "",
    sessionName: place?.sessionName ?? "",
    purpose: i.purpose ?? "",
    conduct: i.conduct,
    leavingDate: i.leavingDate ? iso(i.leavingDate) : "",
    leavingReason: i.leavingReason ?? "",
    remarks: i.remarks ?? "",
    schoolName: ctx.schoolName,
    principalName: ctx.principalName,
  };
}
