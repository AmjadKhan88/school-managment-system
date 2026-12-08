import { describe, expect, it } from "vitest";
import {
  buildSnapshot,
  childWord,
  parseImageDataUrl,
  possessive,
} from "../modules/studentservices/ss.calc";
import {
  alumniCreateSchema,
  certificateSchema,
  docUploadSchema,
  photoSchema,
} from "../modules/studentservices/ss.schema";

const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(60),
]);
const url = (type: string, buf: Buffer) =>
  `data:image/${type};base64,${buf.toString("base64")}`;

describe("student photo", () => {
  it("accepts a real JPEG under the limit", () =>
    expect(parseImageDataUrl(url("jpeg", JPEG), 60 * 1024)).toEqual({
      ok: true,
      bytes: JPEG.length,
    }));
  it("refuses a file whose bytes do not match its type, other types and big files", () => {
    expect(parseImageDataUrl(url("png", JPEG), 60 * 1024).ok).toBe(false);
    expect(
      parseImageDataUrl(
        url("jpeg", Buffer.from("<script>alert(1)</script>")),
        60 * 1024,
      ).ok,
    ).toBe(false);
    expect(
      parseImageDataUrl(
        `data:image/svg+xml;base64,${JPEG.toString("base64")}`,
        60 * 1024,
      ).ok,
    ).toBe(false);
    expect(
      parseImageDataUrl(
        url("jpeg", Buffer.concat([JPEG, Buffer.alloc(70 * 1024)])),
        60 * 1024,
      ).ok,
    ).toBe(false);
  });
  it("limits the request size", () =>
    expect(
      photoSchema.safeParse({ dataUrl: "x".repeat(120_001) }).success,
    ).toBe(false));
});

describe("certificate wording", () => {
  it("chooses son, daughter or child, and his, her or their", () => {
    expect([
      childWord("MALE"),
      childWord("FEMALE"),
      childWord("OTHER"),
    ]).toEqual(["son", "daughter", "child"]);
    expect([
      possessive("MALE"),
      possessive("FEMALE"),
      possessive("OTHER"),
    ]).toEqual(["his", "her", "their"]);
  });
  it("fixes the facts at the time of issue", () => {
    const s = buildSnapshot(
      {
        type: "CHARACTER",
        purpose: "admission elsewhere",
        conduct: "GOOD",
        leavingDate: null,
        leavingReason: null,
        remarks: null,
      },
      {
        fullName: "Ali Khan",
        fatherName: "Imran Khan",
        admissionNo: "ADM-2024-0007",
        dateOfBirth: new Date("2012-03-04T00:00:00Z"),
        gender: "MALE",
        admissionDate: new Date("2024-04-01T00:00:00Z"),
      },
      { className: "Class 6", sectionName: "A", sessionName: "2026-27" },
      { schoolName: "Alder Valley Academy", principalName: "Dr. Sara" },
    );
    expect(s).toMatchObject({
      studentName: "Ali Khan",
      dateOfBirth: "2012-03-04",
      admissionDate: "2024-04-01",
      className: "Class 6",
      conduct: "GOOD",
      principalName: "Dr. Sara",
      leavingDate: "",
    });
  });
});

describe("payloads", () => {
  const base = { type: "BONAFIDE", studentId: "s", issuedOn: "2026-11-20" };
  it("needs a leaving date only for a school leaving certificate", () => {
    expect(certificateSchema.safeParse(base).success).toBe(true);
    expect(
      certificateSchema.safeParse({ ...base, type: "SCHOOL_LEAVING" }).success,
    ).toBe(false);
    expect(
      certificateSchema.safeParse({
        ...base,
        type: "SCHOOL_LEAVING",
        leavingDate: "2026-10-31",
      }).success,
    ).toBe(true);
    expect(
      certificateSchema.safeParse({ ...base, issuedOn: "2999-01-01" }).success,
    ).toBe(false);
    expect(certificateSchema.parse(base).conduct).toBe("GOOD");
  });
  it("knows which documents can be uploaded", () => {
    expect(
      docUploadSchema.safeParse({ studentId: "s", type: "B_FORM" }).success,
    ).toBe(true);
    expect(
      docUploadSchema.safeParse({ studentId: "s", type: "PHOTO" }).success,
    ).toBe(false);
  });
  it("checks the alumni details", () => {
    expect(
      alumniCreateSchema.safeParse({
        studentId: "s",
        graduationYear: 2024,
        email: "",
      }).success,
    ).toBe(true);
    expect(
      alumniCreateSchema.parse({
        studentId: "s",
        graduationYear: 2024,
        email: " A@B.com ",
      }).email,
    ).toBe("a@b.com");
    expect(
      alumniCreateSchema.safeParse({ studentId: "s", graduationYear: 1800 })
        .success,
    ).toBe(false);
    expect(
      alumniCreateSchema.safeParse({
        studentId: "s",
        graduationYear: 2024,
        email: "nope",
      }).success,
    ).toBe(false);
  });
});
