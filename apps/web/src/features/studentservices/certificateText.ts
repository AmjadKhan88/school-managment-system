import { fmtDate } from "@/features/students/shared";

export interface Snapshot {
  type: "BONAFIDE" | "CHARACTER" | "SCHOOL_LEAVING";
  studentName: string;
  fatherName: string;
  gender: string;
  admissionNo: string;
  dateOfBirth: string;
  admissionDate: string;
  className: string;
  sectionName: string;
  sessionName: string;
  purpose: string;
  conduct: string;
  leavingDate: string;
  leavingReason: string;
  remarks: string;
  schoolName: string;
  principalName: string;
}

export const TITLE: Record<string, string> = {
  BONAFIDE: "Bonafide Certificate",
  CHARACTER: "Character Certificate",
  SCHOOL_LEAVING: "School Leaving Certificate",
};
const CONDUCT: Record<string, string> = {
  EXCELLENT: "excellent",
  VERY_GOOD: "very good",
  GOOD: "good",
  SATISFACTORY: "satisfactory",
};
const child = (g: string) =>
  g === "MALE" ? "son" : g === "FEMALE" ? "daughter" : "child";
const his = (g: string) =>
  g === "MALE" ? "his" : g === "FEMALE" ? "her" : "their";

/** The wording of a certificate, built only from what was saved when it was issued. */
export function certificateParagraphs(s: Snapshot): string[] {
  const who = `${s.studentName}, ${child(s.gender)} of ${s.fatherName}, bearing admission number ${s.admissionNo}`;
  const cls = s.className
    ? `${s.className}${s.sectionName ? ` (Section ${s.sectionName})` : ""}`
    : "";
  const purpose = s.purpose ? ` for ${s.purpose}` : "";
  const out: string[] = [];
  if (s.type === "BONAFIDE") {
    out.push(
      `This is to certify that ${who}, is a bonafide student of ${s.schoolName}${cls ? `, studying in ${cls}` : ""}${s.sessionName ? ` in the academic session ${s.sessionName}` : ""}.`,
    );
    out.push(
      `According to the school record, ${his(s.gender)} date of birth is ${fmtDate(s.dateOfBirth)}.`,
    );
    out.push(`This certificate is issued on request${purpose}.`);
  } else if (s.type === "CHARACTER") {
    out.push(
      `This is to certify that ${who}, has been a student of ${s.schoolName} since ${fmtDate(s.admissionDate)}${cls ? ` and last studied in ${cls}` : ""}.`,
    );
    out.push(
      `During ${his(s.gender)} time at the school, ${his(s.gender)} conduct and character have been ${CONDUCT[s.conduct] ?? "good"}.`,
    );
    out.push(`This certificate is issued on request${purpose}.`);
  } else {
    out.push(
      `This is to certify that ${who}, was admitted to ${s.schoolName} on ${fmtDate(s.admissionDate)}${cls ? ` and studied up to ${cls}` : ""}.`,
    );
    out.push(
      `${s.studentName} left the school on ${fmtDate(s.leavingDate)}${s.leavingReason ? `, for the following reason: ${s.leavingReason}` : ""}.`,
    );
    out.push(
      `Date of birth as per the school record: ${fmtDate(s.dateOfBirth)}.`,
    );
  }
  if (s.remarks) out.push(s.remarks);
  return out;
}
