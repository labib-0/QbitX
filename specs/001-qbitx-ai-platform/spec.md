# Feature Specification: QbitX Modular AI & Hybrid Orchestration Architecture (`001-qbitx-ai-platform`)

## 1. Overview
Upgrade **QbitX** from a single-factory LLM wrapper into a modular, observable, hybrid-capable AI engineering education platform running cleanly on **Vercel Serverless** and **Docker/Local stacks**.

**Explicit Non-Goals:**
- No custom LoRA / QLoRA fine-tuning pipelines or training infrastructure in this milestone (pretrained cloud APIs + local Ollama weights only).
- No removal or regression of existing Better-Auth authentication, student/mentor/admin portals, Stripe billing, SSE real-time streams, or `/docs` showcase controls.

---

## 2. Functional Requirements

### FR-1: Multi-LLM Router, Local Ollama Support & Fallback (Phase 1.1)
- **FR-1.1:** Support real official SDK adapters for **Gemini** (`@google/genai`: `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-pro`), **Claude** (`@anthropic-ai/sdk`), **ChatGPT** (`openai`), **DeepSeek** (OpenAI-compatible client), **Kimi / Moonshot** (OpenAI-compatible client), and **Local Ollama** (`OLLAMA_BASE_URL` for `qwen3.5:4b`, `deepseek-r1`, `deepseek-coder`, `llama3.2`).
- **FR-1.2:** Implement health-aware automatic fallback routing so unavailable secondary cloud keys or offline local Ollama instances route deterministically to configured primary providers (Gemini -> secondary configured cloud -> deterministic pedagogical fallback) while recording the routing reason.

### FR-2: Six-Mechanism Token Optimization & Telemetry (Phase 1.2–1.3)
- **FR-2.1 (Cheap-Model Routing):** Classify request complexity (`simple` vs. `complex`) and select economical/local models vs. flagship reasoning models automatically.
- **FR-2.2 (Gemini Context Caching):** Manage explicit Gemini cached context entries (`cachedContents`) for large curriculum/system prompts above minimum token thresholds, with key/TTL tracking and transparent bypass below threshold.
- **FR-2.3 (Structured JSON Outputs):** Enforce Zod schemas via native JSON/structured output modes across providers.
- **FR-2.4 (Sliding-Window Context Trimming):** Trim conversation history within an explicit token budget while preserving system directives and latest `N` turns.
- **FR-2.5 (Rolling Summary Memory):** Persist condensed summaries of evicted conversation turns in PostgreSQL (`ai_session_memories`).
- **FR-2.6 (Semantic Chunk Deduplication):** Filter retrieved chunks with cosine similarity `> 0.92` prior to prompt assembly.
- **FR-2.7 (Telemetry):** Persist every inference call into `ai_usage_logs` (`provider`, `model`, `routing_reason`, `input_tokens`, `output_tokens`, `cached_tokens`, `deduped_chunks_count`, `latency_ms`, `estimated_cost_usd`).

### FR-3: Hybrid Retrieval & RAG Engine (Phase 2)
- **FR-3.1:** Persist indexed course/programming content in `rag_documents` and `rag_chunks` with PostgreSQL `tsvector` + GIN index and `pgvector` HNSW index (with automatic runtime fallback on embedded engines lacking `pgvector`).
- **FR-3.2:** Provide two chunkers: fixed-size overlapping chunking (`naive`) and structure + embedding-similarity-drop variable chunking (`semantic`).
- **FR-3.3:** Provide two retrieval modes (`naive` top-k vector search vs. `hybrid` combining `pgvector` cosine distance + PostgreSQL `ts_rank_cd` via Reciprocal Rank Fusion), passed through semantic deduplication with clickable citations.
- **FR-3.4:** Expose authenticated `POST /api/rag/ingest` (plus `GET /api/rag/ingest` status) and `scripts/seed-rag.ts`.

### FR-4: LangGraph.js Multi-Agent Supervisor (Phase 3)
- **FR-4.1:** Build a typed `@langchain/langgraph` `StateGraph` supervisor classifying intent into structured JSON and routing across **Tutor Agent** (Hybrid RAG), **Code Debugger Agent** (bug diagnostics + structured hints), and **Project & Career Coach Agent** (milestones & readiness).
- **FR-4.2:** Route every agent LLM turn through Phase 1's Multi-LLM Router, Rolling Summary Memory, and telemetry logger.
- **FR-4.3:** Expose authenticated `POST /api/ai/agent` (JSON + SSE streaming option) and connect it into the Student Workspace AI experience while preserving existing `/api/ai/chat` compatibility.

### FR-5: Dual-Transport MCP Server & Client (Phase 4)
- **FR-5.1:** Implement `@modelcontextprotocol/sdk` server exposing tools (`search_curriculum_rag`, `get_lesson_context`, `list_workflow_events`, `get_eval_summary`) and resources (`qbitx://architecture/status`, `qbitx://curriculum/index`).
- **FR-5.2:** Mount Streamable HTTP transport at `/api/mcp` and provide local `stdio` entry point at `scripts/mcp-stdio-server.ts`.
- **FR-5.3:** Implement MCP Client supporting internal server calls + external `MCP_SERVERS_JSON` discovery for LangGraph agents.

### FR-6: Native Workflow Engine & External Orchestrators (Phase 5)
- **FR-6.1:** Implement typed Pub/Sub `EventBus`, Trigger-Condition-Action `WorkflowEngine`, and Drizzle persistence table `workflow_audit_logs` supporting `lesson.completed`, `course.completed`, and `rag.document_updated`.
- **FR-6.2:** Integrate **n8n** (HMAC-signed outbound webhook dispatcher when `N8N_WEBHOOK_URL` is configured + inbound `/api/webhooks/n8n` + importable workflow JSONs in `infra/n8n/workflows/`).
- **FR-6.3:** Integrate **Temporal** (`@temporalio/client` dispatch bridge with clean native `WorkflowEngine` fallback when `TEMPORAL_ADDRESS` is unset + isolated worker project in `infra/temporal/`).
- **FR-6.4:** Integrate **Dagster** (real Python software-defined asset pipeline in `infra/dagster/` + GraphQL bridge via `DAGSTER_GRAPHQL_URL`).
- **FR-6.5:** Extend `docker-compose.yml` to run `pgvector/pgvector:pg16`, Next.js app, plus local optional profiles for Ollama (`qwen3.5:4b`, `llama3.2`, `deepseek-r1`), n8n, Temporal, and Dagster.

### FR-7: Automated Evals & Live `/docs` System Dashboard (Phases 6–7)
- **FR-7.1:** Create `evals/datasets/qbitx-golden.json`, Retrieval evaluators (`Recall@K`, `MRR` comparing Naive vs. Hybrid+Semantic), and Zod LLM-as-a-Judge evaluators (`faithfulness`, `technical_correctness`, `pedagogical_clarity`), runnable via `npm run eval` and stored in `ai_eval_runs`.
- **FR-7.2:** Implement `GET /api/system/status` reporting live un-faked status (`active` / `fallback` / `unconfigured`), live `ai_usage_logs` aggregates, and latest `ai_eval_runs` metrics, rendered inside `/docs` (`src/app/docs/page.tsx`) alongside existing `/docs` tabs and access controls.

---

## 3. Non-Functional Requirements
- **NFR-1 (Vercel Compatibility):** Zero build or runtime failures when Ollama, n8n, Temporal, Dagster, or secondary API keys are absent.
- **NFR-2 (Security & RBAC):** Maintain Better-Auth session checks, rate limiting, Zod validation, and HMAC webhook verification on all new API routes.
- **NFR-3 (Compatibility):** Existing Vitest integration suites (`20` files) and Playwright desktop/mobile checks must remain passing.
