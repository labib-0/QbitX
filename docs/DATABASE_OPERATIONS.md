# QbitX Database Operations, Migrations, Backup & Seeding Guide

Operational guide for managing PostgreSQL schemas, Drizzle migrations, backups, and deterministic seeding across local PGlite, Docker VPS, and Neon Serverless environments.

---

## 1. Drizzle Migration Workflow (`0000`–`0008`)

All **69 PostgreSQL tables** are declared in [src/server/db/schema.ts](../src/server/db/schema.ts) and tracked under `src/server/db/migrations/`:

1. `0000_unique_solo.sql` — Auth users, sessions, core profiles, tracks, courses, modules, lessons
2. `0001_sour_tenebrous.sql` — Projects, milestones, submissions, AI chats, mentorship requests
3. `0002_panoramic_clint_barton.sql` — Enrollment & constraint refinements
4. `0003_workspace_persistence.sql` — Notes, bookmarks, discussions, replies, notifications
5. `0004_phase2_platform_persistence.sql` — Governance, Mentor Success, Career, GitHub & Automation tables (18 tables)
6. `0005_phase3_community_career_uploads.sql` — Guilds, Learning Family, Coding runs, Mock Interviews, Resumes & Uploads (9 tables)
7. `0006_billing_and_entitlements.sql` — Commercial subscription plans, user subscriptions, invoices & Stripe webhook events (4 tables)

### Commands
```bash
# Generate a new SQL migration from schema changes
npm run db:generate

# Apply pending migrations to configured PostgreSQL database
npm run db:migrate

# Bootstrap demo accounts + full idempotent curriculum & billing seed
npx tsx scripts/bootstrap-demo.ts
```

In Vercel production builds, `scripts/vercel-build.js` verifies `BETTER_AUTH_SECRET`, runs `npx drizzle-kit migrate`, and runs `bootstrap-demo.ts` before `next build`. In Docker Compose deployments, the `migrate` service executes `drizzle-kit migrate` prior to starting the `app` container.

---

## 2. Seed Data Overview

`src/db/seed/index.ts` safely seeds via `.onConflictDoNothing()` / existence checks:
- **Demo Accounts**: Student (`student@qbitx.com`, `jeifer@ndub.edu.bd`), Mentor (`mentor@qbitx.com`, `Dr. Tariqul Islam`, `Eng. Mahbubur Rahman`), and Super Admin (`admin@qbitx.com`).
- **Curriculum & Capstones**: 5 published courses across Software Engineering, Algorithms, Systems, and AI tracks with interactive YouTube/reading/coding-lab lessons and assessments.
- **Commercial Plans & Billing**: `free` ($0/mo), `pro` ($29/mo), and `institution` ($199/mo) tiers plus sample Pro/Institution subscriptions and paid invoices (`billing_invoices`).
- **Community & Governance**: Partner universities (NDUB, BUET, DU-IIT), engineering guilds, study check-ins, moderation queue items, and automation rules.

---

## 3. Backup, Restore & Disaster Recovery

### Automated Backups
- **Neon / Managed Postgres**: Enable continuous Point-in-Time Recovery (PITR) and automated daily snapshots.
- **Docker VPS**: Mount PostgreSQL data on persistent volume `qbitx_pgdata` (`/var/lib/postgresql/data`) and snapshot nightly via cron.

### Manual `pg_dump` & `pg_restore`

> Tip: Automated gzipped backup and safe restore scripts are provided in [`deploy/backup-postgres.sh`](../deploy/backup-postgres.sh) and [`deploy/restore-postgres.sh`](../deploy/restore-postgres.sh).
```bash
# Export compressed backup archive
pg_dump "$DATABASE_URL_UNPOOLED" -F c -b -v -f qbitx_backup_$(date +%Y%m%d).dump

# Restore to a clean database target
pg_restore -d "$DATABASE_URL_UNPOOLED" -v --clean --if-exists qbitx_backup_YYYYMMDD.dump
```
