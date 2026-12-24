# QbitX Full Localhost Showcase Runbook

Follow this runbook to boot and demonstrate the complete QbitX AI engineering stack on macOS (`localhost` + Docker Compose).

---

## 1. Switch to the `development` Showcase Branch

```bash
git fetch origin
git checkout development
git pull origin development
npm install
```

Copy `.env.example` to `.env` (optional: add cloud keys such as `GEMINI_API_KEY` or `ANTHROPIC_API_KEY`; without external keys, deterministic fallbacks remain 100% functional):

```bash
cp .env.example .env
```

---

## 2. Boot Docker Compose Profiles (`core`, `ai-local`, `orchestration`)

### A. Core PostgreSQL (`pgvector/pgvector:pg16`) + Next.js Stack
```bash
docker compose up -d postgres
```

### B. Local Ollama Open Weights (`ai-local` profile)
Boots Ollama and automatically pulls `qwen3.5:4b`, `llama3.2`, and `deepseek-r1`:

```bash
docker compose --profile ai-local up -d
```

Verify local models once `ollama-init` completes:

```bash
docker exec -it qbitx-ollama ollama list
```

### C. External Orchestrators (`orchestration` profile: n8n + Temporal + Dagster)
```bash
docker compose --profile orchestration up -d
```

- **n8n UI:** `http://localhost:5678` (import `infra/n8n/workflows/course-completion-notify.json` & `weekly-learning-digest.json`)
- **Temporal Web UI:** `http://localhost:8233` (HTTP bridge listening on `http://localhost:4100`)
- **Dagster UI & GraphQL:** `http://localhost:3001` (`/graphql`)

Set local showcase endpoints in `.env`:
```env
DATABASE_URL="postgresql://qbitx:qbitx_secret_change_me@localhost:5432/qbitx"
DATABASE_URL_UNPOOLED="postgresql://qbitx:qbitx_secret_change_me@localhost:5432/qbitx"
OLLAMA_BASE_URL="http://localhost:11434"
N8N_WEBHOOK_URL="http://localhost:5678/webhook/qbitx-course-complete"
N8N_WEBHOOK_SECRET="local-dev-n8n-secret"
TEMPORAL_BRIDGE_URL="http://localhost:4100"
DAGSTER_GRAPHQL_URL="http://localhost:3001/graphql"
MCP_API_KEY="local-dev-mcp-secret"
```

---

## 3. Apply Drizzle Migrations (`0000`–`0011`), Seed Demo Data & Index Hybrid RAG

```bash
npx drizzle-kit migrate
npx tsx scripts/bootstrap-demo.ts
npm run rag:seed
```

---

## 4. Run Automated AI Evaluations (`npm run eval`)

Populate real Naive RAG vs. Hybrid RAG (`pgvector` HNSW + `tsvector` GIN + RRF) and LLM-as-a-Judge scores in PostgreSQL (`ai_eval_runs`):

```bash
# Retrieval benchmark only (zero cloud cost, works offline):
npm run eval:retrieval

# Full benchmark including Zod LLM-as-a-Judge (requires GEMINI_API_KEY/OPENAI_API_KEY/ANTHROPIC_API_KEY or Ollama):
npm run eval
```

---

## 5. Start Next.js Dev Server & Verify All Live Flows

```bash
npm run dev
```

### A. Live `/docs` AI Systems Dashboard
Open `http://localhost:3000/docs` and select **Live AI Systems** to inspect:
- Live Subsystem Verification Matrix (`active` / `fallback` / `local-only` / `unconfigured`)
- Token Optimization telemetry (`ai_usage_logs`, Gemini caching, dedup savings)
- Naive vs. Hybrid RAG benchmark table (`ai_eval_runs`)
- Interactive LangGraph, MCP, EventBus & AI-DLC explorer

Direct API probe:
```bash
curl -s http://localhost:3000/api/system/status | jq '.runtimeProfile, .evaluations.comparison'
```

### B. LangGraph Multi-Agent Supervisor (`/api/ai/agent`)
Sign in at `http://localhost:3000/login` (use Demo Student) and either toggle **Multi-Agent Mode -> LangGraph ON** inside the Student Workspace / AI Mentor widget, or call with your session cookie:

```bash
curl -N -X POST http://localhost:3000/api/ai/agent \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -H "Cookie: better-auth.session_token=<YOUR_SESSION_COOKIE>" \
  -d '{"prompt":"Why does binary search use low + (high - low) / 2?","stream":true}'
```

### C. Model Context Protocol (`stdio` CLI + Streamable HTTP `/api/mcp`)
Test Streamable HTTP endpoint:
```bash
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Authorization: Bearer local-dev-mcp-secret" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Run local `stdio` MCP server for Claude Desktop / Cursor / Antigravity IDE (see `docs/mcp-setup.md`):
```bash
npm run mcp:stdio
```

### D. Trigger Workflow Webhook (`/api/webhooks/n8n`)
```bash
TS=$(date +%s)
BODY='{"eventType":"eval.completed","actorId":"system","targetId":"local-smoke","data":{"hybridRecallAtK":0.9}}'
SIG=$(node -e "const c=require('node:crypto'); console.log(c.createHmac('sha256','local-dev-n8n-secret').update(process.argv[1]+'.'+process.argv[2]).digest('hex'))" "$TS" "$BODY")
curl -s -X POST http://localhost:3000/api/webhooks/n8n \
  -H "Content-Type: application/json" \
  -H "x-qbitx-timestamp: $TS" \
  -H "x-qbitx-signature: sha256=$SIG" \
  -d "$BODY"
```

---

## 6. Expose Localhost Safely (Cloudflare Quick Tunnel & GitHub Codespaces)

> Strictly for localhost `development` demos; production on `main` serves directly over Vercel HTTPS.

### A. Cloudflare Tunnel (`cloudflared`)
Run against your local `npm run dev` instance (requires `cloudflared` installed locally):
```bash
npm run tunnel
```
Or via the optional Docker Compose `tunnel` profile (targets containerized `http://app:3000`):
```bash
docker compose --profile tunnel up -d
```

**Security & Transport Notes:**
- **SSE Limitation:** Cloudflare Quick Tunnels (`*.trycloudflare.com`) do not support long-lived Server-Sent Events (`text/event-stream`) reliably; pass `"stream": false` (JSON mode) when testing `POST /api/ai/agent` over a Quick Tunnel.
- **Browser Demo Access:** Protect named tunnels or Cloudflare Access policies with `--allowed-mail` (or Cloudflare email OTP) before sharing externally.
- **Endpoint Auth:** `/api/mcp` still strictly enforces a valid `better-auth` session or `Authorization: Bearer <MCP_API_KEY>`, and `/api/webhooks/n8n` enforces timing-safe HMAC-SHA256 verification (`x-qbitx-signature`).

### B. GitHub Codespaces Port Forwarding (`.devcontainer/devcontainer.json`)
When opening the `development` branch inside GitHub Codespaces, `.devcontainer/devcontainer.json` forwards:
- `3000` — **QbitX Next.js App**
- `5432` — **PostgreSQL + pgvector**
- `5678` — **n8n Workflow UI**
- `8233` — **Temporal Web UI**
