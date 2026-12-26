# QbitX AI Architecture — Code-Verified Submission Answers

> Every answer below maps directly to implemented modules, Drizzle PostgreSQL schemas, tests, and measured evaluation runs in QbitX (`next@16.2.10`, `drizzle-orm@^0.45.2`, `vitest@^3.0.5`). No simulated benchmarks, custom weights, or speculative claims are included.

---

## 1. Token Optimization Strategy & Pipeline

QbitX implements a composable six-stage token optimization pipeline in `src/lib/ai/optimization/` wired directly into `UnifiedLLMRouter` (`src/lib/ai/router.ts`):

1. **Cheap-Model Complexity Routing (`model-routing.ts`):** `classifyPromptComplexity()` inspects prompt length, code snippet length, error traces, retrieval chunk count, history depth, and structured schema requirements to classify requests as `simple` or `complex`. Simple queries route to lightweight economical models (`gemini-3.5-flash-lite`, `claude-3-5-haiku-latest`, `gpt-4o-mini`, `deepseek-chat`, `moonshot-v1-8k`, or local Ollama `qwen3.5:4b`), while debugging/code-review/structured reasoning escalates to flagship/reasoning models (`gemini-3.5-flash-lite` default — overridable via `GEMINI_COMPLEX_MODEL` with `gemini-3.8-flash` or `gemini-4-hydrogen` on higher-quota tiers — `claude-3-5-sonnet-latest`, `gpt-4o`, `deepseek-reasoner`, `moonshot-v1-32k`, or `deepseek-r1`).
2. **Gemini Implicit & Explicit Context Caching (`gemini-cache.ts`):** `buildOrderedGeminiPrompts()` strictly separates immutable system instructions and curriculum knowledge into a deterministic `staticPrefix` ahead of volatile session state (`dynamicTail`) so Gemini implicit caching matches prefixes reliably. When static prefix estimates exceed `GEMINI_EXPLICIT_CACHE_MIN_TOKENS` (`1024`), `GeminiContextCacheRegistry` creates and caches TTL-managed explicit cached contents via `@google/genai` (`prepareContextCache()`), falling back seamlessly to `implicit_prefix_only` below threshold.
3. **Structured JSON Outputs (`structured-output.ts`):** Converts Zod schemas via `zodToJsonSchema()` into native JSON Schema constraints (`responseMimeType: "application/json"` + `responseJsonSchema` on Gemini, `response_format` on OpenAI/compatible providers) and validates responses with `parseStructuredOutput()` (used for supervisor intent routing, code debugger diagnoses, and LLM-as-a-Judge grading).
4. **Sliding-Window Context Trimming (`sliding-window.ts` + `token-estimator.ts`):** `trimConversationWindow()` bounds multi-turn chat history to a configurable token budget (`maxHistoryTokens = 2400`) while guaranteeing retention of at least the most recent `minRecentTurns = 4` non-system turns and separating evicted turns for condensation.
5. **Rolling Summary Memory (`rolling-memory.ts`):** When evicted conversation turns overflow the sliding window, `condenseAndPersistMemory()` summarizes them (with extractive summary fallback when offline) and persists session memory in PostgreSQL (`ai_session_memories` table added in migration `0009_ai_router_memory_telemetry.sql`).
6. **Semantic Chunk Deduplication (`chunk-dedup.ts`):** Before prompt assembly or RAG result emission, `deduplicateContextChunks()` drops redundant context chunks exceeding cosine similarity `> 0.92` using stored embeddings or deterministic 64-dim FNV-1a token/bigram projection vectors (`computeTextHashEmbedding`).

**Persisted Telemetry (`ai_usage_logs` + `src/lib/ai/telemetry.ts`):** Every live inference call records `provider`, `model`, `routing_reason`, `complexity`, `input_tokens`, `output_tokens`, `cached_tokens`, `deduped_chunks_count`, `latency_ms`, `estimated_cost_usd`, `fallback_used`, and `cache_hit`. Unconfigured `DemoAIProvider` fallback responses are excluded (`is_demo = false` filter in `getAIUsageSummary()`).

---

## 2. LLMs / Models Used

QbitX uses **strictly pretrained frontier cloud API models and open-weight local Ollama models** orchestrated through `UnifiedLLMRouter` (`src/lib/ai/router.ts`):

- **Google Gemini (`@google/genai` `^2.32.0`, primary provider):** `gemini-3.5-flash-lite` (active default for both simple & complex tiers after Google retired `gemini-2.5-*` for new keys), `gemini-flash-lite-latest` fallback, and env-overridable `gemini-3.8-flash` / `gemini-4-hydrogen` for higher-quota tiers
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

**Observed Live Production Benchmark (`npm run eval` on 15-case golden dataset against Neon `pgvector v0.8.7` — `25` documents, `48` chunks with Gemini `vector(768)` embeddings & `tsvector` GIN FTS; Judge: `gemini-3.5-flash-lite`):**
- **Naive RAG:** `Recall@3 = 0.9667` · `Recall@5 = 0.9667` · `MRR = 0.9556` · `15/15 passed` · `878ms` avg latency · `Faithfulness = 4.97` · `TechCorrect = 5.00` · `Clarity = 5.00`
- **Hybrid RAG (RRF):** `Recall@3 = 0.9333` · `Recall@5 = 0.9667` · `MRR = 0.9500` · `15/15 passed` · `1182ms` avg latency · `Faithfulness = 4.94` · `TechCorrect = 5.00` · `Clarity = 5.00`
- **Offline PGlite baseline (`npm run eval:retrieval`):** Naive `Recall@3 = 0.8333` / `MRR = 0.8389` vs. Hybrid `Recall@3 = 0.9000` / `MRR = 0.8667` (`14/15 passed`) — showing Hybrid FTS adds major lift when dense embeddings fall back offline to `lexical-hash`, whereas live Gemini `vector(768)` embeddings already achieve strong semantic recall on Neon (`15/15 passed`).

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
  - Commands: `npm run eval:retrieval` (`--retrieval-only`) and `npm run eval` (live production Neon run judged by `gemini-3.5-flash-lite`: `Naive 0.9667 / 0.9667 / MRR 0.9556 / 15/15 / 878ms / Faithfulness 4.97 / Tech 5.00 / Clarity 5.00` vs. `Hybrid 0.9333 / 0.9667 / MRR 0.9500 / 15/15 / 1182ms / Faithfulness 4.94 / Tech 5.00 / Clarity 5.00`).
  - Live `ai_usage_logs` non-demo (`is_demo = false`) telemetry & `src/lib/evals/stats.ts` sample: `n = 3` (`cheap = 1`, `flagship = 2`, `local = 0`), `846` input / `374` output tokens, est. cost `$0.000817`, latency `mean = 913.33ms`, `median/p50 = 968ms`, `p95 = 994ms`, `sampleStdDev = 117.92ms`, relative Hybrid vs. Naive lift (`Recall@3: -3.46%`, `Recall@5: 0%`, `MRR: -0.59%`, `latencyDeltaMs: +304ms`).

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

---

## 12. Data Lifecycle & Engineering

QbitX keeps its data lifecycle lightweight and strictly serverless-compatible on `main` (Vercel Hobby) without introducing Kafka, Redis, scrapers, ML frameworks, or Grafana:

1. **Data Sources & Ingestion:** Curriculum documents (`scripts/seed-rag.ts` / `npm run rag:seed`), Mentor/Admin authenticated HTTP ingestion (`POST /api/rag/ingest` with Zod validation and `4.5 MB` Vercel payload guard returning `413`), and structured platform events/telemetry stored via Drizzle ORM across migrations `0000`–`0011`.
2. **Pre-Processing & Chunking:** Two strategies in `src/lib/rag/chunking.ts` — fixed sliding overlap (`chunkFixedSize`) and Markdown structure + similarity-drop splitting (`chunkSemantic`) — paired with cosine deduplication (`> 0.92` in `src/lib/ai/optimization/chunk-dedup.ts`).
3. **Embeddings & Model Serving (Clarified Architecture):** Prompt inference and `vector(768)` embeddings run through Gemini (`@google/genai`), our multi-provider `UnifiedLLMRouter` (`gemini`, `claude`, `openai`, `deepseek`, `kimi`), and local Ollama on `development` (`src/lib/rag/embeddings.ts`, with deterministic `lexical-hash` fallback offline). Outbound transactional email notifications (`Resend` / SMTP in `src/server/email/index.ts`) handle only email delivery and are completely separate from embeddings/model serving.
4. **Storage Targets:** PostgreSQL 16 (`@neondatabase/serverless` HTTP on Vercel, `pg` TCP on Docker, `@electric-sql/pglite` in offline tests) with **`pgvector`** (`vector(768)` HNSW cosine index + universal `jsonb` fallback) and native **`tsvector`** GIN full-text search index (`search_vector`) on `rag_chunks`, alongside `ai_usage_logs`, `ai_session_memories`, `ai_eval_runs`, and `automationLogs`.
5. **Indexing & Hybrid Retrieval:** `retrieveHybrid()` (`src/lib/rag/retriever.ts`) fuses dense `pgvector` cosine rankings with PostgreSQL `ts_rank_cd` GIN FTS rankings via Reciprocal Rank Fusion (`rrfK = 60`), returning deduplicated `[1]`/`[2]` citations to LangGraph specialist agents.
6. **Descriptive Statistical Analysis (Pure SQL/TS, Zero ML Bloat):** `src/lib/evals/stats.ts` computes exact sample size (`n`), mean, median (`p50`), `p95` latency, Bessel-corrected sample standard deviation, and relative percentage lift between Naive RAG and Hybrid RAG over live `ai_usage_logs` and `ai_eval_runs` rows, exposed directly via `/api/system/status`.
7. **Interactive Visualizations (`recharts`):** `src/components/docs/LiveAISystemsView.tsx` renders client-side `recharts` (`^3.11.3`) SVG BarCharts inside `/docs` (`Live AI Systems`) comparing Naive vs. Hybrid RAG (`Recall@3`, `Recall@5`, `MRR`) and live LLM routing split (`cheap` vs. `flagship` vs. `local`) strictly from PostgreSQL telemetry with honest zero-data empty states.
8. **Webhooks & Exports (Clarified Architecture):** Event-driven integrations run through HMAC-SHA256 signed n8n webhooks (`src/lib/workflows/n8n-client.ts` + `/api/webhooks/n8n` enforcing `crypto.timingSafeEqual` and `401` on invalid/unconfigured secret) and the authenticated non-PII export endpoint (`GET /api/docs/export?format=json|csv` in `src/app/api/docs/export/route.ts` with CSV formula escaping and a `2 MB` size cap) — cleanly distinct from the Gemini inference API.
9. **Observability & Privacy Guardrails:** Telemetry queries exclude `is_demo = true` rows from live LLM metrics (`ai_usage_logs`), `/api/docs/export` exports strictly aggregated/non-PII fields (zero `userId`, email, or raw prompt text), `redactSensitiveText()` strips keys/credentials, and external `/api/system/status` probes enforce `<= 2500ms` caps.
10. **Localhost Tunneling & Codespaces Port Forwarding (`development`-Only):** `package.json` (`"tunnel": "cloudflared tunnel --url http://localhost:3000"`) and `docker-compose.yml` (`tunnel` profile) expose localhost demos safely (`--allowed-mail`, Bearer `/api/mcp`, HMAC `/api/webhooks/n8n`, using JSON mode on `/api/ai/agent` because Cloudflare Quick Tunnels do not support SSE), while `.devcontainer/devcontainer.json` forwards ports `3000`, `5432`, `5678`, and `8233` (excluded from Vercel serverless traces via `next.config.ts`). Production runs directly over Vercel HTTPS on `main`.


---

## 13. v2.0.0 Dual-Interface AI Chatbot, Learner Memory & Minimalistic `/docs`

- **Dual-Interface AI Experience:** Learners access a calm bottom-right **Quick Chat popup** (`QuickChatWidget`, zero-401 public preview, `Standard | Multi-Agent` toggle, 1-click expand) across every route and a full-page 3-pane **`/ai-mentor` workspace** with persistent threads, Markdown/code rendering, Hybrid RAG citation drawers, LangGraph trace pills, persisted thumbs feedback, and a live **Learner Memory Inspector** backed by `ai_session_memories` (migration `0012`, 74 tables / 13 migrations `0000`–`0012`).
- **Minimalistic `/docs` Console:** Redesigned in a monochrome-first Stripe/Linear/Vercel aesthetic with keyboard-navigable Pitch Deck (live DB counts), sticky-ToC Technical Whitepaper, searchable API Reference covering every AI/Memory/RAG/MCP/Workflow/Docs route, and hairline Recharts observability powered strictly by `/api/system/status` and `/api/docs/stats` with zero hardcoded fallback telemetry.

## 14. v2.1.0 Bring Your Own API Key (BYOK) in AI Mode

- **Default vs. Optional Override:** Every authenticated learner uses QbitX's built-in **Platform Gemini (`gemini-3.5-flash-lite`)** by default with zero setup. Learners can optionally add, test, activate, pause (switch back to Platform Gemini), or permanently delete their own key for **Gemini, OpenAI, Claude, DeepSeek, or Kimi** inside Quick Chat or `/ai-mentor`.
- **Security Architecture:** Keys are encrypted at rest in `user_ai_keys` (migration `0013`, 75 tables / 14 migrations `0000`–`0013`) using Node `crypto` AES-256-GCM (random 12-byte IV + 16-byte auth tag) with HKDF-SHA256 key derivation. `GET /api/ai/byok` returns only masked `••••last4` hints, upstream errors scrub raw keys, `process.env` is never mutated, and LangGraph passes overrides strictly via request-scoped closures (never in graph state or SSE traces).
- **RAG Embedding Integrity:** Hybrid RAG `vector(768)` embeddings stay strictly on QbitX's Platform Gemini embedding pipeline regardless of which BYOK chat provider is active.
