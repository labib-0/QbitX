# QbitX Architecture Decision Records (ADRs)

Consolidated architectural decisions guiding the QbitX platform from baseline design through commercial production hardening.

---

## ADR-001: Next.js 16 (App Router) & React 19 Full-Stack Runtime
- **Status**: Accepted
- **Decision**: Adopt Next.js 16 (`src/proxy.ts`, Server Components, Route Handlers, Turbopack) paired with React 19 and strict TypeScript (`tsc --noEmit`).
- **Rationale**: Combines edge-safe proxy security headers/request IDs, SEO pre-rendering (`/sitemap.xml`, `/robots.txt`, `/portfolio/[username]`, `/docs`), and co-located API route handlers in one unified codebase.

---

## ADR-002: Neon PostgreSQL + Drizzle ORM + Embedded PGlite Parity
- **Status**: Accepted *(Supersedes earlier Supabase prototype)*
- **Decision**: Standardize data persistence on Drizzle ORM (`src/server/db/schema.ts`, migrations `0000`–`0006`, **63 relational tables**) targeting Neon Serverless PostgreSQL or self-hosted PostgreSQL 16 in production, and embedded `@electric-sql/pglite` (`.local-db`) for zero-config local development and isolated integration testing.
- **Enforcement**: `src/server/db/index.ts` prohibits PGlite fallback when `NODE_ENV === "production"` unless explicit test override `ALLOW_PGLITE_TEST=true` is provided.

---

## ADR-003: Better-Auth Sessions, Server RBAC & Course Ownership IDOR Guards
- **Status**: Accepted
- **Decision**: Use Better-Auth (`src/server/auth/index.ts`) backed by PostgreSQL sessions paired with server-side route guards (`requireUser`, `requireMentor`, `requireAdmin`) and resource ownership verification (`requireCourseOwnership`).
- **Rationale**: Prevents client-trusted identity spoofing and enforces tenant isolation on courses, modules, lessons, assessments, uploads, and mentor workflows.

---

## ADR-004: Database-Backed Automation & Event Pipeline
- **Status**: Accepted
- **Decision**: Persist workflow triggers, scheduled batch jobs, and execution history in PostgreSQL (`automationRules`, `automationJobs`, `automationLogs`, `learningEvents`) via `src/services/automation/AutomationPersistence.ts`.
- **Triggers**: `lesson.completed`, `assessment.passed`, `project.approved`, and `student.inactive`.

---

## ADR-005: Multi-Provider LLM Factory with Deterministic Pedagogical Fallback
- **Status**: Accepted
- **Decision**: Route AI chat, code reviews, curriculum drafting, and mock interview evaluations through `AIProviderFactory` supporting OpenAI, Google Gemini, and Anthropic Claude via environment variables with seamless fallback to `DemoAIProvider`.
- **Rationale**: Guarantees 100% functional demo, testing, and evaluation workflows without mandatory external API keys while unlocking production LLM inference instantaneously.

---

## ADR-006: Pluggable Commercial Billing (Stripe + Demo Checkout)
- **Status**: Accepted
- **Decision**: Implement normalized plan, subscription, invoice, and webhook deduplication tables (`subscriptionPlans`, `userSubscriptions`, `billingInvoices`, `billingEvents`) managed by `src/server/billing/index.ts`.
- **Modes**: Executes live Stripe Checkout / Portal REST sessions and HMAC-SHA256 webhook signature verification (`Stripe-Signature`) when `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are configured; falls back cleanly to deterministic PostgreSQL demo checkout and downloadable invoice receipts when keys are absent.

---

## ADR-007: Server-Sent Events (SSE) Real-Time Transport with DB Change Polling
- **Status**: Accepted
- **Decision**: Expose an authenticated `text/event-stream` endpoint (`/api/realtime/stream`) wired to an in-memory pub/sub broker (`src/server/realtime/broker.ts`) plus short-interval PostgreSQL watermark checks and exponential-backoff `EventSource` client hooks (`src/hooks/useRealtimeEvents.ts`).
- **Rationale**: Delivers live notifications, mentor-student direct messages, cohort announcements, and office-hour Q&A updates reliably across both single-node and stateless serverless runtimes without external WebSocket broker requirements.

---

## ADR-008: Pluggable Storage Provider & Sliding-Window Distributed Rate Limiting
- **Status**: Accepted
- **Decision**: Abstract file persistence behind `StorageProvider` (`src/server/storage/index.ts`) supporting AWS S3 / Cloudflare R2 / MinIO via SigV4 REST signing (`STORAGE_S3_*`) alongside Turbopack-safe local/serverless `/tmp` storage. Pair route protection with sliding-window rate limiting (`src/server/http/rate-limit.ts`) supporting optional Upstash Redis REST pipelines alongside bounded in-memory buckets.
