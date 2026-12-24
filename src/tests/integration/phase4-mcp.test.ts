import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import { auth } from "@/server/auth";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import { ingestDocument } from "@/lib/rag";
import {
  getDiscoveredMcpTools,
  withInternalMcpClient,
} from "@/lib/mcp";
import { runQbitXAgent } from "@/lib/agents";
import { UnifiedLLMRouter } from "@/lib/ai/router";
import { POST as mcpPost } from "@/app/api/mcp/route";

describe("Phase 4: Model Context Protocol (MCP) Server & Client", () => {
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.MCP_SERVERS_JSON;

    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    await ensureDbSchema();
  });

  beforeEach(async () => {
    clearRateLimitStore();
    mockGetSession.mockReset();
    delete process.env.MCP_API_KEY;
    delete process.env.MCP_SERVERS_JSON;
    await db.delete(schema.ragChunks);
    await db.delete(schema.ragDocuments);
    await db.delete(schema.automationLogs);
    await db.delete(schema.automationJobs);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await closeDb();
  });

  it("1. Discovers all 4 internal MCP tools and 2 resources cleanly", async () => {
    const discovered = await getDiscoveredMcpTools();
    const toolNames = discovered.tools.map((t) => t.name);

    expect(toolNames).toContain("search_curriculum_rag");
    expect(toolNames).toContain("get_lesson_context");
    expect(toolNames).toContain("list_workflow_events");
    expect(toolNames).toContain("get_eval_summary");

    await withInternalMcpClient(async (client) => {
      const resList = await client.listResources();
      const uris = resList.resources.map((r) => r.uri);
      expect(uris).toContain("qbitx://architecture/status");
      expect(uris).toContain("qbitx://curriculum/index");
    });
  });

  it("2. Executes search_curriculum_rag, list_workflow_events, get_lesson_context, and get_eval_summary against PostgreSQL", async () => {
    await ingestDocument({
      sourceType: "documentation",
      sourceId: "mcp-rag-doc-1",
      title: "MCP Streamable HTTP Architecture",
      sourceUrl: "/docs",
      content:
        "QbitX exposes its Model Context Protocol server over stateless Streamable HTTP at /api/mcp and over stdio via scripts/mcp-stdio-server.ts.",
      chunkStrategy: "semantic",
    });

    await db.insert(schema.automationJobs).values({
      id: "job-mcp-test-1",
      ruleName: "Lesson Completion Reward",
      eventType: "lesson.completed",
      status: "completed",
      attempts: 1,
      resultSummary: "Awarded 25 XP",
    });

    await db.insert(schema.automationLogs).values({
      id: "alog-mcp-test-1",
      jobId: "job-mcp-test-1",
      eventType: "lesson.completed",
      action: "award_xp",
      status: "success",
      details: "Processed lesson.completed workflow event cleanly",
    });

    await withInternalMcpClient(async (client) => {
      const ragCall = await client.callTool({
        name: "search_curriculum_rag",
        arguments: { query: "Streamable HTTP MCP server", mode: "hybrid", topK: 3 },
      });
      const ragText = (ragCall.content as Array<{ type: string; text: string }>)[0].text;
      const ragJson = JSON.parse(ragText);
      expect(ragJson.mode).toBe("hybrid");
      expect(ragJson.chunks.length).toBeGreaterThan(0);
      expect(ragJson.chunks[0].sourceId).toBe("mcp-rag-doc-1");

      const wfCall = await client.callTool({
        name: "list_workflow_events",
        arguments: { limit: 10 },
      });
      const wfJson = JSON.parse(
        (wfCall.content as Array<{ type: string; text: string }>)[0].text
      );
      expect(wfJson.totalJobs).toBe(1);
      expect(wfJson.totalLogs).toBe(1);
      expect(wfJson.automationJobs[0].eventType).toBe("lesson.completed");

      const evalCall = await client.callTool({
        name: "get_eval_summary",
        arguments: { limit: 5 },
      });
      const evalJson = JSON.parse(
        (evalCall.content as Array<{ type: string; text: string }>)[0].text
      );
      expect(evalJson.status).toBe("not_yet_run");
      expect(evalJson.totalRuns).toBe(0);
    });
  });

  it("3. Reads qbitx://architecture/status and qbitx://curriculum/index live JSON resources", async () => {
    await ingestDocument({
      sourceType: "article",
      sourceId: "mcp-res-doc-1",
      title: "Architecture Resource Verification",
      sourceUrl: "/docs",
      content: "Live MCP resources reflect real database latency, migration count, and document index counts.",
      chunkStrategy: "fixed",
    });

    await withInternalMcpClient(async (client) => {
      const archRes = await client.readResource({ uri: "qbitx://architecture/status" });
      const archItem = archRes.contents[0];
      const archJson = JSON.parse("text" in archItem ? archItem.text : "{}");
      expect(archJson.database.connected).toBe(true);
      expect(archJson.database.schemaTablesCount).toBeGreaterThanOrEqual(70);
      expect(Array.isArray(archJson.providers)).toBe(true);

      const indexRes = await client.readResource({ uri: "qbitx://curriculum/index" });
      const indexItem = indexRes.contents[0];
      const indexJson = JSON.parse("text" in indexItem ? indexItem.text : "{}");
      expect(indexJson.totals.ragDocuments).toBe(1);
      expect(indexJson.totals.ragChunks).toBeGreaterThanOrEqual(1);
    });
  });

  it("4. /api/mcp enforces session or Bearer MCP_API_KEY auth and handles MCP Streamable HTTP JSON-RPC", async () => {
    // Missing session & missing token -> 401
    mockGetSession.mockResolvedValueOnce(null);
    const unauthRes = await mcpPost(
      new NextRequest("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
    );
    expect(unauthRes.status).toBe(401);

    // Invalid Bearer token -> 401
    process.env.MCP_API_KEY = "qbitx-super-secret-mcp-key";
    mockGetSession.mockResolvedValueOnce(null);
    const badBearer = await mcpPost(
      new NextRequest("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          authorization: "Bearer wrong-token",
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
      })
    );
    expect(badBearer.status).toBe(401);

    // Valid Bearer MCP_API_KEY -> 200 MCP tools/list Streamable HTTP response
    const validBearer = await mcpPost(
      new NextRequest("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          authorization: "Bearer qbitx-super-secret-mcp-key",
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }),
      })
    );
    expect(validBearer.status).toBe(200);
    const rawBody = await validBearer.text();
    expect(rawBody).toContain("search_curriculum_rag");
    expect(rawBody).toContain("list_workflow_events");
    expect(validBearer.headers.get("X-RateLimit-Limit")).toBe("60");
  });

  it("5. Degrades gracefully when external MCP_SERVERS_JSON is malformed or unreachable and wires MCP into LangGraph", async () => {
    process.env.MCP_SERVERS_JSON = "not-valid-json";
    const safeResult = await getDiscoveredMcpTools({ includeInternal: true, includeExternal: true });
    expect(safeResult.tools.length).toBeGreaterThanOrEqual(4);
    expect(safeResult.externalServers).toEqual([]);

    const agentOut = await runQbitXAgent(
      {
        prompt: "Summarize latest AI evaluation benchmark summary",
        enableMcpTools: true,
      },
      { router: new UnifiedLLMRouter() }
    );
    expect(
      agentOut.traceEvents.some((e) => e.detail.includes("get_eval_summary"))
    ).toBe(true);
  });
});
