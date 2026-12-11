# Security Review

**Status:** Internal code and configuration review. This is not an external penetration test.
**Date:** 11 December 2026
**Scope:** `apps/api`, `apps/web`, Prisma schema, environment configuration, file handling, backups, and the deployment assumptions in `docs/DEPLOYMENT.md`.

The Academic Calendar and Lesson Planning modules added in this release were reviewed along with the existing authentication, RBAC, tenant-scoping, file upload, and backup code.

## 1. Executive summary

No authentication bypass, SQL injection path, or unauthenticated administrative endpoint was found in the application code reviewed. Passwords are hashed with bcrypt, access tokens are short-lived, refresh tokens are rotated and stored only as hashes, every API module applies permission gates, and request bodies and uploads are validated.

The most important risks are architectural and operational rather than a single exploitable bug:

1. **Tenant isolation is partial.** Only some tables carry `schoolId`. One deployment should be treated as **one school** until the remaining domain tables are tenant-scoped.
2. **Backups are unencrypted unless `BACKUP_ENCRYPTION_KEY` is set**, are stored on the same server, and do not include uploaded files. They need encrypted off-host copies and restore drills.
3. **File and backup records are fetched by ID without a tenant filter.** This is acceptable in a single-school deployment but would be an IDOR between schools if one deployment served multiple schools.
4. **Several low-severity hardening gaps remain:** refresh-cookie CSRF defence relies on `SameSite`/CORS, rate limits are per-process, forced password change is enforced by the UI rather than the API, `JWT_REFRESH_SECRET` is required but unused, and there is no MFA or dependency-scanning CI.

None of the findings require a code change to deploy safely as a single-school installation, provided the operational items in this review and the deployment guide are followed. The recommended fixes are listed by priority at the end.

## 2. System overview and data handled

| Component | Notes |
|---|---|
| Web client | React SPA. Access token is held in memory only. Refresh token is an httpOnly cookie scoped to `/api/v1/auth`. |
| API | Express + TypeScript. JWT authentication, per-request RBAC lookup, Zod validation, Prisma data access. |
| Database | PostgreSQL through Prisma. Money uses `Decimal(14,2)`. |
| Files | Receipts, student documents, homework, leave attachments, and school logos in `apps/api/uploads`. |
| Backups | Whole-database `.sbk` files in `apps/api/backups`; optional AES-256-GCM encryption. |

Sensitive data includes student and guardian PII, staff records (CNIC, contact and bank details), payroll, fee and financial records, password hashes, login history, audit logs, uploaded identity documents, and database backups.

## 3. Review method

- Traced every route group through `authenticate -> authorize -> validate -> controller/service`.
- Reviewed authentication, refresh-token rotation, cookie flags, CORS, helmet, body limits, and rate limits.
- Reviewed Prisma schema relations and `schoolId` usage for tenant boundaries.
- Reviewed file upload validation, storage paths, download endpoints, and backup create/verify/restore paths.
- Reviewed the new Calendar and Lesson Planning services, including ownership and approval rules.
- Ran the automated test suite: **36 test files / 311 tests passing** (`npm test`), plus production web build and both TypeScript type-checks.

## 4. Controls in place

### 4.1 Authentication and sessions

- Passwords are hashed with bcrypt cost 12; plaintext passwords are never stored or logged.
- Login returns a 15-minute JWT access token (configurable by `ACCESS_TOKEN_TTL`) and an opaque refresh token.
- Refresh tokens are 48 random bytes. Only a SHA-256 hash is stored. They rotate on every refresh; reuse of a revoked token revokes all of that user's active refresh tokens.
- The refresh cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production, and path-scoped to `/api/v1/auth`.
- The SPA keeps the access token in memory, not `localStorage`, reducing exposure to XSS persistence.
- Inactive users are rejected on every request. Role and permission changes take effect on the next request because they are loaded from the database, not trusted from the token.
- Login success and failure are recorded in `login_history`; password changes revoke all refresh tokens.
- Login and refresh endpoints are rate-limited to 20 attempts per 15 minutes per IP.
- New users and the seeded administrator are flagged `mustChangePassword`; the SPA forces a password change before showing the application.

### 4.2 Authorization and tenant scoping

- Backend `authorize(module, action)` is the enforcement point; hiding navigation items is only a UX convenience.
- Default roles follow least privilege: teachers get lesson-plan write access, principals get read plus approval, and payroll/finance modules are limited to the relevant roles.
- Teacher-only users are scoped by `scopeFor()`: they see their own lesson plans and plans for sections where they are class teacher; only the owner can edit a plan; self-approval is blocked; scoped approvers can only review their own class sections.
- Calendar and lesson-plan queries are filtered by the caller's `schoolId`; sessions are validated against that school.
- Calendar drafts (`isPublished = false`) are hidden from users without `calendar:EDIT`.
- Lesson plans can only be edited while `DRAFT` or `RETURNED`; submitted and approved plans are immutable until returned.
- The seeded demo administrator is flagged `isDemo`. The central authentication middleware rejects every authenticated `POST`, `PUT`, `PATCH`, and `DELETE` request from that account, regardless of its role grants. Its demo role is also kept VIEW-only by the seed. Do not point a public demo account at real school data.
- All new module mutations write audit records.

**Important limitation:** tenant scoping is implemented on identity, academic sessions, settings, audit, calendar events, and lesson plans. Classes, sections, subjects, students, fees, finance, staff, library, transport, inventory, and several other domain tables do **not** carry `schoolId`. The schema therefore supports **one school per deployment**, despite the presence of a `School` table. Do not offer one deployment as a shared multi-tenant service without a schema and query refactor.

### 4.3 Input validation and data access

- Every route validates params, query, or body with Zod. The global error handler returns field errors without leaking stack traces in production.
- Prisma parameterises queries. Raw SQL is limited to fixed statements and `Prisma.sql`/`Prisma.join`; the only `$executeRawUnsafe` uses table names generated from Prisma's own DMMF metadata, not user input.
- JSON bodies are limited to 1 MB. Lesson plans cap items at 40, list pages at 100 rows, and calendar/lesson date ranges are bounded.
- Dates are normalised to UTC date-only values to avoid timezone drift.
- Money remains `Decimal`; no float arithmetic is used for balances.

### 4.4 Uploads and downloads

- Uploads accept only PDF, JPG/JPEG, PNG, and WebP.
- Validation checks the extension, declared MIME type, and magic bytes before anything is written.
- Stored names are random UUIDs; the user-supplied filename is never used as a path. Download paths pass through `path.basename`.
- The maximum upload size is 5 MB.
- Downloads require authentication and the relevant module permission; student document downloads use `Content-Disposition: attachment` and `nosniff`.
- Receipt images/PDFs are served inline after an `expenses:VIEW` check.

### 4.5 Transport, headers, and browser isolation

- Helmet is enabled on the API (including `nosniff` and frame protections).
- CORS allows exactly one configured origin (`CLIENT_URL`) with credentials.
- `trust proxy` is set to one proxy hop; the reverse proxy must overwrite `X-Forwarded-For` and terminate TLS.
- React escapes rendered values; the web app contains no `dangerouslySetInnerHTML` or `eval` usage.

### 4.6 Audit and monitoring

- Domain mutations call `writeAudit`, recording school, user, action, entity, old/new values, IP, and timestamp.
- Login history records success/failure, IP, and user agent.
- Backup creation, download, restore, deletion, and settings changes are audited.
- Morgan request logging is enabled outside tests.

### 4.7 Backup protection

- Backups are consistent snapshots taken in a `RepeatableRead` transaction.
- Files include a SHA-256 checksum and row counts; verification detects truncation or tampering.
- Optional AES-256-GCM encryption uses a 32-byte key from `BACKUP_ENCRYPTION_KEY`.
- Restore requires the administrator's password, creates a safety backup first, and only restores into the same migration version.
- Scheduled backups have retention; manual backups are never auto-deleted.

## 5. Findings

Severity reflects impact in the intended **single-school** deployment. Items marked *conditional* become more severe if one installation is used by multiple schools.

| ID | Severity | Finding | Status |
|---|---|---|---|
| SR-01 | Medium | Tenant isolation is partial in the schema and queries | Open (design) |
| SR-02 | Medium | Backups are unencrypted by default, local-only, and exclude uploads | Mitigate operationally |
| SR-03 | Medium (conditional) | File and backup records are fetched by ID without a school filter | Open |
| SR-04 | Low | Refresh/logout CSRF protection relies on `SameSite` and CORS | Open |
| SR-05 | Low | Rate limits are in-memory and there is no per-account lockout | Open |
| SR-06 | Low | `mustChangePassword` is enforced by the SPA, not the API | Open |
| SR-07 | Low | `JWT_REFRESH_SECRET` is required but not used | Open |
| SR-08 | Low | Uploads are not malware-scanned; PDFs are served inline | Accepted risk |
| SR-09 | Low | SPA responses have no CSP/security headers unless the proxy adds them | Mitigated by deployment guide |
| SR-10 | Low | No MFA and only a basic password policy | Open |
| SR-11 | Low | Audit and request logs have no retention or tamper protection | Open |
| SR-12 | Low | No CI dependency or secret scanning | Open |
| SR-13 | Info | No independent penetration test has been performed | Open |

### SR-01 — Partial tenant isolation

**Evidence:** `schoolId` is present on `User`, `Role`, `AcademicSession`, `SchoolSetting`, `AuditLog`, `CalendarEvent`, and `LessonPlan`, but absent from `Class`, `Section`, `Subject`, `Student`, fee, finance, staff, library, transport, and inventory tables. Several service queries for those tables use global lookups.

**Impact:** One database can safely serve one school. If two schools share a deployment, academic and financial records are not separated by the schema, and ID-based lookups can cross schools.

**Recommendation:** Keep the single-school deployment model explicit in contracts and operations. Before multi-school use, add `schoolId` to every tenant-owned table, backfill it, add composite unique constraints, update every query to spread `tenant(req)`, and add cross-tenant negative tests.

### SR-02 — Backup confidentiality and coverage

**Evidence:** `BACKUP_ENCRYPTION_KEY` is optional. Without it, backups are gzip-compressed JSON on the API server. Backups contain the whole database but not `uploads/`. The scheduler and files live on the same host as the application.

**Impact:** A stolen backup file exposes all school data and password hashes. Host loss loses both the database and its backups. Uploaded documents are not covered by application backups.

**Recommendation:** Require a 64-hex-character `BACKUP_ENCRYPTION_KEY` in production, store the key separately from the backups, copy encrypted backups off-host, include `uploads/` in infrastructure backups, restrict `backup:*` permissions to super administrators, and run a restore drill before go-live.

### SR-03 — ID-based file and backup access

**Evidence:** `expenseAttachment.findUnique`, student document lookup, `documentFile`, `backupFile`, `verifyBackup`, and `deleteBackup` fetch by primary key without a `schoolId` filter. Permission checks are present, but not a tenant check.

**Impact:** In a single-school deployment this is not cross-tenant exposure. In a shared deployment, a user with the relevant module permission in school A could request an ID belonging to school B.

**Recommendation:** Either keep one school per deployment, or add `schoolId` to file/backup records and include it in every lookup. Prefer unguessable IDs as defence in depth, but do not rely on them instead of authorization.

### SR-04 — Refresh/logout CSRF

**Evidence:** `/auth/refresh` and `/auth/logout` authenticate with an httpOnly cookie and do not require a CSRF token. CORS restricts browser origins and the cookie is `SameSite=Lax`, which blocks cross-site POSTs in current browsers.

**Impact:** Residual risk from older browsers, misconfigured proxies, or a compromised same-site origin. The endpoints only rotate or revoke a session; they do not expose data directly.

**Recommendation:** Validate the `Origin` header on cookie-authenticated endpoints and keep the SPA and API on the same site. If cross-site cookies are ever required, use `SameSite=None; Secure` plus an explicit CSRF token.

### SR-05 — Rate limiting and account lockout

**Evidence:** `express-rate-limit` uses the default in-memory store. Limits are 600 requests/15 min per IP for the API and 20/15 min for login/refresh. There is no per-account lockout or exponential backoff.

**Impact:** Counters reset on restart and are not shared across instances. Distributed credential stuffing or password spraying can stay under the per-IP limit.

**Recommendation:** Use a shared store (Redis) when running more than one instance, add per-account failure tracking with temporary lockout/backoff, and alert on repeated failures or logins from new countries/IP ranges.

### SR-06 — Forced password change is UI-only

**Evidence:** `ProtectedRoute` redirects users with `mustChangePassword`, but the API does not reject other endpoints while the flag is set. `req.user` does not include the flag.

**Impact:** A user who knows a temporary password can call the API directly without changing it. This is mainly a policy gap; the temporary password is still required.

**Recommendation:** Include `mustChangePassword` on the authenticated request context and reject all routes except `GET /auth/me`, `POST /auth/change-password`, and `POST /auth/logout` until it is cleared.

### SR-07 — Unused refresh secret

**Evidence:** `JWT_REFRESH_SECRET` is validated as required, but refresh tokens are opaque random strings hashed with plain SHA-256. The secret is never read.

**Impact:** Operators may believe rotating this secret invalidates sessions; it does not. It also adds an unnecessary secret to manage.

**Recommendation:** Remove the variable, or use it as an HMAC pepper for refresh-token hashes and document that rotation invalidates all sessions.

### SR-08 — Upload malware and inline PDFs

**Evidence:** Type, size, and magic-byte checks are in place, but files are not scanned. Receipt PDFs are served with `Content-Disposition: inline`.

**Impact:** A crafted PDF could exploit a browser PDF viewer or contain active content. The upload still requires an authenticated staff account with create permission.

**Recommendation:** Scan uploads with ClamAV or a hosted scanner, serve untrusted documents as attachments by default, and keep the existing `nosniff` header.

### SR-09 — SPA security headers

**Evidence:** Helmet protects API responses. The Vite build output is static and does not define a CSP. If served by a minimal static server without headers, the SPA lacks CSP, frame, and referrer policies.

**Impact:** Increased impact of any future XSS and clickjacking exposure.

**Recommendation:** Add the headers in the reverse proxy. The Nginx example in `docs/DEPLOYMENT.md` includes CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

### SR-10 — Authentication hardening

**Evidence:** Password policy is at least 8 characters with one uppercase letter and one digit. There is no MFA, breached-password check, or session-management screen for users.

**Impact:** Weak or reused passwords remain the most likely account-compromise path, especially for administrators.

**Recommendation:** Require MFA for administrator and finance roles, raise the minimum length, check against a breached-password list, and expose active-session revocation.

### SR-11 — Log retention and tamper resistance

**Evidence:** Audit logs live in the same PostgreSQL database as the data they describe. Morgan logs go to stdout. No retention policy or off-host shipping is configured.

**Impact:** An attacker with database access can alter or delete audit records. Logs may also grow without bound or contain personal data beyond its retention period.

**Recommendation:** Ship audit and access logs to append-only off-host storage, define retention, restrict database roles that can modify audit tables, and alert on sensitive actions (role changes, restores, backup downloads, mass exports).

### SR-12 — Dependency and secret scanning

**Evidence:** `package-lock.json` is committed and tests/type-checks exist, but there is no CI workflow, `npm audit` gate, Dependabot/Renovate configuration, or secret scanning.

**Impact:** Known vulnerable dependencies or accidentally committed secrets may go unnoticed.

**Recommendation:** Add CI that runs install, type-check, tests, build, `npm audit --omit=dev`, and secret scanning on every pull request. Enable automated dependency updates.

### SR-13 — Independent testing

This review is internal. Before exposing student data to the public internet, commission an independent penetration test covering authentication, authorization, file upload, and the parent/student portal.

## 6. New feature review: Academic Calendar and Lesson Planning

| Area | Assessment |
|---|---|
| Permissions | `calendar` uses VIEW/CREATE/EDIT/DELETE. `lesson_plans` adds VIEW/CREATE/EDIT/DELETE/APPROVE. Routes are permission-gated and audited. |
| Tenant scope | Both models carry `schoolId`; list/detail/update/delete queries filter by it. Sessions are checked against the caller's school. |
| Calendar visibility | Unpublished events are only returned to users with `calendar:EDIT`. |
| Calendar validation | Event type/audience enums, bounded date ranges (366 days), time format checks, end-after-start checks, and audience/class/section consistency checks. |
| Lesson ownership | Teacher-only users can create plans only for sections/subjects they are assigned to; only the owner can edit or delete; class teachers can view plans for their section. |
| Lesson workflow | `DRAFT -> SUBMITTED -> APPROVED/RETURNED`; returned plans become editable again. Only submitted plans can be reviewed. Self-review is blocked. |
| Lesson validation | Maximum 40 items, all item dates must fall inside the plan week, week length capped at 31 days, text lengths bounded. |
| Integrity | One plan per session/section/subject/week; plan numbers come from the shared counter inside the create transaction; items are replaced atomically on save. |
| Tests | Calendar and lesson-plan unit tests cover date maths, workflow gates, scoping helpers, and permission rules. |

**Operational note:** existing installations must grant the new `calendar` and `lesson_plans` permissions to non-admin roles after migration. Re-running the seed does not overwrite existing role grants unless `SEED_RESET_ROLES=true` is explicitly set.

## 7. Recommended remediation order

1. **Before go-live (operations):** set `BACKUP_ENCRYPTION_KEY`, move encrypted backups off-host, back up `uploads/`, restrict backup permissions, configure TLS and the proxy headers/CSP, change all seed credentials, and run a restore drill.
2. **Before go-live (application):** decide and document the single-school assumption; add per-account login backoff if the school is internet-facing; add the Origin check to refresh/logout.
3. **Next iteration:** API-enforced forced password change, server-side CSRF defence, Redis rate-limit store, MFA for administrators, malware scanning for uploads.
4. **Before multi-school:** complete the `schoolId` refactor and add cross-tenant regression tests.
5. **Ongoing:** CI security gates, dependency updates, log shipping, and an annual independent penetration test.

## 8. Go-live security checklist

- [ ] `NODE_ENV=production`, `CLIENT_URL` is the exact HTTPS origin, and TLS terminates at the proxy.
- [ ] `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are independently generated, at least 32 characters, and stored in a secret manager.
- [ ] `BACKUP_ENCRYPTION_KEY` is a 64-hex-character key stored separately from backups.
- [ ] Seeded administrator password has been changed; no default credentials remain.
- [ ] Database uses TLS and a least-privilege application role; migrations use a separate deploy role where possible.
- [ ] `apps/api/uploads` and `apps/api/backups` are on persistent storage, writable only by the API user, and excluded from the web root.
- [ ] Automated database backups are enabled, encrypted, copied off-host, and monitored.
- [ ] Restore has been tested on a staging copy.
- [ ] Reverse proxy sets HSTS, CSP, `X-Frame-Options`, `nosniff`, and `Referrer-Policy`.
- [ ] Rate limits are appropriate for expected traffic; login failures are alerted on.
- [ ] `calendar` and `lesson_plans` permissions have been granted to the intended roles.
- [ ] Audit log retention and off-host shipping are configured.
- [ ] Dependency and secret scanning run in CI.
- [ ] An independent penetration test is scheduled before public launch.
