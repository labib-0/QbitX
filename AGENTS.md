<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# QbitX AI-DLC Engineering Rules (`AGENTS.md`)

QbitX is an AI-native Software Engineering Academy built with **Next.js 16.2.10 (App Router, Turbopack)**, **React 19**, **TypeScript 5 (strict)**, **Drizzle ORM (`0.45.2`)**, **PostgreSQL**, **Better-Auth (`1.7.25`)**, and **Tailwind CSS v4**, deployed to **Vercel Serverless** and self-hosted Docker/VPS environments.

---

## 1. Repository & Folder Conventions

- `src/app/` — App Router pages, layouts, and API Route Handlers (`src/app/api/**`). Always inspect `node_modules/next/dist/docs/01-app/` before changing Next.js 16 APIs (async `params`/`searchParams`, `src/proxy.ts`, route config exports like `dynamic`, `maxDuration`).
- `src/server/` — Server-only infrastructure modules:
  - `src/server/db/` — Triple-driver PostgreSQL client (`@neondatabase/serverless` HTTP for Neon, `pg` TCP for Postgres 16/Docker, `@electric-sql/pglite` for offline test/local dev), Drizzle `schema.ts`, and sequential migrations under `src/server/db/migrations/` (`0000`+).
  - `src/server/auth/`, `src/server/billing/`, `src/server/storage/`, `src/server/career/`, `src/server/http/`, `src/server/observability/`.
- `src/lib/` — Core shared libraries and the QbitX modular AI stack:
  - `src/lib/ai/` — Unified Multi-LLM Router (`gemini`, `claude`, `openai`, `deepseek`, `kimi`, local `ollama`), Token Optimization Pipeline, and cost/latency telemetry logger.
  - `src/lib/rag/` — Native TypeScript + PostgreSQL (`pgvector` HNSW + `tsvector` GIN FTS + RRF) Hybrid Retrieval & Chunking engine.
  - `src/lib/agents/` — **LangGraph.js** stateful multi-agent supervisor orchestration (`Supervisor` -> `Tutor`, `CodeDebugger`, `CareerCoach`).
  - `src/lib/mcp/` — Official `@modelcontextprotocol/sdk` Server (Streamable HTTP `/api/mcp` + stdio CLI) and Client.
  - `src/lib/workflows/` — Typed Pub/Sub `EventBus`, `WorkflowEngine`, and adapters for `n8n`, `Temporal`, and `Dagster`.
  - `src/lib/evals/` — Retrieval (`Recall@K`, `MRR`) and Zod LLM-as-a-Judge evaluation runners.
- `src/services/` — Existing business/portal adapters (`AIProviderFactory`, `DemoAIProvider`, `AutomationPersistence`, docs settings). Preserve existing behavior and upgrade callers cleanly rather than breaking endpoints.
- `infra/` — Optional external orchestrator definitions (`infra/n8n/`, `infra/temporal/`, `infra/dagster/`). Keep heavy Temporal worker packages inside `infra/temporal/package.json` so Vercel serverless bundles remain minimal.
- `evals/` — Golden datasets (`evals/datasets/qbitx-golden.json`) and evaluation artifacts.
- `specs/` — GitHub Spec-Kit specifications (`specs/001-qbitx-ai-platform/{spec.md,plan.md,tasks.md}`).
- `docs/` — **Strictly flat Markdown documentation** (`0` subdirectories allowed inside `docs/`).

---

## 2. Database, Drizzle & `pgvector` Rules

1. Declare all tables in `src/server/db/schema.ts` and generate SQL migrations via `npx drizzle-kit generate` (updating `src/server/db/migrations/meta/_journal.json`). Never delete historical migrations.
2. Every migration SQL file MUST execute idempotently across **Neon PostgreSQL**, **`pgvector/pgvector:pg16`**, and embedded **`PGlite`** (which lacks compiled `vector.wasm` in `0.5.16`).
   - Guard optional `pgvector` DDL cleanly with `DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS vector; EXCEPTION WHEN OTHERS THEN NULL; END $$;` and store universal `jsonb` embeddings alongside optional `vector(768)` + HNSW index so `pgvector` executes natively when installed while PGlite tests continue passing cleanly.
   - Use PostgreSQL `tsvector` + GIN indexes for native Full-Text Search (`ts_rank_cd`).
3. CLI and integration tests using `pg` / `PGlite` must call `await closeDb()` in `finally` / `afterAll` hooks.

---

## 3. AI Architecture Boundaries

- **Native TypeScript + Drizzle First:** Data queries, `pgvector` + FTS hybrid search, Reciprocal Rank Fusion (RRF), semantic deduplication, Gemini explicit context caching, conversation sliding-window trimming, rolling memory persistence (`ai_session_memories`), usage logging (`ai_usage_logs`), and workflow event persistence (`workflow_audit_logs`) MUST stay in native TypeScript + Drizzle ORM.
- **Scoped `LangGraph.js`:** Use `@langchain/langgraph` and `@langchain/core` strictly for multi-agent supervisor state-graph routing and specialist execution inside `src/lib/agents/`.
- **Zero Fake Telemetry:** Every latency (`latencyMs`), token count, cache hit, deduped chunk count, cost estimate, health badge, and evaluation score MUST reflect real SDK/database runtime measurements. Never hardcode fake `"connected"` statuses, benchmark numbers, or simulated metrics.
- **Vercel Serverless Hybrid Safety:** When optional self-hosted services (`OLLAMA_BASE_URL`, `N8N_WEBHOOK_URL`, `TEMPORAL_ADDRESS`, `DAGSTER_GRAPHQL_URL`) are unset or unreachable, subsystems must degrade gracefully to live primary cloud APIs or native TS fallback execution and report `fallback` / `unconfigured` honestly in `/api/system/status`.
- **Pretrained Models Only:** No LoRA/QLoRA fine-tuning is used; inference relies on cloud APIs + local Ollama pretrained weights.

---

## 4. Two-Branch Git & Vercel Hobby Deployment Workflow

- **`main` (Vercel Hobby Auto-Deploy Branch):**
  - Strictly production-ready and auto-deployed by Vercel (`vercel.json` sets `git.deploymentEnabled.main = true`, `development = false`).
  - Only features verified to stay safely within **Vercel Hobby** limits may land on `main`: `outputFileTracingExcludes` in `next.config.ts` keeping API functions under 250 MB, `maxDuration = 60` on streaming/AI routes (within Hobby Fluid Compute 300s cap), 1 daily cron (`0 6 * * *`), 4.5 MB request-body guard on ingestion endpoints (`src/lib/config/runtime-profile.ts`), and zero heavy Temporal/Dagster worker dependencies in root `package.json`.
  - `.github/workflows/ci.yml` triggers only on `main` pushes/PRs to avoid burning CI minutes on intermediate `development` commits.
- **`development` (Full Localhost + Docker Showcase Branch):**
  - Branched from `main`. **All active full-stack AI implementation (Phases 2–8) happens on `development`.**
  - Supports the full local stack (`localhost` + `docker-compose.yml`): local Ollama (`qwen3.5:4b`, `llama3.2`, `deepseek-r1`), n8n, Temporal server + `infra/temporal/` worker, Dagster (`infra/dagster/`), local `pgvector`, `stdio` MCP CLI, bulk RAG seeders, and `npm run eval`.
  - Promotion to `main` happens selectively via PR / cherry-pick / gated merges after verifying Vercel Hobby compliance.

---

## 5. Mandatory Verification Gates (Before Any Merge)

Every phase change must pass all applicable checks before proceeding:
1. `npm run typecheck` (`npx tsc --noEmit`) — **0 errors**
2. `npm run lint` — **0 errors**
3. `npm test` (`npx vitest run`) — **100% passing** (including `migrations.test.ts` and AI/RAG/MCP/workflow tests)
4. `npm run eval` (once Phase 6 is live) — RAG & generation eval suite execution without regression
5. `npm run build` (and `node scripts/vercel-build.js` compatibility) — **0 build errors**
