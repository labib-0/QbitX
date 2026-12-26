# QbitX AI Architecture — Verification & Audit Report

This report documents the end-to-end implementation and verification across **Phases 0–8** on the `development` branch (`main` holds Phase 0 + Phase 1 + Vercel Hobby guardrails until promoted).

> **Inference Policy:** QbitX performs strictly **pretrained frontier cloud API** inference (Gemini, Claude, ChatGPT, DeepSeek, Kimi) and **local Ollama open weights** (`qwen3.5:4b`, `llama3.2`, `deepseek-r1`) paired with PostgreSQL Hybrid RAG. No LoRA, QLoRA, full fine-tuning, or distillation is used.

---

## 1. Phase-by-Phase Implementation & Verification Matrix

| Phase | Capability | Key File Paths | Verification Tests & Commands |
| :--- | :--- | :--- | :--- |
| **Phase 0** | AI-DLC Constitution, Spec-Kit & Branch Guardrails | `AGENTS.md`, `specs/001-qbitx-ai-platform/{spec,plan,tasks}.md`, `vercel.json`, `next.config.ts`, `src/lib/config/runtime-profile.ts` | `src/tests/unit/runtime-profile.test.ts` (3 tests) · `find docs -mindepth 1 -type d` (`0` subdirs) |
| **Phase 1** | Multi-LLM Router, 6-Stage Token Optimization & Telemetry (`0009`) | `src/lib/ai/{router,types,prompts,telemetry,index}.ts`, `src/lib/ai/optimization/*`, `src/server/ai/index.ts`, `src/services/ai/{AIProviderFactory,FutureLLMProviders}.ts`, `src/server/db/migrations/0009_ai_router_memory_telemetry.sql` | `src/tests/unit/phase1-ai-router-optimization.test.ts` (7 tests), `src/tests/integration/ai-service.test.ts`, `src/tests/unit/ai.test.ts` |
| **Phase 2** | Hybrid RAG Engine (`pgvector` Guard + `tsvector` GIN + RRF, `0010`) | `src/lib/rag/{types,embeddings,chunking,ingest,retriever,index}.ts`, `src/app/api/rag/ingest/route.ts`, `scripts/seed-rag.ts`, `src/server/db/migrations/0010_rag_hybrid_pgvector.sql` | `src/tests/integration/phase2-rag-hybrid.test.ts` (6 tests) · CLI: `npm run rag:seed` |
| **Phase 3** | LangGraph.js Multi-Agent Supervisor (`Supervisor -> Tutor / Debugger / Coach`) | `src/lib/agents/{state,supervisor,client,index}.ts`, `src/lib/agents/tools/search-curriculum.ts`, `src/lib/agents/nodes/{tutor,debugger,career-coach}.ts`, `src/server/ai/conversation.ts`, `src/app/api/ai/agent/route.ts`, `src/components/workspace/AIWorkspaceAssistant.tsx`, `src/components/student-dashboard/AIAssistantWidget.tsx` | `src/tests/unit/phase3-langgraph-agents.test.ts` (6 tests) · `POST /api/ai/agent` (JSON & SSE) |
| **Phase 4** | MCP Server & Client (Streamable HTTP + `stdio` CLI) | `src/lib/mcp/{tools,resources,server,client,index}.ts`, `src/app/api/mcp/route.ts`, `scripts/mcp-stdio-server.ts`, `docs/mcp-setup.md` | `src/tests/integration/phase4-mcp.test.ts` (5 tests) · CLI: `npm run mcp:stdio` |
| **Phase 5** | Unified EventBus WorkflowEngine + n8n, Temporal & Dagster Bridges + Profiled Docker | `src/types/automation.ts`, `src/services/automation/{EventBus,AutomationPersistence}.ts`, `src/lib/workflows/{engine,n8n-client,temporal-client,dagster-client,index}.ts`, `src/app/api/webhooks/n8n/route.ts`, `infra/{n8n,temporal,dagster}/`, `docker-compose.yml` | `src/tests/unit/phase5-workflows.test.ts` (4 tests) · `infra/temporal` `tsc --noEmit` · Python `py_compile` |
| **Phase 6** | Golden Dataset, Naive vs. Hybrid `Recall@K`/`MRR`, Zod LLM Judge (`0011`) | `evals/datasets/qbitx-golden.json`, `src/lib/evals/{types,retrieval-metrics,llm-judge,runner,index}.ts`, `scripts/run-evals.ts`, `src/server/db/migrations/0011_ai_eval_runs.sql` | `src/tests/unit/phase6-evals.test.ts` (4 tests) · CLI: `npm run eval:retrieval` / `npm run eval` |
| **Phase 7** | Live `/api/system/status` Probes & `/docs` Live AI Systems Dashboard | `src/app/api/system/status/route.ts`, `src/components/docs/{LiveAISystemsView,TechnicalDocsView}.tsx`, `src/app/docs/page.tsx`, `src/lib/docsData.ts` | `src/tests/integration/phase7-system-status.test.ts` (3 tests) · `src/tests/integration/migrations.test.ts` (6 tests across `0000`–`0011`) |

---

## 2. Dependency Isolation Audit (`package.json` vs. `infra/`)

- **Root `package.json` (`main` & Vercel Serverless runtime):**
  - `@google/genai` (`^2.32.0`), `@anthropic-ai/sdk` (`^1.25.0`), `openai` (`^6.49.0`)
  - `@langchain/langgraph` (`^1.8.2`), `@langchain/core` (`^1.5.7`)
  - `@modelcontextprotocol/sdk` (`^1.32.3`)
  - **Zero** `@temporalio/*` worker binaries or Python Dagster dependencies installed in root `package.json`.
- **Isolated External Workers:**
  - `infra/temporal/package.json` owns `@temporalio/{activity,client,worker,workflow}`, `express`, and worker tooling (~308 MB directory, explicitly excluded from `/api/**` tracing).
  - `infra/dagster/pyproject.toml` owns Python `dagster`, `dagster-webserver`, `dagster-graphql`, `httpx`, and `psycopg`.
- **Vercel Hobby Tracing Guardrails (`next.config.ts`):**
  - `serverExternalPackages`: `["@electric-sql/pglite", "pg"]`
  - `outputFileTracingExcludes["/*"]`: excludes `./infra/**`, `./evals/**`, `./scripts/**`, `./specs/**`, `./docker-compose.yml`, `./node_modules/@electric-sql/pglite/**`, `./node_modules/@electric-sql/pglite-pgvector/**`, `./.next/node_modules/@electric-sql/**`, `**/@electric-sql/pglite*`, and `**/@electric-sql/pglite*/**` (`0` leaks across all 101 `/api/**` `.nft.json` manifests).
  - Total `.next/server`: `122 MB`; `.next/server/app/api`: `4.1 MB` (well below Vercel Hobby's 250 MB uncompressed serverless bundle cap).

---

## 3. Live CLI & HTTP Verification Commands

```bash
# 1. Static Typecheck, ESLint & Full Vitest Suite (30 files, 202 tests)
npm run typecheck
npm run lint
npm test

# 2. Hybrid RAG Index & Live Evaluation (Production Neon pgvector v0.8.7: 25 docs, 48 chunks, Gemini vector(768))
npm run rag:seed
npm run eval
# Measured live Neon + Gemini (gemini-3.5-flash-lite Judge) benchmark across 15 golden cases:
# Naive:  Recall@3 = 0.9667 | Recall@5 = 0.9667 | MRR = 0.9556 | 15/15 passed | 878ms avg  | Faithfulness 4.97 | Tech 5.00 | Clarity 5.00
# Hybrid: Recall@3 = 0.9333 | Recall@5 = 0.9667 | MRR = 0.9500 | 15/15 passed | 1182ms avg | Faithfulness 4.94 | Tech 5.00 | Clarity 5.00
# Live non-demo ai_usage_logs stats (n=3): mean=913.33ms | p50=968ms | p95=994ms | sampleStdDev=117.92ms | cheap=1, flagship=2, local=0
# Offline PGlite (--retrieval-only) baseline: Naive R@3=0.8333 MRR=0.8389 vs Hybrid R@3=0.9000 MRR=0.8667 (14/15 passed)

# 3. Vercel Production Compatibility Build & Flat Docs Gate
node scripts/vercel-build.js
find docs -mindepth 1 -type d   # Expected: 0 subdirectories

# 4. Live System Status Endpoint (while app running on :3000)
curl -s http://localhost:3000/api/system/status | jq '.runtimeProfile, .subsystems'

# 5. Authenticated MCP Streamable HTTP Check
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Authorization: Bearer $MCP_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```


---

## v2.0.0 Addendum: Dual-Interface AI Chatbot, Learner Memory & Minimalistic `/docs` Redesign

- **Additive Migration `0012`:** `src/server/db/migrations/0012_dual_ai_chat_metadata.sql` (idempotent `ADD COLUMN IF NOT EXISTS` for `ai_conversations.mode`, `ai_conversations.context_title`, and `ai_messages.metadata`, bringing the schema to **74 tables / 13 migrations `0000`–`0012`**).
- **Dual-Interface AI Chat & Learner Memory:**
  - Global Quick Chat popup (`src/components/ai-chat/QuickChatWidget.tsx`, mounted in `src/app/layout.tsx`) with zero-401 public preview, calm non-bouncing launcher, `Escape` dismissal, and 1-click expand to `/ai-mentor`.
  - Full-page 3-pane workspace (`src/app/ai-mentor/page.tsx` + `src/components/ai-chat/AIMentorWorkspace.tsx`, redirect at `/student/ai-mentor`) with grouped persistent threads, `Standard | Multi-Agent` modes, RAG citations, LangGraph trace pills, and live **Learner Memory Inspector** (`DELETE /api/ai/memory`).
  - APIs: `/api/ai/threads`, `/api/ai/threads/[id]`, `/api/ai/memory`, `/api/ai/feedback`, plus upgraded `/api/ai/chat` and `/api/ai/agent` (zero `db.transaction()` calls).
- **Minimalistic `/docs` Redesign (`Stripe / Linear / Vercel` Aesthetic):**
  - `src/app/docs/page.tsx` + `src/components/docs/{PitchDeckView,TechnicalDocsView,ApiDirectoryView,LiveAISystemsView,DocsAccessRestrictedView,AdminDocsControlBar}.tsx`.
  - Live `/api/docs/stats` returns real PostgreSQL counts with zero hardcoded fallbacks; `/api/system/status` surfaces `dual-ai-chat` and `aiConversationsCount`.
  - Zero `gemini-2.5` references across active `/docs` UI/data (`gemini-3.5-flash-lite` primary default).
  - Tests: `src/tests/integration/phase11-dual-ai-chat.test.ts` and `src/tests/unit/docs-sync.test.ts`.

## v2.1.0 Addendum: Bring Your Own API Key (BYOK) in AI Mode

- **Additive Migration `0013`:** `src/server/db/migrations/0013_user_ai_byok_keys.sql` (idempotent `CREATE TABLE IF NOT EXISTS "user_ai_keys"` + unique index on `(user_id, provider)`, bringing the schema to **75 tables / 14 migrations `0000`–`0013`**).
- **Zero-Plaintext Encryption (`src/server/ai/byok.ts`):** AES-256-GCM with random 12-byte IV, 16-byte GCM auth tag, HKDF-SHA256 derived key (`BYOK_ENCRYPTION_KEY || BETTER_AUTH_SECRET`), masked last-4 hints (`••••xxxx`), and sanitized error scrubbing.
- **Endpoints & Concurrency Safety:** `/api/ai/byok` (`GET`/`POST`/`DELETE`), `/api/ai/byok/test` (`POST`, 10s timeout), and per-request `byokOverride` across `UnifiedLLMRouter`, `AIProviderFactory`, and LangGraph multi-agent wrappers (never mutating `process.env`, zero `db.transaction()`, zero raw keys in state/trace/logs, consistent Platform Gemini `vector(768)` RAG embeddings).
- **UI & Verification:** `BYOKSettingsModal.tsx` synced across `QuickChatWidget.tsx` and `AIMentorWorkspace.tsx` via `QuickChatContext.tsx` (zero unauthenticated `/api/ai/byok` fetches on public routes). Covered by `src/tests/integration/phase12-byok-ai-keys.test.ts`.
