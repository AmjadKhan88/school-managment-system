import { describe, expect, it } from "vitest";
import { roleSchema } from "../modules/roles/roles.schema";
import {
  diffGrants,
  kindOf,
  missingPerms,
  slugify,
  uniqueSlug,
} from "../modules/users/rbac.calc";
import {
  createUserSchema,
  updateUserSchema,
} from "../modules/users/users.schema";

describe("who may give what", () => {
  const held = new Set(["students:VIEW", "students:EDIT", "fees:VIEW"]);
  it("lists only what the person does not hold", () => {
    expect(missingPerms(held, ["students:VIEW", "fees:VIEW"])).toEqual([]);
    expect(
      missingPerms(held, ["students:VIEW", "payroll:APPROVE", "users:CREATE"]),
    ).toEqual(["payroll:APPROVE", "users:CREATE"]);
  });
  it("works out what a role edit adds and removes", () => {
    expect(diffGrants(["a:VIEW", "b:VIEW"], ["b:VIEW", "c:EDIT"])).toEqual({
      added: ["c:EDIT"],
      removed: ["a:VIEW"],
    });
    expect(diffGrants([], [])).toEqual({ added: [], removed: [] });
  });
});

describe("kinds and slugs", () => {
  it("tells student, parent, staff and other logins apart", () => {
    expect(
      kindOf({ studentProfile: {}, guardianProfile: null, employee: null }),
    ).toBe("STUDENT");
    expect(
      kindOf({ studentProfile: null, guardianProfile: {}, employee: null }),
    ).toBe("PARENT");
    expect(
      kindOf({ studentProfile: null, guardianProfile: null, employee: {} }),
    ).toBe("STAFF");
    expect(
      kindOf({ studentProfile: null, guardianProfile: null, employee: null }),
    ).toBe("OTHER");
  });
  it("makes a clean slug and never repeats one", () => {
    expect(slugify("  Exam Controller (Senior)! ")).toBe(
      "exam-controller-senior",
    );
    expect(slugify("!!!")).toBe("role");
    expect(uniqueSlug("teacher", ["teacher"])).toBe("teacher-2");
    expect(uniqueSlug("teacher", ["teacher", "teacher-2"])).toBe("teacher-3");
    expect(uniqueSlug("clerk", ["teacher"])).toBe("clerk");
  });
});

describe("payloads", () => {
  it("lower-cases the email and needs a role", () => {
    const r = createUserSchema.parse({
      fullName: "Sara Khan",
      email: " Sara@School.edu ",
      roleIds: ["r1"],
      phone: "",
    });
    expect(r.email).toBe("sara@school.edu");
    expect(r.phone).toBeNull();
    expect(
      createUserSchema.safeParse({
        fullName: "Sara Khan",
        email: "sara@school.edu",
        roleIds: [],
      }).success,
    ).toBe(false);
    expect(
      createUserSchema.safeParse({
        fullName: "S",
        email: "sara@school.edu",
        roleIds: ["r1"],
      }).success,
    ).toBe(false);
  });
  it("does not let the email be edited", () => {
    expect(
      "email" in
        updateUserSchema.parse({
          fullName: "Sara Khan",
          email: "x@y.com",
          roleIds: ["r1"],
        }),
    ).toBe(false);
  });
  it("accepts only real permission strings", () => {
    expect(
      roleSchema.safeParse({
        name: "Exam Controller",
        grants: ["exams:VIEW", "exams:APPROVE"],
      }).success,
    ).toBe(true);
    expect(
      roleSchema.safeParse({ name: "Exam Controller", grants: ["exams:FLY"] })
        .success,
    ).toBe(false);
    expect(roleSchema.safeParse({ name: "X", grants: [] }).success).toBe(false);
  });
});
