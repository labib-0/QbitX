# QbitX Production Deployment Guide (Vercel + Docker / VPS)

Step-by-step instructions for deploying QbitX either serverless on **Vercel + Neon PostgreSQL** or self-hosted on a **VPS with Docker Compose + PostgreSQL 16**.

---

## Option A: Vercel + Neon Serverless PostgreSQL

### 1. Required Environment Variables
Configure in Vercel Project Settings (see [.env.example](../.env.example)):
- `DATABASE_URL` & `DATABASE_URL_UNPOOLED` — Neon PostgreSQL connection strings (`?sslmode=require`)
- `BETTER_AUTH_SECRET` — Random 32+ character cryptographic secret
- `BETTER_AUTH_URL` & `NEXT_PUBLIC_APP_URL` — Public HTTPS origin (e.g., `https://qbitx.vercel.app`)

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
2. **`migrate`**: Executes `drizzle-kit migrate` once `postgres` is healthy.
3. **`app`**: Multi-stage Next.js standalone production server (`node server.js`, `NEXT_OUTPUT_STANDALONE=true`) listening on port `3000` with container `HEALTHCHECK` against `/api/health/db` and persistent `qbitx_uploads` volume.

### 3. Optional Post-Deploy Seed & Reverse Proxy
```bash
# Optional: seed initial plans and showcase accounts
docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/billing/plans').then(r=>r.json()).then(console.log)"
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
