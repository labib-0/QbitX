# Technical Implementation Plan (`001-qbitx-ai-platform`)

## 1. Baseline Codebase Audit Summary (Phase 0)

| Layer | Audited Current State |
| :--- | :--- |
| **Framework** | `next@16.2.10` (App Router + Turbopack + `src/proxy.ts`), `react@19.2.4`, `typescript@^5` (strict) |
| **Database & ORM** | `drizzle-orm@^0.45.2`, `drizzle-kit@^0.31.4`; triple driver in `src/server/db/index.ts` (`@neondatabase/serverless` HTTP, `pg` TCP, `@electric-sql/pglite@0.5.16` local/test); **69 tables** across migrations `0000`–`0008` |
| **`pgvector` Status** | `drizzle-orm/pg-core` exports `vector`, whereas `@electric-sql/pglite@0.5.16` only ships `plpgsql` (`@electric-sql/pglite-pgvector@0.2.0` requires `@electric-sql/pglite@0.6.4` peerDep). In Phase 2 we will evaluate upgrading `@electric-sql/pglite` + `@electric-sql/pglite-pgvector` (`new PGlite({ extensions: { vector } })`) for true `pgvector` parity in tests, while keeping conditional `vector` SQL guards so Neon, `pgvector/pgvector:pg16`, and un-extended Postgres all execute cleanly |
| **Auth & Security** | `better-auth@1.7.25` via `src/server/auth/`, `src/server/http/rate-limit.ts`, `src/server/billing/`, CSP headers in `next.config.ts` |
| **Existing AI Layer** | `ai@^4.1.45` + `@ai-sdk/google@^1.1.13`; `src/server/ai/index.ts` (Gemini REST/SDK + model discovery), `src/services/ai/` (`AIProviderFactory`, `FutureLLMProviders`, `DemoAIProvider`), routes `src/app/api/ai/chat/route.ts` and `src/app/api/ai/code-review/route.ts` |
| **Existing Automation** | `src/services/automation/EventBus.ts`, `AutomationPersistence.ts`, `JobScheduler.ts`, `/api/automation/{events,jobs,rules}`, `/api/cron/run` |
| **Existing `/docs` Portal** | `src/app/docs/page.tsx` renders Pitch Deck, Technical Whitepaper, API Reference, admin scheduling banner (`DocsSettingsService`), PDF/Markdown exports, and `/api/docs/{status,stats}` |

---

## 2. Database Schema & Migration `0009_ai_rag_agents_workflows.sql`

Add 6 tables cleanly to `src/server/db/schema.ts` and generate migration `0009`:
1. `ai_session_memories`: `id`, `conversation_id`, `user_id`, `summary_text`, `condensed_turns_count`, `token_estimate`, `updated_at`, `created_at`.
2. `ai_usage_logs`: `id`, `user_id`, `conversation_id`, `provider`, `model`, `routing_reason`, `complexity`, `input_tokens`, `output_tokens`, `cached_tokens`, `deduped_chunks_count`, `latency_ms`, `estimated_cost_usd`, `fallback_used`, `created_at`.
3. `rag_documents`: `id`, `source_type`, `source_id`, `course_id`, `lesson_id`, `title`, `content_hash`, `metadata`, `created_at`, `updated_at`.
4. `rag_chunks`: `id`, `document_id` (FK cascade), `chunk_index`, `content`, `chunk_strategy` (`fixed` | `semantic`), `token_count`, `embedding_json` (`jsonb` `number[]`), `embedding_dim`, `metadata`, `created_at` — plus SQL migration additions:
   - `search_vector tsvector` generated/indexed (`GIN`) for real PostgreSQL `ts_rank_cd`.
   - Conditional `pgvector` block: `CREATE EXTENSION IF NOT EXISTS vector;` -> adds `"embedding" vector(768)` + `HNSW (embedding vector_cosine_ops)` when `vector` extension exists, skipped cleanly in PGlite unit environments.
5. `workflow_audit_logs`: `id`, `event_id`, `event_type`, `rule_name`, `status`, `payload`, `result`, `external_targets` (`jsonb` `{ n8n, temporal, dagster }`), `duration_ms`, `created_at`.
6. `ai_eval_runs`: `id`, `dataset_name`, `mode`, `provider`, `model`, `cases_count`, `naive_recall_at_k`, `hybrid_recall_at_k`, `naive_mrr`, `hybrid_mrr`, `faithfulness_score`, `technical_correctness_score`, `pedagogical_clarity_score`, `report_json`, `created_at`.

Update CI (`postgres-parity` in `.github/workflows/ci.yml`) from `postgres:16-alpine` to `pgvector/pgvector:pg16` so real `pgvector` HNSW SQL paths execute in CI.

---

## 3. Target Module & API Architecture

```text
Next.js App Router (Vercel Serverless / Node)
├── /api/ai/agent (POST) ──> LangGraph.js Supervisor (src/lib/agents/supervisor.ts)
│                              ├── Tutor Node ──> Hybrid RAG (src/lib/rag/retriever.ts)
│                              ├── Debugger Node ──> Code analysis + structured hints
│                              └── Coach Node ──> Career & milestone readiness
│                                     │
│                                     ▼
│                            Multi-LLM Router (src/lib/ai/router.ts)
│                              ├── Optimizers: Cheap Router, Gemini Context Cache,
│                              │   Zod JSON Mode, Sliding Window, Rolling Memory, Chunk Dedup
│                              ├── Adapters: Gemini (@google/genai), Claude, OpenAI,
│                              │   DeepSeek, Kimi, Ollama (OLLAMA_BASE_URL)
│                              └── Telemetry: ai_usage_logs
├── /api/rag/ingest (GET/POST) + scripts/seed-rag.ts
├── /api/mcp (POST/GET/DELETE, Streamable HTTP) + scripts/mcp-stdio-server.ts
├── /api/webhooks/n8n (POST) + Native EventBus & WorkflowEngine (src/lib/workflows/)
│      └── Optional Bridges: n8n HMAC Webhook | Temporal Client | Dagster GraphQL
├── /api/system/status (GET) ──> Live subsystem probes, ai_usage_logs, ai_eval_runs
└── /docs (src/app/docs/page.tsx) ──> Preserves Pitch Deck + embeds AI System Dashboard
```

---

## 4. Compatibility & Safety Strategy
- Existing `src/services/ai/AIProviderFactory.ts` and `/api/ai/{chat,code-review}` delegate cleanly through `src/lib/ai/router.ts` and `ai_usage_logs` while keeping DemoAI deterministic offline fallback working identically for existing Playwright/Vitest tests.
- Existing `src/app/docs/page.tsx` preserves its tabs (`YC Pitch Deck`, `Technical Whitepaper`, `API Reference`) and access window controls while adding interactive **AI Systems & Benchmarks** / **Architecture & MCP** views backed by `/api/system/status`.
- All new external orchestrator clients use short `AbortSignal.timeout` guards and structured probe responses (`active` | `fallback` | `unconfigured`).

---

## 5. Branch Promotion & Vercel Hobby Constraints (`main` vs. `development`)
- **Migration Sequence Update:** Phase 1 shipped `0009_ai_router_memory_telemetry.sql` (`ai_session_memories`, `ai_usage_logs`). Phase 2 adds `0010` (`rag_documents`, `rag_chunks`, conditional `pgvector` + `tsvector` GIN), followed by `0011`+ cleanly per phase as needed.
- **`development` Branch (Full Localhost Showcase):** Hosts Phases 2–8 end-to-end with Docker Compose support (`Ollama`, `n8n`, `Temporal`, `Dagster`, `pgvector/pgvector:pg16`), `stdio` MCP server, CLI `npm run eval`, and bulk RAG seeders. Vercel preview auto-deploys are disabled on `development` via `vercel.json` (`git.deploymentEnabled.development = false`).
- **`main` Branch (Vercel Hobby Auto-Deploy):** Only Hobby-safe features are promoted selectively from `development` via PR/cherry-pick:
  - `next.config.ts` excludes `./infra/**`, `./evals/**`, `./scripts/**`, `./specs/**`, `./docker-compose.yml`, and PGlite packages from `/api/**` serverless traces (`< 250 MB` limit).
  - `src/lib/config/runtime-profile.ts` detects `VERCEL === "1"` vs. localhost mode, enforces the 4.5 MB RAG ingestion request payload cap, and reports honest `unconfigured` / `local-only` status for local-only services on Vercel.
  - Temporal worker dependencies live exclusively in `infra/temporal/package.json`, and Dagster Python dependencies live in `infra/dagster/pyproject.toml`.
