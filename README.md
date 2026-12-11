# School ERP

Monorepo: `apps/api` (Express + TypeScript + Prisma + PostgreSQL) and `apps/web` (React + TypeScript + Tailwind).

## Quick start

```bash
# 1. Install everything (run at repo root)
npm install

# 2. Start PostgreSQL (or point DATABASE_URL at your own server)
npm run db:up

# 3. Configure environment
cp apps/api/.env.example apps/api/.env      # then replace both JWT secrets
cp apps/web/.env.example apps/web/.env

# 4. Generate Prisma client, apply existing migrations, seed roles + first admin
npm run db:generate -w apps/api
npm run db:deploy   -w apps/api
npm run db:seed

# 5. Run both apps
npm run dev          # web: http://localhost:5173   api: http://localhost:5000/api/v1
```

Sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `apps/api/.env`, then change the password.

The seed also creates a read-only demo administrator: `dummy@gmail.com` / `dummy@890`. It can open every module but the API rejects all create, update, delete, approve, and other write requests for this account. Override the credentials with `SEED_DEMO_EMAIL` and `SEED_DEMO_PASSWORD` before seeding.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | API and web together |
| `npm run typecheck` | Type-check both apps |
| `npm test` | API tests (Vitest + Supertest) |
| `npm run build` | Production builds |
| `npm run db:studio -w apps/api` | Browse the database |

For production, use `npm run db:deploy -w apps/api` (`prisma migrate deploy`) instead of `db:migrate`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation
- [Architecture and build plan](docs/ARCHITECTURE.md)
- [Security review](docs/SECURITY.md)
- [Deployment guide](docs/DEPLOYMENT.md)

## Conventions
- Every API route: `authenticate` -> `authorize(module, action)` -> `validate(zodSchema)` -> controller -> service.
- Tenant-owned tables carry `schoolId`; queries on those tables spread `tenant(req)`. Academic and financial catalogue tables are currently global, so one deployment serves one school.
- Money columns: `@db.Decimal(14, 2)`. Never floats.
- Financial records are never deleted; reverse with a new entry and write an audit log.
- New module = new folder in `apps/api/src/modules/<name>/` with `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.schema.ts`, registered in `src/routes.ts`.
