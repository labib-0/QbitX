# QbitX Production Deployment Guide (Vercel + Docker / VPS)

Step-by-step instructions for deploying QbitX either serverless on **Vercel + Neon PostgreSQL** or self-hosted on a **VPS with Docker Compose + PostgreSQL 16**.

---

## Option A: Vercel + Neon Serverless PostgreSQL

### 1. Required Environment Variables
Configure in Vercel Project Settings (see [.env.example](../.env.example)):
- `DATABASE_URL` & `DATABASE_URL_UNPOOLED` — Neon PostgreSQL connection strings (`?sslmode=require`)
- `BETTER_AUTH_SECRET` — Random 32+ character cryptographic secret
- `BETTER_AUTH_URL` & `NEXT_PUBLIC_APP_URL` — Public HTTPS origin (e.g., `https://qbitx.vercel.app`)
- `QBITX_DEMO_MODE` — Set `"false"` in production for real users (hides 1-click demo buttons, blocks `/api/auth/demo-login`, disables demo paid checkout fallback, and skips demo seeding during build). Keep `"true"` only for judge/staging previews.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` — Operator credentials for initial real-user Super Admin provisioning via `npm run db:bootstrap-admin` without seeding demo students.

### 2. Optional Production Integrations
- **Commercial Billing**: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PRO`, `STRIPE_PRICE_ID_INSTITUTION` (falls back cleanly to Demo Checkout when unset)
- **Durable Object Storage**: `STORAGE_S3_BUCKET`, `STORAGE_S3_REGION`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, `STORAGE_S3_PUBLIC_URL` (compatible with AWS S3, Cloudflare R2, MinIO)
- **Distributed Rate Limiting**: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- **Multi-Provider AI**: `AI_PROVIDER`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`
- **Email Delivery**: `RESEND_API_KEY`, `EMAIL_FROM` or `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS`
- **Scheduled Maintenance Cron**: `CRON_SECRET` — Cryptographic bearer token used by Vercel Cron (`vercel.json`) or VPS `crontab` when calling `/api/cron/run`

### 3. Build, Cron & Release Flow
Vercel executes `vercel.json` scheduled maintenance (`0 6 * * *` -> `GET /api/cron/run`) and runs `npm run vercel-build` (`node scripts/vercel-build.js`), which:
1. Enforces non-default `BETTER_AUTH_SECRET` and real `DATABASE_URL` in production.
2. Applies pending Drizzle migrations (`npx drizzle-kit migrate`).
3. Idempotently bootstraps demo users and initial curriculum/billing data (`npx tsx scripts/bootstrap-demo.ts`).
4. Runs `npx next build`.

---

## Option B: Self-Hosted VPS with Docker & PostgreSQL 16

### 1. Prepare Environment
Copy `.env.example` to `.env` and populate at minimum `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, `BETTER_AUTH_URL`, and `NEXT_PUBLIC_APP_URL`.

### 2. Launch Full Stack
```bash
docker compose up -d --build
```
`docker-compose.yml` orchestrates three services:
1. **`postgres`**: PostgreSQL 16 Alpine with `qbitx_pgdata` persistent volume and `pg_isready` healthcheck.
2. **`migrate`**: Standalone `runner` stage executing `node scripts/migrate-standalone.mjs` (zero `devDependencies` required) once `postgres` is healthy.
3. **`app`**: Multi-stage Next.js standalone production server (`node server.js`, `NEXT_OUTPUT_STANDALONE=true`, defaulting to `QBITX_DEMO_MODE=false`) listening on port `3000` with container `HEALTHCHECK` against `/api/health/live` (paired with `/api/health/db` readiness) and persistent `qbitx_uploads` volume. Production reverse-proxy templates (`deploy/Caddyfile`, `deploy/nginx.conf`), PostgreSQL backup/restore scripts (`deploy/backup-postgres.sh`, `deploy/restore-postgres.sh`), and `deploy/qbitx-cron.example` live under `deploy/`.

### 3. Production Operator Bootstrap & Reverse Proxy
```bash
# Provision an initial real Super Admin without seeding demo showcase accounts:
docker compose exec -e ADMIN_EMAIL="ops@company.com" -e ADMIN_PASSWORD="StrongRandomPassword!" app \
  sh -c "node scripts/migrate-standalone.mjs"
# Or from a checkout with tsx:
ADMIN_EMAIL="ops@company.com" ADMIN_PASSWORD="StrongRandomPassword!" npm run db:bootstrap-admin
```
Terminate TLS/HTTPS in front of port `3000` using Caddy, Nginx, or Cloudflare Tunnel, ensuring proxy buffering is disabled for SSE (`/api/realtime/stream` already sends `X-Accel-Buffering: no`).

### 4. VPS Scheduled Maintenance Crontab
Configure Linux `crontab -e` or a `systemd` timer to invoke the idempotent worker hourly or daily:
```bash
# Run QbitX scheduled maintenance every hour (processes queued jobs, reminders, PASS scans, token cleanup)
0 * * * * curl -fsS -X POST https://your-domain.com/api/cron/run -H "Authorization: Bearer ${CRON_SECRET}" >/dev/null
```

### 5. Post-Deploy Verification (`smoke-test`)
Verify public HTML routes, SEO directives, database readiness, HTTP/CSP security headers, and unauthenticated `401` protection against your deployed URL:
```bash
npm run smoke-test -- https://your-domain.com
```
