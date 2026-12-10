# QbitX Automated Testing & Verification Strategy

Comprehensive multi-layer verification suite covering Drizzle PostgreSQL migrations, API security & RBAC guards, commercial billing, real-time SSE streams, storage/rate-limit infrastructure, production compilation, and Desktop + Mobile Playwright journeys.

---

## 1. Automated Verification Stack

| Layer | Runner | Scope |
| :--- | :--- | :--- |
| **Type Safety** | `npx tsc --noEmit` | Full-project strict TypeScript check (`0` errors) |
| **Code Quality** | `npm run lint` | ESLint across Next.js 16 + React 19 (`0` errors, `0` warnings) |
| **Unit & Integration** | `npx vitest run` | **19 test files / 152 tests** against isolated PGlite, PostgreSQL 16 (CI), & route handlers |
| **Database Seed** | `npx tsx scripts/bootstrap-demo.ts` | Idempotent bootstrap of demo accounts, curriculum, career blueprints, teams, billing tiers, and cron seed |
| **Production Build** | `node scripts/vercel-build.js` | Next.js 16.2.10 Turbopack build (**124 static/optimized pages**, **94 API routes**, `0` NFT warnings) |
| **Browser E2E** | `npm run test:e2e` | **46 Playwright checks** across `Desktop Chrome` and `Mobile Responsive` (`Pixel 5`) with runtime error/CSP/404 audit |
| **Post-Deploy Smoke** | `npm run smoke-test` | Verifies public HTML/SEO (`200`), favicon/OpenGraph image, health/billing JSON, security/CSP headers, and `401` enforcement |
| **CI Release Gate** | `.github/workflows/ci.yml` | Runs full `verify`, `postgres-parity` (`postgres:16-alpine`), and `docker-build` jobs on `main` |

---

## 2. Key Test Suites (`src/tests/` & `e2e/`)

- **Database & Migrations (`migrations.test.ts`, `database.test.ts`)**: Verifies `_journal.json` entries `0000`–`0008` (**69 PostgreSQL tables**), clean schema upgrades, FK cascades, and production `DATABASE_URL` enforcement.
- **Security, RBAC & Uploads (`api-security.test.ts`, `auth-security.test.ts`, `phase3-security-authoring.test.ts`)**: Verifies unauthenticated `401` rejections, IDOR ownership protection (`requireCourseOwnership`), upload MIME & magic-byte validation, >5 MB / path-traversal rejections, security/CSP headers, `/robots.txt`, and dynamic `/sitemap.xml`.
- **Billing, Real-Time SSE & Infra (`phase4-billing-realtime-infra.test.ts`)**: Verifies Demo Checkout upgrades, downloadable receipts, Stripe HMAC signature verification & event deduplication, HTTP `402` plan quota enforcement, Admin MRR KPIs, authenticated SSE handshake/filtering, S3 SigV4 & local `StorageProvider`, and Upstash Redis rate-limit headers.
- **Public Catalog, Scheduled Cron & Privacy (`phase5-public-cron-privacy.test.ts`)**: Verifies public syllabus isolation (zero answer/content leaks), `/api/cron/run` bearer secret & idempotent interventions/reminders/cleanup, active session management, password rotation, secret-free JSON data export, and safe demo-protected account deletion.
- **Connected Career Journey (`phase6-connected-journey.test.ts`)**: Verifies `/onboarding` diagnostic roadmap & readiness scoring, automatic skill/portfolio synchronization on quiz/project completions, context-aware AI tutor (`socratic_debug` & `career_coach` modes), guided project milestone approvals, collaborative squad Kanban tasks & peer reviews, and intelligent mentor matching.
- **Playwright Browser Journeys (`e2e/student.spec.ts`, `e2e/mentor.spec.ts`, `e2e/admin.spec.ts`)**: End-to-end verification across public `/courses` & `/courses/[id]` syllabus preview, `/mentors` directory, registration, Career Diagnostic onboarding, Continuous Journey hero & CS-to-industry bridge, Socratic Debug tutor, Collaborative Squads & peer review, Verified Portfolio badges, Billing/SSE/Security controls, Mentor Studio, and Admin Governance.
