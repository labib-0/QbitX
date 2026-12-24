# QbitX Model Context Protocol (MCP) Setup

QbitX exposes an official `@modelcontextprotocol/sdk` server (`qbitx-mcp-server`) over both:
- **Streamable HTTP (`/api/mcp`)** for Vercel serverless & remote IDE clients
- **Standard I/O (`stdio` via `npm run mcp:stdio`)** for local IDE & desktop assistants

---

## Exposed Tools & Resources

### Tools
| Tool Name | Input Schema | Purpose |
| :--- | :--- | :--- |
| `search_curriculum_rag` | `{ query, mode?: "hybrid" \| "naive", topK?: number, courseId?: string }` | Queries Phase 2 PostgreSQL Hybrid RAG (`pgvector` + `tsvector` GIN + RRF) with citations |
| `get_lesson_context` | `{ lessonId?, courseId?, limit? }` | Retrieves live course, module, lesson markdown, starter code, and test counts |
| `list_workflow_events` | `{ limit?, eventType?, status? }` | Queries persisted workflow jobs, logs, and audit trails in PostgreSQL |
| `get_eval_summary` | `{ limit? }` | Queries `ai_eval_runs` metrics (returns honest `not_yet_run` status prior to Phase 6) |

### Resources
| URI | MIME Type | Purpose |
| :--- | :--- | :--- |
| `qbitx://architecture/status` | `application/json` | Live runtime profile, PostgreSQL latency/vector backend, provider health, and usage stats |
| `qbitx://curriculum/index` | `application/json` | Live indexed RAG documents, chunk totals, and published courses/lessons count |

---

## 1. Local `stdio` Client Configuration (Claude Desktop / Cursor / Antigravity)

For **Claude Desktop** (`~/Library/Application Support/Claude/claude_desktop_config.json`), **Cursor** (`.cursor/mcp.json`), or **Antigravity MCP settings**:

```json
{
  "mcpServers": {
    "qbitx-local": {
      "command": "npm",
      "args": ["run", "--silent", "mcp:stdio"],
      "cwd": "/absolute/path/to/QbitX",
      "env": {
        "DATABASE_URL": "postgresql://postgres:postgres@localhost:5432/qbitx"
      }
    }
  }
}
```

> Using `--silent` keeps npm banner output off `stdout` so only valid JSON-RPC MCP frames pass over `stdio`.

---

## 2. Remote Streamable HTTP Client Configuration (Vercel / Production)

Protect `/api/mcp` by setting `MCP_API_KEY` in `.env` (or Vercel Environment Variables), then connect any Streamable HTTP MCP client:

```json
{
  "mcpServers": {
    "qbitx-remote": {
      "type": "http",
      "url": "https://qbitx.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_MCP_API_KEY"
      }
    }
  }
}
```

---

## 3. Consuming External MCP Servers Inside QbitX Agents

To let the QbitX LangGraph Supervisor discover and invoke external MCP servers, configure `MCP_SERVERS_JSON`:

```bash
MCP_SERVERS_JSON='[{"name":"context7","url":"https://mcp.example.com/mcp","headers":{"Authorization":"Bearer ..."},"timeoutMs":5000}]'
```
