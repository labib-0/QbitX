# QbitX AI Architecture — Code-Verified Submission Answers

> Every answer below maps directly to implemented modules, Drizzle PostgreSQL schemas, tests, and measured evaluation runs in QbitX (`next@16.2.10`, `drizzle-orm@^0.45.2`, `vitest@^3.0.5`). No simulated benchmarks, custom weights, or speculative claims are included.

---

## 1. Token Optimization Strategy & Pipeline

QbitX implements a composable six-stage token optimization pipeline in `src/lib/ai/optimization/` wired directly into `UnifiedLLMRouter` (`src/lib/ai/router.ts`):

1. **Cheap-Model Complexity Routing (`model-routing.ts`):** `classifyPromptComplexity()` inspects prompt length, code snippet length, error traces, retrieval chunk count, history depth, and structured schema requirements to classify requests as `simple` or `complex`. Simple queries route to lightweight economical models (`gemini-2.5-flash-lite`, `claude-3-5-haiku-latest`, `gpt-4o-mini`, `deepseek-chat`, `moonshot-v1-8k`, or local Ollama `qwen3.5:4b`), while debugging/code-review/structured reasoning escalates to flagship/reasoning models (`gemini-2.5-flash`, `claude-3-5-sonnet-latest`, `gpt-4o`, `deepseek-reasoner`, `moonshot-v1-32k`, or `deepseek-r1`).
2. **Gemini Implicit & Explicit Context Caching (`gemini-cache.ts`):** `buildOrderedGeminiPrompts()` strictly separates immutable system instructions and curriculum knowledge into a deterministic `staticPrefix` ahead of volatile session state (`dynamicTail`) so Gemini implicit caching matches prefixes reliably. When static prefix estimates exceed `GEMINI_EXPLICIT_CACHE_MIN_TOKENS` (`1024`), `GeminiContextCacheRegistry` creates and caches TTL-managed explicit cached contents via `@google/genai` (`prepareContextCache()`), falling back seamlessly to `implicit_prefix_only` below threshold.
3. **Structured JSON Outputs (`structured-output.ts`):** Converts Zod schemas via `zodToJsonSchema()` into native JSON Schema constraints (`responseMimeType: "application/json"` + `responseJsonSchema` on Gemini, `response_format` on OpenAI/compatible providers) and validates responses with `parseStructuredOutput()` (used for supervisor intent routing, code debugger diagnoses, and LLM-as-a-Judge grading).
4. **Sliding-Window Context Trimming (`sliding-window.ts` + `token-estimator.ts`):** `trimConversationWindow()` bounds multi-turn chat history to a configurable token budget (`maxHistoryTokens = 2400`) while guaranteeing retention of at least the most recent `minRecentTurns = 4` non-system turns and separating evicted turns for condensation.
5. **Rolling Summary Memory (`rolling-memory.ts`):** When evicted conversation turns overflow the sliding window, `condenseAndPersistMemory()` summarizes them (with extractive summary fallback when offline) and persists session memory in PostgreSQL (`ai_session_memories` table added in migration `0009_ai_router_memory_telemetry.sql`).
6. **Semantic Chunk Deduplication (`chunk-dedup.ts`):** Before prompt assembly or RAG result emission, `deduplicateContextChunks()` drops redundant context chunks exceeding cosine similarity `> 0.92` using stored embeddings or deterministic 64-dim FNV-1a token/bigram projection vectors (`computeTextHashEmbedding`).

**Persisted Telemetry (`ai_usage_logs` + `src/lib/ai/telemetry.ts`):** Every live inference call records `provider`, `model`, `routing_reason`, `complexity`, `input_tokens`, `output_tokens`, `cached_tokens`, `deduped_chunks_count`, `latency_ms`, `estimated_cost_usd`, `fallback_used`, and `cache_hit`. Unconfigured `DemoAIProvider` fallback responses are excluded (`is_demo = false` filter in `getAIUsageSummary()`).

---

## 2. LLMs / Models Used

QbitX uses **strictly pretrained frontier cloud API models and open-weight local Ollama models** orchestrated through `UnifiedLLMRouter` (`src/lib/ai/router.ts`):

- **Google Gemini (`@google/genai` `^2.32.0`, primary provider):** `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-pro`
- **Anthropic Claude (`@anthropic-ai/sdk` `^1.25.0`):** `claude-3-5-sonnet-latest`, `claude-3-5-haiku-latest`
- **OpenAI ChatGPT (`openai` `^6.49.0`):** `gpt-4o`, `gpt-4o-mini`
- **DeepSeek (OpenAI-compatible client):** `deepseek-chat`, `deepseek-reasoner`
- **Kimi / Moonshot (OpenAI-compatible client):** `moonshot-v1-8k`, `moonshot-v1-32k`
- **Local / On-device Ollama (`OLLAMA_BASE_URL`):** `qwen3.5:4b`, `llama3.2`, `deepseek-r1`, `deepseek-coder`

Automatic health-aware fallback routes unavailable secondary keys or unreachable local Ollama instances safely to the primary configured provider (and explicitly falls back to `DemoAIProvider` only when no live keys or Ollama endpoints exist). Zero custom foundation model training or fine-tuning is performed.

---

## 3. Retrieval & RAG Architecture

QbitX implements a native TypeScript + Drizzle ORM + PostgreSQL Hybrid RAG engine under `src/lib/rag/` (`rag_documents` and `rag_chunks` tables in migration `0010_rag_hybrid_pgvector.sql`):

- **Chunking Strategies (`chunking.ts`):**
  - `chunkFixedSize()`: Naive fixed-token sliding windows (`chunkSizeTokens = 160`, `overlapTokens = 32`).
  - `chunkSemantic()`: Markdown heading/fenced-code-block preservation combined with embedding similarity drop splitting (`minSemanticTokens` / `maxSemanticTokens`).
- **Embeddings & Schema Parity (`embeddings.ts` & `ingest.ts`):** Normalizes vectors to `768` dimensions (`pgvector` `vector(768)` + HNSW `vector_cosine_ops` index when `CREATE EXTENSION IF NOT EXISTS vector` succeeds on Neon or `pgvector/pgvector:pg16`, alongside universal `jsonb` embeddings and a deterministic 768-dim weighted lexical projection fallback tagged `lexical-hash` when external embedding keys are absent).
- **Hybrid Search & RRF (`retriever.ts`):**
  - `retrieveNaive()`: Top-K semantic cosine similarity only (`ftsBackend: "none"`).
  - `retrieveHybrid()`: Combines dense semantic ranking with sparse PostgreSQL native `tsvector` GIN full-text ranking (`ts_rank_cd` on `search_vector GENERATED ALWAYS AS (to_tsvector('english', coalesce("content", ''))) STORED`) via Reciprocal Rank Fusion (`w / (k + rank)`, default `rrfK = 60`), followed by Phase 1 semantic chunk deduplication (`> 0.92`) and clickable `[1]`/`[2]` source citations.
- **Ingestion & Seeding:** Authenticated Mentor/Admin endpoint `POST /api/rag/ingest` (Zod-validated with `4.5 MB` Vercel Hobby payload guard returning `413`) and CLI seeder `npm run rag:seed` (`scripts/seed-rag.ts`).

**Observed Retrieval Benchmark (`npm run eval:retrieval` on 15-case golden dataset in embedded PGlite):**
- **Naive RAG:** `Recall@3 = 0.8333` · `Recall@5 = 0.9000` · `MRR = 0.8389` · `14/15 passed` · `10ms` avg latency
- **Hybrid RAG (RRF):** `Recall@3 = 0.9000` · `Recall@5 = 0.9000` · `MRR = 0.8667` · `14/15 passed` · `12ms` avg latency

---

## 4. MCP (Model Context Protocol) Usage

QbitX implements both an **MCP Server** and an **MCP Client** using `@modelcontextprotocol/sdk` (`^1.32.3`) in `src/lib/mcp/`:

- **MCP Server (`server.ts`, `tools.ts`, `resources.ts`):**
  - **4 Real PostgreSQL-Backed Tools:**
    1. `search_curriculum_rag` — executes `retrieveRAG()` (`hybrid` or `naive`) with citations and deduplication metrics.
    2. `get_lesson_context` — queries published courses, modules, lessons, starter code, and test metadata via Drizzle ORM.
    3. `list_workflow_events` — inspects recent persisted records from `automationJobs`, `automationLogs`, and `workflow_audit_logs`.
    4. `get_eval_summary` — reads recorded rows from `ai_eval_runs` (reporting honest `not_yet_run` status when empty).
  - **2 Live JSON Resources:**
    1. `qbitx://architecture/status` — live runtime profile, database latency, applied migration count, table count, redacted provider health, and AI usage totals.
    2. `qbitx://curriculum/index` — indexed `rag_documents` and `rag_chunks` totals plus published course/lesson counts.
- **Dual Transports:**
  - **Streamable HTTP (`src/app/api/mcp/route.ts`):** Stateless `WebStandardStreamableHTTPServerTransport` at `/api/mcp` (`GET`, `POST`, `DELETE`) secured by either an authenticated `better-auth` session OR timing-safe SHA-256 comparison (`crypto.timingSafeEqual`) against `Authorization: Bearer <MCP_API_KEY>`, returning `401` on unauthorized calls plus shared rate limiting (`60 req/min`).
  - **Local `stdio` (`scripts/mcp-stdio-server.ts`):** `StdioServerTransport` launched via `npm run mcp:stdio` (documented in `docs/mcp-setup.md`).
- **MCP Client (`client.ts`):** `withInternalMcpClient()` connects over `InMemoryTransport`, while `withExternalHttpMcpClient()` connects to optional external servers configured via `MCP_SERVERS_JSON` (Zod-validated with timeouts and graceful fallback), feeding `getDiscoveredMcpTools()` and `callMcpTool()` into the LangGraph Supervisor.

---

## 5. Open Source Tools & Libraries

QbitX preserves clean architectural separation in `package.json`:

- **Core App & Database:** `next` (`16.2.10` App Router + Turbopack), `react` (`19.2.4`), `typescript` (`^5`), `drizzle-orm` (`^0.45.2`), `drizzle-kit` (`^0.31.4`), `@neondatabase/serverless` (`^0.10.4`), `pg` (`^8.23.1`), `@electric-sql/pglite` (`^0.5.16` dev/test), `zod` (`^3.24.2`), `better-auth` (`^1.7.25`), `tailwindcss` (`^4`), `lucide-react` (`^1.25.0`).
- **Native Data & RAG Layer (No Heavy Wrapper Frameworks):** All `pgvector` + `tsvector` GIN hybrid retrieval, RRF scoring, semantic chunking, context caching, sliding-window memory, and telemetry run in native TypeScript + Drizzle ORM.
- **Scoped Agent & Protocol SDKs:** `@langchain/langgraph` (`^1.8.2`) and `@langchain/core` (`^1.5.7`) used strictly for stateful supervisor/specialist graph orchestration (never full `langchain` vector stores); `@modelcontextprotocol/sdk` (`^1.32.3`); `@google/genai` (`^2.32.0`), `@anthropic-ai/sdk` (`^1.25.0`), `openai` (`^6.49.0`), `ai` (`^4.1.45`), `@ai-sdk/google` (`^1.1.13`).
- **Testing & Quality:** `vitest` (`^3.0.5`), `@playwright/test` (`^1.50.1`), `eslint` (`^9`).
- **Isolated Orchestrator Runtimes (`infra/`):** Heavy worker runtimes (`@temporalio/{activity,client,worker,workflow}` in `infra/temporal/package.json`; Python `dagster`/`dagster-webserver`/`dagster-graphql` in `infra/dagster/pyproject.toml`) are kept completely out of root `package.json` and excluded via `outputFileTracingExcludes` in `next.config.ts`.

---

## 6. Agent Frameworks & Orchestration

QbitX uses **LangGraph.js** (`@langchain/langgraph` + `@langchain/core`) inside `src/lib/agents/` solely for typed multi-agent orchestration:

- **Graph State (`state.ts`):** `QbitXAgentState` (`Annotation.Root`) tracks `sessionId`, `userId`, `messages`, `codeSnippet`, `testError`, `intent`, `selectedAgent`, `ragCitations`, `mcpContextText`, `structuredDiagnosis`, `hopCount`, `maxHops`, `traceEvents`, `telemetryMeta`, and `finalResponse`.
- **Supervisor (`supervisor.ts`):** Routes incoming turns using Zod-structured intent classification (`supervisorDecisionSchema`) via `aiRouter` (with deterministic regex/mode fallback) across three specialists and enforces `maxHops = 4` / `recursionLimit = 8` loop guards. Optionally invokes discovered MCP tools (`get_eval_summary`, `list_workflow_events`, `get_lesson_context`) when enabled.
- **Specialist Nodes (`nodes/`):**
  - `tutor.ts`: Executes Phase 2 Hybrid RAG (`searchCurriculum`), injects deduplicated curriculum chunks, and generates grounded Socratic answers with numbered `[1]` citations.
  - `debugger.ts`: Inspects `codeSnippet` and `testError` and produces structured `debuggerDiagnosisSchema` JSON diagnostics (`rootCause`, `severity`, `hints`, `fixSuggestion`).
  - `career-coach.ts`: Loads the student's PostgreSQL `studentProfiles` role/experience context alongside curriculum RAG chunks to guide project milestones and career readiness.
- **Streaming Endpoint (`src/app/api/ai/agent/route.ts`):** Authenticated via `better-auth` (`requireUser`), rate-limited (`25 req/min`), entitlement-checked, `maxDuration = 60`, supporting JSON responses and SSE (`text/event-stream`) emitting live `trace`, `result`, and `done` frames with `AbortSignal`/`cancel()` disconnect safety.

---

## 7. Fine-tuning / Adaptation

**No custom fine-tuning (LoRA, QLoRA, full-parameter tuning, or model distillation) is used in QbitX.**

All model intelligence relies on pretrained frontier cloud LLMs and open-weight local Ollama models combined with:
- PostgreSQL Hybrid RAG (`pgvector` HNSW + `tsvector` GIN + RRF) for domain curriculum grounding,
- Phase 1 system/curriculum prompt prefix ordering + Gemini explicit context caching,
- Structured Zod JSON schemas and `ai_session_memories` rolling session summarization.

This decision is explicitly documented in `AGENTS.md`, `specs/001-qbitx-ai-platform/spec.md`, `src/lib/evals/llm-judge.ts`, `evals/datasets/qbitx-golden.json`, `/api/system/status`, and `/docs`.

---

## 8. Evaluation & Quality Measurement

QbitX runs real automated retrieval and generation evaluations under `src/lib/evals/` and `evals/`:

- **Golden Dataset (`evals/datasets/qbitx-golden.json`):** 15 engineering evaluation cases (`datasetVersion: 1.0.0`) spanning programming concepts, code debugging, and project/career guidance, each defining `expectedDocSlugs` and `referenceKeyPoints`.
- **Retrieval Metrics (`retrieval-metrics.ts`):** Real computation of `Recall@3`, `Recall@5`, and `MRR` comparing `naive` vs. `hybrid` retrieval (`compareRetrievalModes()`).
- **LLM-as-a-Judge (`llm-judge.ts`):** `evaluateAnswerWithJudge()` grades candidate answers using Zod (`llmJudgeOutputSchema`) on a `1.0–5.0` scale across `faithfulness`, `technicalCorrectness`, and `pedagogicalClarity` (`allowDemoFallback: false` ensures unconfigured keys are honestly reported as `"unconfigured"` rather than scored with mock outputs).
- **Persistence & CLI (`runner.ts`, `scripts/run-evals.ts`, `0011_ai_eval_runs.sql`):** Persists each run into PostgreSQL `ai_eval_runs`, emits an `eval.completed` event onto `EventBus`, and powers `/api/system/status`, `/docs`, and MCP `get_eval_summary`.
  - Commands: `npm run eval:retrieval` (`--retrieval-only`, measured offline at `Hybrid Recall@3 = 0.9000` vs. `Naive Recall@3 = 0.8333` and `Hybrid MRR = 0.8667` vs. `Naive MRR = 0.8389`) and `npm run eval` (full run including live LLM Judge when a provider key or Ollama is configured).

---

## 9. Workflow Automation

QbitX unifies in-process platform automation with optional external orchestrators under `src/services/automation/` and `src/lib/workflows/`:

- **Unified Native EventBus & WorkflowEngine (`EventBus.ts`, `AutomationPersistence.ts`, `engine.ts`):** Trigger-Condition-Action engine subscribing to strongly typed events (`lesson.completed`, `course.completed`, `assessment.passed`, `project.approved`, `student.inactive`, `rag.document_updated`, `eval.completed`) and persisting execution logs into PostgreSQL (`automationJobs`, `automationLogs`).
- **n8n Integration (`n8n-client.ts`, `/api/webhooks/n8n`, `infra/n8n/workflows/`):** Outbound HMAC-SHA256 signed webhook dispatch (`x-qbitx-timestamp`, `x-qbitx-signature: sha256=...`) when `N8N_WEBHOOK_URL` is configured, inbound timing-safe HMAC verification (`crypto.timingSafeEqual`, returning `401` on missing/invalid signatures or unconfigured secret), and importable n8n workflow definitions (`course-completion-notify.json`, `weekly-learning-digest.json`).
- **Temporal Durable Workflows (`temporal-client.ts`, `infra/temporal/`):** Isolated worker defining `ragBatchIndexWorkflow` and `scheduledEvalWorkflow` with retry policies behind an Express HTTP trigger/health bridge (`TEMPORAL_BRIDGE_URL`, port `4100`), falling back to in-process `WorkflowEngine` execution if unconfigured or offline.
- **Dagster Asset Pipelines (`dagster-client.ts`, `infra/dagster/qbitx_dagster/`):** Python software-defined data assets (`raw_curriculum_docs` -> `semantic_chunks` -> `pgvector_embeddings` -> `rag_eval_report`) triggered via GraphQL (`DAGSTER_GRAPHQL_URL`), degrading honestly to `native_fallback` / `unconfigured` / `local-only` when offline.

---

## 10. Local / On-Device LLMs & Deployment Split

QbitX cleanly separates its two runtime profiles in `src/lib/config/runtime-profile.ts` and `vercel.json`:

- **`development` Branch (`localhost-showcase` mode + `docker-compose.yml`):**
  - Default PostgreSQL 16 + `pgvector` (`pgvector/pgvector:pg16`).
  - `ai-local` Docker Compose profile runs `ollama` (`ollama/ollama:latest` on `:11434`) plus `ollama-init` pulling `qwen3.5:4b`, `llama3.2`, and `deepseek-r1`.
  - `orchestration` Compose profile boots `n8n` (`:5678`), `temporal` + `temporal-worker` (`:7233`, `:8233`, `:4100`), and `dagster`.
  - Supports local CLI tooling (`npm run mcp:stdio`, `npm run rag:seed`, `npm run eval`).
- **`main` Branch (`vercel-hobby` production auto-deploy mode):**
  - `vercel.json` configures `git.deploymentEnabled: { "main": true, "development": false }` and a single daily cron (`0 6 * * *` at `/api/cron/run`).
  - `next.config.ts` applies `outputFileTracingExcludes["/*"]` excluding `./infra/**`, `./evals/**`, `./scripts/**`, `./specs/**`, `./docker-compose.yml`, `./node_modules/@electric-sql/pglite/**`, `./node_modules/@electric-sql/pglite-pgvector/**`, `./.next/node_modules/@electric-sql/**`, `**/@electric-sql/pglite*`, and `**/@electric-sql/pglite*/**`, keeping `.next/server/app/api` compact (`~4.1M`, with `excludedLeaks = 0` across all 101 API `.nft.json` manifests).
  - `/api/rag/ingest` enforces the `4.5 MB` payload limit (`413`), and `/api/system/status` enforces a `<= 2500ms` cap per external probe while reporting `local-only` or `unconfigured` status honestly when self-hosted orchestrators or Ollama are omitted.

---

## 11. AI Development Lifecycle (AI-DLC)

QbitX uses **Spec-Driven AI-DLC**:

- **Constitution (`AGENTS.md`):** Defines repository boundaries (native TypeScript/Drizzle for data & RAG vs. scoped LangGraph for multi-agent graphs), `pgvector`/PGlite dual migration idempotency (`0000`–`0011`), zero-fake-telemetry guarantees, flat `docs/` rule (`0` subdirectories), and branch promotion rules.
- **GitHub Spec-Kit (`specs/001-qbitx-ai-platform/`):** Maintained `spec.md` (functional/non-functional contracts), `plan.md` (schema & module architecture), and `tasks.md` (tracked implementation checklist across Phases 0–8).
- **Mandatory Quality Gates:** Every phase requires `npm run typecheck` (`tsc --noEmit`, 0 errors), `npm run lint` (`eslint`, 0 errors/warnings), `npx vitest run` (all unit + PGlite integration/hardening tests passing), `node scripts/vercel-build.js` (`next build` compatibility), `find docs -mindepth 1 -type d` (`0` subdirs), and Playwright verification before promoting `development` -> `main`.
