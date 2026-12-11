import type { NextFunction, Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES, PERMISSION_MODULES } from "../config/permissions";
import { enforceDemoReadOnly } from "../middleware/demo";
import { ApiError } from "../utils/ApiError";

function run(method: string, isDemo: boolean) {
  let error: unknown;
  let nextCalled = false;
  const req = {
    method,
    user: isDemo ? { isDemo: true } : { isDemo: false },
  } as unknown as Request;
  const next = ((e?: unknown) => {
    error = e;
    nextCalled = true;
  }) as NextFunction;

  enforceDemoReadOnly(req, {} as Response, next);
  return { error, nextCalled };
}

describe("demo account read-only guard", () => {
  it("rejects every unsafe HTTP method", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const result = run(method, true);
      expect(result.nextCalled).toBe(true);
      expect(result.error).toBeInstanceOf(ApiError);
      expect((result.error as ApiError).statusCode).toBe(403);
    }
  });

  it("allows read-only methods", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const result = run(method, true);
      expect(result.nextCalled).toBe(true);
      expect(result.error).toBeUndefined();
    }
  });

  it("does not affect normal accounts", () => {
    const result = run("POST", false);
    expect(result.nextCalled).toBe(true);
    expect(result.error).toBeUndefined();
  });
});

describe("demo role permissions", () => {
  const demo = DEFAULT_ROLES.find((role) => role.slug === "demo");
  if (!demo) throw new Error("Demo role is missing");
  const demoGrants = demo.grants;
  if (demoGrants === "*") throw new Error("Demo role must not have full access");

  it("has VIEW access to every module", () => {
    for (const module of PERMISSION_MODULES)
      expect(demoGrants[module]).toEqual(["VIEW"]);
  });
});
