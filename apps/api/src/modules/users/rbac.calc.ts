export const ADMIN_SLUGS = ["super-admin", "school-admin"] as const;
export const PORTAL_SLUGS = ["student", "parent"] as const;
export type UserKind = "STAFF" | "STUDENT" | "PARENT" | "OTHER";

export const kindOf = (u: {
  studentProfile: unknown;
  guardianProfile: unknown;
  employee: unknown;
}): UserKind =>
  u.studentProfile
    ? "STUDENT"
    : u.guardianProfile
      ? "PARENT"
      : u.employee
        ? "STAFF"
        : "OTHER";

/** Which of the needed permissions the person does not hold. Empty means they may give all of them. */
export const missingPerms = (held: Set<string>, needed: Iterable<string>) =>
  [...needed].filter((p) => !held.has(p));

export function diffGrants(current: Iterable<string>, next: Iterable<string>) {
  const c = new Set(current);
  const n = new Set(next);
  return {
    added: [...n].filter((x) => !c.has(x)),
    removed: [...c].filter((x) => !n.has(x)),
  };
}

export const slugify = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "role";

export function uniqueSlug(base: string, taken: Iterable<string>) {
  const t = new Set(taken);
  if (!t.has(base)) return base;
  let i = 2;
  while (t.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}
