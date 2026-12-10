# QbitX Changelog & Implementation Log

Complete engineering changelog from Baseline (RC-1) through **Loop Closure, Cold-Start UX, Vision Alignment & VPS Launch Kit (v1.8.0)**.

---

## v1.8.0 — December 2026 (Loop Closure, Cold-Start UX, Vision Alignment & VPS Launch Kit)

### Mentor Milestone Queue & Recruiter Portfolio Loop
- Added `GET /api/mentor/milestones` (`requireMentor`) and extended `PATCH /api/projects/[id]/milestones` with optional `endorseSkills`, readiness synchronization (`syncProjectApprovalReadiness`), and real-time `notification:new` SSE pushes.
- Upgraded `AssignmentReviewWidget.tsx` with a live **Project Milestones Queue** (`?tab=milestones`), rubric feedback form, **Approve Milestone** / **Request Revision** actions, and surfaced live milestone review counts in `MentorOverviewWidget.tsx` & `AssessmentReviewCenter.tsx`.
- Enhanced `/portfolio/[username]` and `/verify-certificate` (`?code=` / `?id=`) with `PortfolioInteractiveControls.tsx` (**Copy Portfolio Link**, Print/PDF export, SSR-safe collapsible milestone proofs, and clickable verification codes).

### Cold-Start UX Hardening & Playable Curriculum Depth
- Added a cold-start baseline guard in `src/server/career/roadmap-engine.ts` (`readinessScore = 0` for fresh users with no diagnostic/skills/enrollments) and removed static fallback mocks from `RunningCourseCard.tsx`, `AllCoursesGrid.tsx`, `RightSidebar.tsx`, `MentorOverviewWidget.tsx`, and `AssignmentReviewWidget.tsx`.
- Added 1-click diagnostic/enrollment/squad empty-state CTAs across `AcademicEngine.tsx`, `SkillEngine.tsx`, `TeamWorkspaceWidget.tsx`, and fixed broken `/student/courses` links to `/courses`.
- Added **Reset Starter** and contextual **Request Socratic Hint** controls inside `CodingPlayground.tsx`, plus deeper DSA & Cloud coding labs and project milestones in `src/db/seed/index.ts`.

### Vision-Aligned Landing Page & VPS Operations Kit
- Updated landing page sections (`hero.tsx`, `how-it-works.tsx`, `features.tsx`, `ai-mentor.tsx`, `projects.tsx`, `statistics.tsx`, `faq.tsx`) to reflect the exact v1.7.0+ CS-to-industry continuous career loop and real platform links.
- Added zero-DB `GET /api/health/live` liveness probe (wired into `Dockerfile`, `docker-compose.yml`, and `scripts/smoke-test.ts`) alongside `deploy/` templates (`Caddyfile`, `nginx.conf`, `backup-postgres.sh`, `restore-postgres.sh`, `qbitx-cron.example`).

---

## v1.7.0 — December 2026 (Connected Student-to-Industry Career Engine)

### Schema & Migration `0008_connected_career_journey.sql` (69 Tables)
- Added `careerRoleBlueprints`, `studentMilestoneProgress`, `capstoneTeamMembers`, `capstoneTeamTasks`, and `peerReviews`.
- Extended `studentProfiles` (`targetRoleSlug`, `academicSubjects`, `diagnosticScore`, `diagnosticAnswers`) and `skillAssessments` (`verificationStatus`, `evidenceSummary`, `lastVerifiedAt`).

### Personalized Diagnostic, Skill-Gap Engine & Readiness Loop
- Upgraded `/onboarding` and `/api/student/onboarding` with university CS subject mapping, role blueprint selection, and role-tailored diagnostic MCQs driving `src/server/career/roadmap-engine.ts`.
- Implemented `src/server/career/readiness-sync.ts` wired into `/api/content/progress`, `/api/content/assessments/[id]/submit`, and `/api/projects/[id]/review` so course completions, passing quizzes, and mentor capstone approvals automatically verify skills (`quiz_verified`, `project_verified`, `mentor_endorsed`), advance milestones, and promote capstones to `portfolioItems`.
- Launched `GET /api/student/journey`, `JourneyHeroCard.tsx`, real DB-backed `AcademicEngine.tsx` (eliminating static cohort placeholders), and verification badges across `SkillEngine.tsx` & `SkillMatrixWidget.tsx`.

### Context-Aware AI Tutor, Guided Project Milestones & Collaborative Squads
- Added `explain_concept`, `socratic_debug`, `code_review`, and `career_coach` modes across `/api/ai/chat`, `DemoAIProvider`, `FutureLLMProviders`, `CodingPlayground`, and `AIWorkspaceAssistant` with live code & test failure attachment.
- Implemented `GET / POST / PATCH /api/projects/[id]/milestones` wired into `ProjectsWidget.tsx` (and eliminated static fallback project items).
- Built `/api/teams`, `/api/teams/[id]/members`, `/api/teams/[id]/tasks`, `/api/teams/[id]/reviews`, `TeamWorkspaceWidget.tsx`, and live squad task/peer-review counts in mentor `TeamSupervisionWidget.tsx`.

### Intelligent Mentor Matching & Verified Portfolio / LaTeX CV Sync
- Built deterministic matching engine (`src/server/mentorship/matcher.ts`) and `GET /api/mentors/recommended`, surfacing match percentages and transparent reasons on Student Dashboard (`RecommendedMentorsCard.tsx`) and SSR `/mentors`.
- Upgraded `/portfolio/[username]`, `/api/career/resume`, `ResumeBuilder.tsx`, and `/api/portfolio/cv/latex` with target career track badges, skill verification tiers, verified milestone counters, and squad contribution summaries.

---

## v1.6.1 — December 2026 (CI Parity, Production Demo Switch & Metadata Polish)
- **PostgreSQL 16 & Docker Parity**: Fixed `phase5-public-cron-privacy.test.ts` pre-migrated schema detection on PostgreSQL 16 CI, added SSL mode negotiation & clean `closeDb()` pool teardown across CLI scripts (`scripts/bootstrap-demo.ts`, `scripts/bootstrap-admin.ts`), and bundled dependency-free `scripts/migrate-standalone.mjs` in the `Dockerfile` `runner` stage.
- **Production Demo Guardrails (`QBITX_DEMO_MODE=false`)**: Added `isDemoModeEnabled()` blocking `/api/auth/demo-login` (`403`), hiding 1-click demo buttons and hardcoded presets across `/login`, `/login/student`, and `/login/mentor`, suppressing dev outbox link previews, enforcing Stripe config for paid checkout/switches, and supporting operator `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` bootstrap via `npm run db:bootstrap-admin`.
- **Metadata, Hydration & E2E Console Audit**: Fixed `AuthLayout` SSR hydration mismatch, added OpenGraph/favicon `<title>` & `<meta description>` across `/portfolio/[username]`, `/verify-certificate`, and `/docs`, tightened Playwright duplicate-alert locators against `#__next-route-announcer__`, and enforced zero uncaught `pageerror`/hydration/CSP/404 asset checks across all Playwright specs.

---

## v1.6.0 — December 2026 (Public Catalog, Scheduled Cron Worker, Account Privacy & CI Parity)

### Public Discovery & SEO Conversion Funnel
- Launched server-rendered `/courses` (search, track, difficulty filters, featured badges), `/courses/[id]` (expandable syllabus preview without gated lesson content/answers, dynamic `generateMetadata()`, JSON-LD `Course` structured data, smart enroll/register CTA), and `/mentors` (approved mentors directory + 1:1 request modal).
- Updated `Navbar`, `Footer`, `LearningTracksSection`, `/robots.txt`, and dynamic database-backed `/sitemap.xml` plus internal `?redirect=` support across student auth flows.

### Scheduled Cron Automation Worker (`0007_public_catalog_and_cron.sql`)
- Expanded Drizzle PostgreSQL schema to **64 tables**, adding `cronRuns`, `courses.requiredTier`, and `officeHourSessions.reminderSentAt`.
- Implemented idempotent `runScheduledMaintenance()` (`src/server/automation/cron-runner.ts`) and `/api/cron/run` (`Bearer <CRON_SECRET>` or Admin session) for queued job processing, PASS inactivity interventions, 24-hour office-hour email/in-app reminders, and expired token/session hygiene.
- Added `vercel.json` cron schedule and Admin `SystemHealthWidget` **Maintenance & Cron Jobs** telemetry + **Run Maintenance Now** trigger.

### Account Security & Data Privacy Controls
- Added `GET / DELETE /api/student/sessions`, `POST /api/student/account/password`, `GET /api/student/account/export` (portable JSON archive excluding credential secrets), and hardened `DELETE /api/student/account` (confirmed `"DELETE"`, demo showcase protection, subscription cancellation, FK-safe anonymization, cookie clearing).
- Wired complete **Security & Privacy** UI panel inside `SettingsWidget.tsx`.

### CSP Hardening, PostgreSQL 16 CI Parity & Smoke Testing
- Enabled scoped `Content-Security-Policy` headers in `next.config.ts` and `src/proxy.ts` compatible with Blob Web Workers, YouTube embeds, SSE, and Stripe.
- Added native `pg` (`drizzle-orm/node-postgres`) TCP support alongside Neon HTTP and PGlite, expanded `.github/workflows/ci.yml` with `postgres-parity` (`postgres:16-alpine`) and `docker-build` jobs, and added `scripts/smoke-test.ts` (`npm run smoke-test`).

---

## v1.5.0 — December 2026 (Commercial Billing, SSE Real-Time, Pluggable S3/Redis, Observability & Docker)

### Monetization, Subscriptions & Entitlements (`0006_billing_and_entitlements.sql`)
- Expanded PostgreSQL Drizzle schema to **63 tables**, adding `subscriptionPlans`, `userSubscriptions`, `billingInvoices`, and `billingEvents`.
- Implemented pluggable Stripe Checkout / Customer Portal / HMAC-SHA256 webhook processing with deterministic Demo Checkout fallback (`src/server/billing/index.ts`).
- Exposed `/api/billing/plans`, `/subscription` (including downloadable receipts), `/checkout`, `/portal`, `/webhook`, and `/api/admin/billing`.
- Enforced tier quotas (`checkEntitlement`) across AI chat, AI code reviews, and mock interviews while wiring Pricing CTAs (`src/sections/pricing.tsx`), Student Billing UI (`SettingsWidget.tsx`), signup `?plan=` carry-through, and Admin MRR KPIs (`PlatformOverviewWidget.tsx`).

### Real-Time Updates via Server-Sent Events (SSE)
- Built pub/sub event broker (`src/server/realtime/broker.ts`) paired with authenticated `/api/realtime/stream` (`text/event-stream`, keep-alive heartbeats, DB poll consistency, `AbortSignal` cleanup).
- Built `useRealtimeEvents` React hook with exponential backoff reconnect and tab-visibility polling fallback, wired into `TopNavbar`, `NoticePanel`, `MentorMessagingCenter`, and `LiveSessionViewer`.

### Production Infrastructure, Observability, Assets & Accessibility
- Refactored `/api/uploads` to use `StorageProvider` (`S3CompatibleStorageProvider` AWS SigV4 REST client + zero-NFT-warning `LocalStorageProvider`).
- Upgraded rate limiting (`src/server/http/rate-limit.ts`) with optional Upstash Redis REST pipeline support and standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers.
- Added structured JSON logger (`src/server/observability/logger.ts`), `x-request-id` proxy header injection (`src/proxy.ts`), expanded `/api/admin/health` & `SystemHealthWidget` telemetry, `src/app/global-error.tsx`, portal `loading.tsx` skeletons, 97%+ logo compression (`public/logo_transparent_low_res.png` & `.webp`), and Escape/focus-trap dialog accessibility.

### Docker/VPS Packaging & Flat Documentation Consolidation
- Added multi-stage `Dockerfile`, `.dockerignore`, and `docker-compose.yml` (PostgreSQL 16 + auto-migrate + standalone app).
- Flattened `/docs/` completely (eliminating `docs/adr/`, `docs/database/`, and cluttered root audit Markdown reports).

---

## v1.4.0 — December 2026 (Interactive Closure, Course Studio & Security Hardening)
- Expanded schema to 59 tables (`0005`), completed Community Guilds, Learning Family, CodingPlayground Web Worker sandbox, Video resume, Live Q&A, AI Mock Interviews, Resume Builder, End-to-End Mentor Authoring Studio (`requireCourseOwnership`), Resend/SMTP email, magic-byte uploads, ESLint warning cleanup (`634 -> 0`), and CI gate (`.github/workflows/ci.yml`).

---

## v1.3.0 — November 2026 (Admin, Mentor Success & Multi-Provider AI Backend Wiring)
- Replaced mock widgets with Drizzle persistence across Admin governance, Mentor success, GitHub sync, Support, Career, Global Search, and Gemini/OpenAI/Anthropic LLM adapters.

---

## v1.2.0 — June 2026 (Live `/docs` Showcase & Access Window Scheduler)
- Launched `/docs` combining YC Pitch Deck, Technical Whitepaper, Live System Metrics, Team Showcase, and Admin visibility scheduling.
