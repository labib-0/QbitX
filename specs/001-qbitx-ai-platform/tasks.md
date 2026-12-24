# Ordered Implementation Checklist (`001-qbitx-ai-platform`)

## Phase 0: Codebase Audit & AI-DLC Setup
- [x] Audit repository (`package.json`, `next.config.ts`, `src/server/db/`, `src/server/ai/`, `src/services/ai/`, `src/services/automation/`, `src/app/docs/`)
- [x] Create root `AGENTS.md` preserving Next.js 16 rules and defining AI architecture boundaries & verification gates
- [x] Initialize `specs/001-qbitx-ai-platform/{spec.md,plan.md,tasks.md}`
- [x] Run Phase 0 `npm run typecheck` & `npm run lint`

## Phase 1: Multi-LLM Router, Ollama Support & Token Optimization Pipeline
- [x] Install `@google/genai`, `@anthropic-ai/sdk`, `openai`
- [x] Add `ai_session_memories` and `ai_usage_logs` (along with Phase 2/5/6 AI tables in migration `0009` or per-phase tested migrations)
- [x] Implement `src/lib/ai/router.ts` (`gemini`, `claude`, `openai`, `deepseek`, `kimi`, `ollama` + health-aware fallback)
- [x] Implement `src/lib/ai/optimization/` (cheap-model routing, Gemini explicit context caching, Zod structured outputs, sliding-window trimmer, rolling summary memory, cosine `> 0.92` semantic chunk dedup)
- [x] Wire telemetry logging + unit/integration tests + `npm run typecheck`

## Phase 2: Hybrid Retrieval & RAG Engine
- [x] Enable `pgvector` SQL migration (`0010`), `rag_documents`, `rag_chunks` (`vector(768)` + `tsvector` GIN + HNSW with graceful fallback)
- [x] Implement `src/lib/rag/chunking.ts` (fixed + variable/semantic chunking) and `src/lib/rag/retriever.ts` (Naive RAG vs. Hybrid `ts_rank_cd` + `pgvector` RRF + semantic dedup)
- [x] Implement `POST /api/rag/ingest` & `scripts/seed-rag.ts` + tests + `npm run typecheck`

## Phase 3: LangGraph.js Multi-Agent Supervisor Orchestration
- [x] Install `@langchain/langgraph` & `@langchain/core`
- [x] Build typed `StateGraph` supervisor in `src/lib/agents/supervisor.ts` (Supervisor -> Tutor, Code Debugger, Project & Career Coach)
- [x] Wire Phase 1 router, rolling memory, and telemetry; expose `POST /api/ai/agent` and connect to AI Tutor / Workspace UI + tests

## Phase 4: Model Context Protocol (MCP) Server & Client
- [x] Install `@modelcontextprotocol/sdk`
- [x] Implement `src/lib/mcp/server.ts` (tools + resources) mounted at `/api/mcp` (`StreamableHTTP`) and `scripts/mcp-stdio-server.ts` (`stdio`)
- [x] Implement `src/lib/mcp/client.ts` (internal + `MCP_SERVERS_JSON` external discovery for LangGraph agents) + tests

## Phase 5: Workflow Automation (Native EventBus + n8n + Temporal + Dagster)
- [x] Build `src/lib/workflows/` (`EventBus`, `WorkflowEngine`, `workflow_audit_logs` workflows for `lesson.completed`, `course.completed`, `rag.document_updated`)
- [x] Add `n8n` HMAC webhook dispatcher + `/api/webhooks/n8n` + `infra/n8n/workflows/*.json`
- [x] Add `@temporalio/client`, `src/lib/workflows/temporal-client.ts` (with native fallback), and `infra/temporal/` worker package
- [x] Add `infra/dagster/` Python project + `src/lib/workflows/dagster-client.ts`
- [x] Update `docker-compose.yml` (`pgvector/pgvector:pg16`, Ollama, n8n, Temporal, Dagster) + CI `pgvector` parity + tests

## Phase 6: AI Evaluation & Quality Measurement Framework
- [x] Create `evals/datasets/qbitx-golden.json` & `src/lib/evals/` (`Recall@K`, `MRR`, Zod LLM-as-a-Judge)
- [x] Persist results to `ai_eval_runs` via `npm run eval` (`scripts/run-evals.ts`) + explicitly document no LoRA/QLoRA fine-tuning

## Phase 7: Live `/docs` Technical Whitepaper & System Dashboard
- [x] Create `GET /api/system/status` returning live real DB/provider/orchestrator/usage/eval telemetry
- [x] Integrate live subsystem matrix, token optimization metrics, RAG/Eval benchmark comparisons, and Architecture/MCP explorer into `src/app/docs/page.tsx`

## Phase 8: Final Verification & Audit Report
- [x] Run `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run eval:retrieval`, `npm run build`, and Drizzle migration verification
- [x] Create `docs/VERIFICATION_REPORT.md`, `docs/LOCALHOST_SHOWCASE_RUNBOOK.md` & update `.env.example`
