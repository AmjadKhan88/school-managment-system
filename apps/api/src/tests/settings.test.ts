import { describe, expect, it } from "vitest";
import { parseLogoDataUrl } from "../modules/settings/settings.calc";
import {
  branchSchema,
  logoSchema,
  schoolProfileSchema,
  settingsPatchSchema,
  testSendSchema,
} from "../modules/settings/settings.schema";

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(40),
]);
const url = (type: string, buf: Buffer) =>
  `data:image/${type};base64,${buf.toString("base64")}`;

describe("logo upload", () => {
  it("accepts a real PNG", () =>
    expect(parseLogoDataUrl(url("png", PNG))).toEqual({
      ok: true,
      bytes: PNG.length,
    }));
  it("refuses a file whose bytes do not match its declared type", () => {
    expect(
      parseLogoDataUrl(url("png", Buffer.from("<script>alert(1)</script>"))).ok,
    ).toBe(false);
    expect(parseLogoDataUrl(url("jpeg", PNG)).ok).toBe(false);
  });
  it("refuses other types, bad encodings and files over 200 KB", () => {
    expect(
      parseLogoDataUrl(`data:image/svg+xml;base64,${PNG.toString("base64")}`)
        .ok,
    ).toBe(false);
    expect(parseLogoDataUrl("not a data url").ok).toBe(false);
    expect(
      parseLogoDataUrl(
        url("png", Buffer.concat([PNG, Buffer.alloc(210 * 1024)])),
      ).ok,
    ).toBe(false);
  });
  it("limits the request size", () =>
    expect(logoSchema.safeParse({ dataUrl: "x".repeat(400_001) }).success).toBe(
      false,
    ));
});

describe("settings payloads", () => {
  it("accepts a partial update and rejects bad values", () => {
    expect(
      settingsPatchSchema.parse({ currencySymbol: " PKR " }).currencySymbol,
    ).toBe("PKR");
    expect(
      settingsPatchSchema.safeParse({
        dateFormat: "YMD",
        attendanceLowPercent: "80",
      }).success,
    ).toBe(true);
    expect(settingsPatchSchema.safeParse({ dateFormat: "ISO" }).success).toBe(
      false,
    );
    expect(
      settingsPatchSchema.safeParse({ attendanceLowPercent: 0 }).success,
    ).toBe(false);
    expect(settingsPatchSchema.safeParse({ currencySymbol: "" }).success).toBe(
      false,
    );
    expect(settingsPatchSchema.safeParse({}).success).toBe(true);
  });
  it("clears empty profile boxes and lower-cases the email", () => {
    const p = schoolProfileSchema.parse({
      name: "Alder Valley Academy",
      email: " Office@AlderValley.edu ",
      address: "",
      tagline: "",
    });
    expect(p.email).toBe("office@alderyalley.edu".replace("yalley", "valley"));
    expect(p.address).toBeNull();
    expect(p.tagline).toBeNull();
    expect(schoolProfileSchema.safeParse({ name: "A" }).success).toBe(false);
  });
  it("upper-cases and checks a branch code", () => {
    expect(
      branchSchema.parse({ name: "North campus", code: " nrt-1 " }).code,
    ).toBe("NRT-1");
    expect(
      branchSchema.parse({ name: "North campus", code: "NRT" }).isMain,
    ).toBe(false);
    expect(
      branchSchema.safeParse({ name: "North campus", code: "a" }).success,
    ).toBe(false);
    expect(
      branchSchema.safeParse({ name: "North campus", code: "BAD CODE" })
        .success,
    ).toBe(false);
  });
  it("needs a known channel and a recipient for a test message", () => {
    expect(
      testSendSchema.safeParse({ channel: "SMS", to: "0300 1234567" }).success,
    ).toBe(true);
    expect(
      testSendSchema.safeParse({ channel: "FAX", to: "0300 1234567" }).success,
    ).toBe(false);
  });
});
