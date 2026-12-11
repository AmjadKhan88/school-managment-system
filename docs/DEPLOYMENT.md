# Deployment Guide

This guide describes a production deployment of the School ERP on a single Linux server:

- PostgreSQL 16 (managed or self-hosted)
- Node.js 20+ running the API
- Nginx serving the built React SPA and proxying `/api` to the API
- systemd supervising the API process
- Persistent storage for uploads and application backups

The same steps work on a VM, a bare-metal server, or a container host. If you use containers, keep the working directory, environment variables, and persistent volumes described below.

## 1. Topology and assumptions

```
Browser
  |  HTTPS
  v
Nginx :443
  |-- /            -> apps/web/dist (static SPA)
  |-- /api/...     -> 127.0.0.1:5000 (Express API)
                          |
                          +--> PostgreSQL
                          +--> apps/api/uploads   (persistent)
                          +--> apps/api/backups   (persistent)
```

Important constraints:

- **One school per deployment.** Tenant scoping is complete for identity, sessions, settings, audit, calendar, and lesson plans, but academic and financial tables do not yet carry `schoolId`. See `docs/SECURITY.md` (SR-01).
- **Run one API instance.** The backup scheduler and rate-limit counters are in-process. Multiple API instances would schedule duplicate backups and enforce independent rate limits.
- The API resolves `uploads/` and `backups/` relative to its **working directory**. Always start it from `apps/api`.
- The SPA and API should be served from the **same site** so the `SameSite=Lax` refresh cookie works. The Nginx example below does this.

## 2. Prerequisites

| Requirement | Notes |
|---|---|
| Node.js 20+ | `node --version`; npm 10+ recommended. |
| PostgreSQL 16 | Managed (Neon, RDS, Cloud SQL) or local. |
| Nginx | TLS termination and static hosting. |
| TLS certificate | Let's Encrypt or your organisation's certificate. |
| Build tools | Only needed if a dependency compiles natively; this project does not require them normally. |
| `pg_dump`/`pg_restore` | Match the PostgreSQL major version for infrastructure backups. |

Create a non-root service account and directories:

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin school
sudo mkdir -p /srv/school-erp
sudo chown school:school /srv/school-erp
```

## 3. Install the application

```bash
sudo -u school -H bash
cd /srv/school-erp
git clone <repository-url> .
npm ci
```

`npm ci` installs both workspaces from `package-lock.json`. Do not use `npm install` in production unless you intentionally need to update the lockfile.

## 4. Configure the API environment

Create `apps/api/.env` and restrict it:

```bash
cd /srv/school-erp/apps/api
cp .env.example .env
chmod 600 .env
```

Generate independent secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"  # JWT_ACCESS_SECRET
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"  # JWT_REFRESH_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"  # BACKUP_ENCRYPTION_KEY
```

Production values:

```dotenv
NODE_ENV=production
PORT=5000
CLIENT_URL=https://erp.example.com

DATABASE_URL="postgresql://school_app:strong-password@db.example.com:5432/school_erp?schema=public&sslmode=require"

JWT_ACCESS_SECRET=<48-byte hex>
JWT_REFRESH_SECRET=<48-byte hex>
BACKUP_ENCRYPTION_KEY=<64 hex characters>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=7

# Only used by the first seed run. Change before seeding.
SEED_SCHOOL_NAME="Your School"
SEED_ADMIN_EMAIL=admin@yourschool.com
SEED_ADMIN_PASSWORD=<temporary strong password>
SEED_DEMO_EMAIL=dummy@gmail.com
SEED_DEMO_PASSWORD=<demo password>
```

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | Yes | `production` enables secure cookies and hides debug errors. |
| `PORT` | Yes | API listen port. Keep it bound to localhost via the firewall. |
| `CLIENT_URL` | Yes | Exact browser origin for CORS and cookies. No trailing slash. |
| `DATABASE_URL` | Yes | PostgreSQL connection string. Use TLS for remote databases. |
| `JWT_ACCESS_SECRET` | Yes | Signs 15-minute access tokens. Minimum 32 characters. |
| `JWT_REFRESH_SECRET` | Yes | Currently validated but unused; keep it secret and independent until the code is changed. |
| `ACCESS_TOKEN_TTL` | No | Defaults to `15m`. |
| `REFRESH_TOKEN_TTL_DAYS` | No | Defaults to `7`. |
| `BACKUP_ENCRYPTION_KEY` | Strongly recommended | 32 bytes as 64 hex characters; enables AES-256-GCM backup encryption. Losing it makes encrypted backups unreadable. |
| `SEED_*` | First install | Used by `prisma/seed.ts` to create the school, first session, and administrator. |
| `WHATSAPP_*`, `TWILIO_*`, `SMTP_*` | Optional | Messaging integrations. A channel without credentials is reported as not configured. |

Never commit `.env`. The repository `.gitignore` already excludes it.

Web configuration is **build-time**:

```bash
cd /srv/school-erp/apps/web
cp .env.example .env.production
```

```dotenv
VITE_API_URL=/api/v1
```

Keeping the API on the same origin (`/api/v1`) avoids CORS and cookie problems. If the API is on a different origin, set the full HTTPS URL and update `CLIENT_URL` accordingly, but expect third-party-cookie restrictions.

## 5. Prepare the database

Create the database and a least-privilege application role. Example for self-hosted PostgreSQL:

```sql
CREATE ROLE school_app LOGIN PASSWORD 'strong-password';
CREATE DATABASE school_erp OWNER school_app;
```

For migrations, use the owner or a separate migration role. The runtime role needs normal DML privileges; it does not need `SUPERUSER`, `CREATEDB`, or `CREATEROLE`.

Apply migrations from `apps/api`:

```bash
cd /srv/school-erp
npm run db:generate -w apps/api
npm run db:deploy -w apps/api
```

This runs `prisma migrate deploy` and applies every pending migration in `apps/api/prisma/migrations`.

Check status:

```bash
cd /srv/school-erp/apps/api
npx prisma migrate status
```

If your provider requires a direct connection for migrations (common with pooled endpoints), temporarily point `DATABASE_URL` at the direct endpoint for `prisma migrate deploy`, then switch back to the pooled URL for runtime. Do not edit or delete applied migration files.

### First install: seed

```bash
cd /srv/school-erp
npm run db:seed
```

The seed is idempotent and will:

- register every permission in the catalogue (`module:ACTION`),
- create the school, main branch, active academic session, fee/expense categories, grading scale, designations, departments, and salary components if missing,
- create default roles and their grants,
- create the first super administrator with `mustChangePassword = true`.

Sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` and change the password immediately.

### Upgrades: new permissions

Every release may add permission modules. The migration does **not** insert permission rows; the seed does. After an upgrade, run:

```bash
npm run db:seed
```

The seed only creates missing permission rows and new roles. Existing role grants are intentionally preserved. To apply the current default grants to existing roles:

```bash
SEED_RESET_ROLES=true npm run db:seed
```

**Warning:** `SEED_RESET_ROLES=true` deletes and recreates the grants of every non-wildcard role, discarding customisations. Prefer granting the new modules manually in **Administration -> Roles and Permissions**. For this release, existing installations need to grant:

- `calendar`: VIEW to Principal, Teacher, Class Teacher; full access to Vice Principal; adjust to school policy.
- `lesson_plans`: VIEW + APPROVE to Principal; ALL to Vice Principal; VIEW/CREATE/EDIT/DELETE to Teacher; plus APPROVE for Class Teacher.

## 6. Build

```bash
cd /srv/school-erp
npm run db:generate -w apps/api
npm run typecheck
npm test
npm run build
```

Artifacts:

| Artifact | Path |
|---|---|
| API JavaScript | `apps/api/dist/` (`dist/server.js` entry point) |
| Web static files | `apps/web/dist/` |
| Prisma client | generated into `node_modules/@prisma/client` |

`npm run build` runs the API TypeScript build and the web `tsc --noEmit && vite build`. Vite warnings about large chunks are expected and do not block deployment.

Create persistent, writable directories:

```bash
sudo install -d -o school -g school -m 750 /srv/school-erp/apps/api/uploads
sudo install -d -o school -g school -m 750 /srv/school-erp/apps/api/backups
```

These directories must survive releases and must **not** be inside the Nginx web root.

## 7. Run the API with systemd

Create `/etc/systemd/system/school-erp-api.service`:

```ini
[Unit]
Description=School ERP API
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=school
Group=school
WorkingDirectory=/srv/school-erp/apps/api
EnvironmentFile=/srv/school-erp/apps/api/.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/node dist/server.js
Restart=on-failure
RestartSec=5
TimeoutStopSec=30
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/srv/school-erp/apps/api/uploads /srv/school-erp/apps/api/backups
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now school-erp-api
sudo systemctl status school-erp-api
sudo journalctl -u school-erp-api -f
```

`Environment=NODE_ENV=production` deliberately comes after `EnvironmentFile` so a development value in `.env` cannot override it. `dotenv` does not overwrite variables already set by systemd.

The service must run with `WorkingDirectory=/srv/school-erp/apps/api`; otherwise uploads and backups are written under the wrong directory.

Firewall the API port so only the reverse proxy can reach it:

```bash
sudo ufw allow 'Nginx Full'
sudo ufw deny 5000/tcp
sudo ufw enable
```

## 8. Serve the SPA and proxy the API with Nginx

`/etc/nginx/sites-available/school-erp.conf`:

```nginx
server {
    listen 80;
    server_name erp.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name erp.example.com;

    ssl_certificate     /etc/letsencrypt/live/erp.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/erp.example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;

    root /srv/school-erp/apps/web/dist;
    index index.html;

    # 5 MB uploads plus multipart overhead; JSON bodies are capped at 1 MB by the API.
    client_max_body_size 6m;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options            "nosniff" always;
    add_header X-Frame-Options                   "DENY" always;
    add_header Referrer-Policy                   "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy                "camera=(), microphone=(), geolocation=()" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" always;

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }

    location /assets/ {
        expires 30d;
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Enable it:

```bash
sudo ln -s /etc/nginx/sites-available/school-erp.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

The CSP allows the styles React/Tailwind need (`'unsafe-inline'` for style attributes and Recharts). If you add a new third-party script, font, or API origin, update the policy deliberately.

## 9. Post-deployment smoke test

1. `curl -fsS https://erp.example.com/api/v1/health` returns `{"success":true,"status":"ok",...}`.
2. Open the SPA over HTTPS. There are no mixed-content or CORS errors in the browser console.
3. Sign in with the seeded administrator. The app forces a password change.
4. Create or confirm the active academic session.
5. Open **Academic Management -> Academic Calendar**, create a whole-school event, and confirm it appears in month and list views.
6. Open **Academic Management -> Lesson Planning**, create a plan as a teacher, add a lesson, save, submit, and approve it as a coordinator.
7. Confirm a teacher can see only their own/class plans and cannot approve their own plan.
8. Open **Administration -> Backup and Restore**, run a manual backup, verify it, and confirm the file is encrypted when `BACKUP_ENCRYPTION_KEY` is set.
9. Check `journalctl -u school-erp-api` for errors and confirm no stack traces are returned to the browser.
10. Confirm `uploads/` and `backups/` contain files owned by `school:school` and survive a service restart.

## 10. Backups and restore

There are three independent things to back up:

| Item | Method | Notes |
|---|---|---|
| Database | Application backups and/or `pg_dump` | Application backups are whole-database snapshots. |
| Uploaded files | Filesystem backup/rsync | **Not** included in application backups. |
| Backups and keys | Off-host encrypted storage | Losing `BACKUP_ENCRYPTION_KEY` makes encrypted backups useless. |

### Application backups

Configure the schedule in **Administration -> Backup and Restore**. Scheduled retention defaults to 14; safety backups before a restore are kept separately (up to five); manual backups are never auto-deleted.

The API writes `.sbk` files in `apps/api/backups` and records status in the database. Encrypted files start with the `SBKE1` magic header. Always copy completed backups off the server:

```bash
rsync -a --delete /srv/school-erp/apps/api/backups/ backup-host:/srv/backups/school-erp/app-backups/
```

Restoring through the application:

1. Deploy the **same migration version** that produced the backup. The API refuses cross-version restores.
2. Ensure `BACKUP_ENCRYPTION_KEY` is the key used when the backup was written.
3. Open **Backup and Restore**, choose the backup, enter your password, and restore.
4. The API creates a `PRE_RESTORE` safety backup first and restores in one transaction.
5. Everyone must sign in again after a restore because refresh tokens are excluded from backups.

### Infrastructure database backups

Take a nightly custom-format dump and keep at least 14 daily and 8 weekly copies off-host:

```bash
sudo install -d -o postgres -g postgres -m 700 /var/backups/school-erp
sudo -u postgres pg_dump "$DATABASE_URL" \
  --format=custom --no-owner --no-acl \
  --file="/var/backups/school-erp/db-$(date +%F).dump"
```

Restore into a fresh database:

```bash
createdb school_erp_restore
pg_restore --no-owner --no-acl --dbname=school_erp_restore /var/backups/school-erp/db-2026-12-11.dump
```

Encrypt off-host copies with `age`, `gpg`, or your cloud storage's server-side encryption, and test a restore into staging at least quarterly.

### Uploads

```bash
rsync -a /srv/school-erp/apps/api/uploads/ backup-host:/srv/backups/school-erp/uploads/
```

Restore the directory with the same ownership (`school:school`) and permissions.

## 11. Upgrades and rollback

### Upgrade procedure

```bash
# 1. Take a backup and note the current commit
cd /srv/school-erp
git rev-parse HEAD > /var/backups/school-erp/last-good-commit.txt

# 2. Deploy new code
git fetch --all
git checkout <new-tag-or-commit>
npm ci

# 3. Build and migrate
npm run db:generate -w apps/api
npm run typecheck
npm test
npm run build
npm run db:deploy -w apps/api
npm run db:seed            # registers new permission rows; preserves existing grants

# 4. Restart and verify
sudo systemctl restart school-erp-api
sudo systemctl reload nginx
curl -fsS https://erp.example.com/api/v1/health
```

Schedule a short maintenance window. A single API process restarts briefly; in-flight requests fail and users may need to retry.

### Rollback

- **Application-only rollback:** check out the previous commit, run `npm ci`, `npm run db:generate -w apps/api`, `npm run build`, and restart. Additive migrations usually remain compatible with the older code.
- **Database rollback:** Prisma migrations in this repository have no down scripts. If a migration is destructive or incompatible, restore the pre-upgrade database dump and the matching code version. Do not try to edit migration history in production.
- **Application backup rollback:** only restore a `.sbk` file into the exact migration version that created it.

## 12. Monitoring and maintenance

Minimum production monitoring:

- HTTPS health check on `/api/v1/health` every minute from outside the server.
- systemd restart alerts for `school-erp-api`.
- Disk usage alerts for `/srv/school-erp/apps/api/uploads`, `/srv/school-erp/apps/api/backups`, and `/var/backups`.
- Backup status: last successful scheduled backup, failed runs, and off-host copy age.
- PostgreSQL: connections, CPU, storage, slow queries, and connection-limit headroom.
- Login failures and audit events for role changes, restores, backup downloads, and mass exports.
- Log retention and shipping (`journalctl` is not a long-term store).

Useful commands:

```bash
sudo journalctl -u school-erp-api --since "1 hour ago"
sudo systemctl status school-erp-api
cd /srv/school-erp/apps/api && npx prisma migrate status
curl -fsS http://127.0.0.1:5000/api/v1/health
```

If the database is managed and sleeps when idle (for example a free Neon plan), expect the first request after idle to be slower. Keep the API process alive; do not add a health check that defeats the provider's sleep policy unless you accept the cost.

## 13. Scaling notes

This release is designed for one API instance. Before scaling horizontally:

- Move rate limiting to a shared Redis store.
- Run the backup scheduler in exactly one instance (or add a distributed lock).
- Review the in-process `busy` lock used for backup/restore.
- Ensure all instances share `uploads/` and `backups/` (object storage or a shared volume).
- Set PostgreSQL `connection_limit` in `DATABASE_URL` so the total across instances stays within the database plan.
- Keep sessions stateless (they already are: JWT + DB-stored refresh tokens), so no sticky sessions are required.

## 14. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Browser shows CORS error | `CLIENT_URL` does not exactly match the browser origin | Set the scheme + host + port exactly, restart the API. |
| Login succeeds then immediately returns to login | Refresh cookie not sent | Use HTTPS, same site for SPA and API, and check the proxy forwards `Host` and `X-Forwarded-Proto`. |
| `413 Payload Too Large` on upload | Nginx body limit too low | Raise `client_max_body_size` to at least 6 MB. |
| `P1001` cannot reach database | Wrong URL, firewall, or TLS mode | Test with `psql`, add `sslmode=require`, allow the server IP. |
| `P2021` table does not exist | Migrations not applied | Run `npm run db:deploy -w apps/api`. |
| Backup restore refused | Different migration version | Deploy the code version matching the backup, or restore a database dump instead. |
| “This backup is encrypted” | Missing key | Set `BACKUP_ENCRYPTION_KEY` to the exact key used when the backup was written. |
| Files missing after deploy | API started from the wrong working directory | Start from `apps/api`; keep `uploads/` and `backups/` persistent. |
| `EACCES` writing uploads/backups | Directory ownership | `chown -R school:school` on both directories. |
| `429 Too Many Requests` | Rate limit | Wait for the window to reset; tune limits only after reviewing abuse risk. |
| Blank page after deploy | SPA fallback missing | Use `try_files $uri $uri/ /index.html;`. |
| Calendar/lesson-plan menu missing | Role lacks the new module permissions | Grant `calendar` / `lesson_plans` in Roles and Permissions. |

## 15. Production checklist

- [ ] Node 20+, `npm ci`, lockfile unchanged.
- [ ] `NODE_ENV=production`; `.env` mode `600`, owned by the service user.
- [ ] Independent JWT secrets; `BACKUP_ENCRYPTION_KEY` set and stored separately.
- [ ] PostgreSQL TLS enabled; application role least-privilege.
- [ ] `prisma migrate deploy` succeeded; `prisma migrate status` clean.
- [ ] Seed run; seeded admin password changed.
- [ ] `calendar` and `lesson_plans` grants assigned.
- [ ] API running from `apps/api` under systemd with persistent uploads/backups.
- [ ] Nginx TLS, HSTS, CSP, SPA fallback, and body limit configured.
- [ ] Firewall blocks direct access to port 5000.
- [ ] Health check and external uptime monitor configured.
- [ ] Application backups encrypted and copied off-host; database dumps and uploads backed up.
- [ ] Restore drill completed on staging.
- [ ] Logs and audit events shipped/retained.
- [ ] Smoke test passed end-to-end.
- [ ] Security review actions in `docs/SECURITY.md` completed or explicitly accepted.
