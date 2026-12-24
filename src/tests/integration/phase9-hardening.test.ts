import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";

const mockGetSession = vi.fn();
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import { auth } from "@/server/auth";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import { VERCEL_HOBBY_MAX_BODY_BYTES, redactSensitiveText } from "@/lib/config/runtime-profile";
import { withInternalMcpClient } from "@/lib/mcp";
import { signWebhookPayload } from "@/lib/workflows";
import { GET as ragGet, POST as ragPost } from "@/app/api/rag/ingest/route";
import { POST as agentPost } from "@/app/api/ai/agent/route";
import { GET as mcpGet, POST as mcpPost, DELETE as mcpDelete } from "@/app/api/mcp/route";
import { POST as n8nPost } from "@/app/api/webhooks/n8n/route";
import { GET as systemStatusGet } from "@/app/api/system/status/route";

describe("Phase 9: Security, Secret-Leak & Edge-Case Hardening", () => {
  const originalEnv = { ...process.env };
  const studentId = "usr-phase9-hardening-stu";
  const mentorId = "usr-phase9-hardening-men";

  beforeAll(async () => {
    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    await ensureDbSchema();

    for (const u of [
      { id: studentId, name: "Hardening Student", email: "hardening.stu@qbitx.test", role: "student" as const },
      { id: mentorId, name: "Hardening Mentor", email: "hardening.men@qbitx.test", role: "mentor" as const },
    ]) {
      const existing = await db.select().from(schema.users).where(eq(schema.users.id, u.id));
      if (existing.length === 0) {
        await db.insert(schema.users).values({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          status: "active",
          emailVerified: true,
        });
      }
    }
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.KIMI_API_KEY;
    delete process.env.MOONSHOT_API_KEY;
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.N8N_WEBHOOK_URL;
    delete process.env.N8N_WEBHOOK_SECRET;
    delete process.env.TEMPORAL_BRIDGE_URL;
    delete process.env.DAGSTER_GRAPHQL_URL;
    delete process.env.MCP_API_KEY;
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;

    clearRateLimitStore();
    mockGetSession.mockReset();
    await db.delete(schema.aiUsageLogs);
    await db.delete(schema.aiEvalRuns);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await db.delete(schema.users).where(eq(schema.users.id, studentId));
    await db.delete(schema.users).where(eq(schema.users.id, mentorId));
    await closeDb();
  });

  it("1. /api/rag/ingest rejects unauthenticated callers (401), oversized bodies (413) with or without Content-Length, and invalid Zod schemas (400)", async () => {
    mockGetSession.mockResolvedValue(null);
    const unauthGet = await ragGet(new NextRequest("http://localhost:3000/api/rag/ingest"));
    expect(unauthGet.status).toBe(401);

    const unauthPost = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reindex_curriculum" }),
      })
    );
    expect(unauthPost.status).toBe(401);

    mockGetSession.mockResolvedValue({
      user: { id: mentorId, role: "mentor", status: "active" },
      session: { id: "sess-p9-men" },
    });

    // 413 via Content-Length header
    const headerOversizeRes = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": String(VERCEL_HOBBY_MAX_BODY_BYTES + 100),
        },
        body: JSON.stringify({ action: "reindex_curriculum" }),
      })
    );
    expect(headerOversizeRes.status).toBe(413);

    // 413 via actual body byte length (no Content-Length header provided)
    const oversizedPayload = JSON.stringify({
      sourceType: "documentation",
      sourceId: "oversized-p9",
      title: "Oversized Doc",
      content: "x".repeat(VERCEL_HOBBY_MAX_BODY_BYTES + 64),
    });
    const bodyOversizeRes = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: oversizedPayload,
      })
    );
    expect(bodyOversizeRes.status).toBe(413);

    // 400 on Zod invalid schema
    const invalidZodRes = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "invalid_type",
          sourceId: "",
          title: "x",
          content: "short",
        }),
      })
    );
    expect(invalidZodRes.status).toBe(400);
  });

  it("2. /api/ai/agent enforces 401 auth, returns 400 on malformed JSON, and handles SSE client disconnects cleanly", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    const unauthRes = await agentPost(
      new NextRequest("http://localhost:3000/api/ai/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "Explain BFS" }),
      })
    );
    expect(unauthRes.status).toBe(401);

    mockGetSession.mockResolvedValue({
      user: { id: studentId, name: "Hardening Student", role: "student", status: "active" },
      session: { id: "sess-p9-stu" },
    });

    const malformedRes = await agentPost(
      new NextRequest("http://localhost:3000/api/ai/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad-json",
      })
    );
    expect(malformedRes.status).toBe(400);

    // Simulate unreachable Ollama URL + SSE abort mid-stream
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:19991";
    const controller = new AbortController();
    const sseRes = await agentPost(
      new NextRequest("http://localhost:3000/api/ai/agent", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "text/event-stream",
        },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: "Explain Merge Sort complexity",
          provider: "ollama",
          stream: true,
        }),
      })
    );
    expect(sseRes.status).toBe(200);
    const reader = sseRes.body?.getReader();
    expect(reader).toBeDefined();
    await reader!.read();
    controller.abort();
    await reader!.cancel().catch(() => undefined);
  });

  it("3. /api/mcp enforces auth across POST/GET/DELETE and rejects Bearer when MCP_API_KEY is unset", async () => {
    mockGetSession.mockResolvedValue(null);

    const postUnauth = await mcpPost(
      new NextRequest("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
    );
    expect(postUnauth.status).toBe(401);

    const getUnauth = await mcpGet(new NextRequest("http://localhost:3000/api/mcp", { method: "GET" }));
    expect(getUnauth.status).toBe(401);

    const delUnauth = await mcpDelete(
      new NextRequest("http://localhost:3000/api/mcp", { method: "DELETE" })
    );
    expect(delUnauth.status).toBe(401);

    // Bearer token submitted when MCP_API_KEY is unset -> 401 even if malformed or mocked
    const unsetKeyBearer = await mcpPost(
      new NextRequest("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          authorization: "Bearer forged-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
      })
    );
    expect(unsetKeyBearer.status).toBe(401);
  });

  it("4. /api/webhooks/n8n returns 401 on unconfigured secret, missing signature, malformed hex, and timing-safe mismatch", async () => {
    const body = JSON.stringify({
      eventType: "eval.completed",
      actorId: "system",
      targetId: "p9-n8n",
    });

    // Unconfigured secret -> 401
    const unconfiguredRes = await n8nPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      })
    );
    expect(unconfiguredRes.status).toBe(401);

    process.env.N8N_WEBHOOK_SECRET = "phase9-super-secret-hmac-key";
    const ts = String(Math.floor(Date.now() / 1000));

    // Missing signature -> 401
    const missingSigRes = await n8nPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: { "content-type": "application/json", "x-qbitx-timestamp": ts },
        body,
      })
    );
    expect(missingSigRes.status).toBe(401);

    // Malformed non-64-hex signature -> 401
    const badFormatRes = await n8nPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-qbitx-timestamp": ts,
          "x-qbitx-signature": "sha256=notvalidhex",
        },
        body,
      })
    );
    expect(badFormatRes.status).toBe(401);

    // Valid length wrong digest -> 401
    const mismatchRes = await n8nPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-qbitx-timestamp": ts,
          "x-qbitx-signature": `sha256=${"a".repeat(64)}`,
        },
        body,
      })
    );
    expect(mismatchRes.status).toBe(401);

    // Valid HMAC-SHA256 signature -> 200
    const sig = signWebhookPayload(process.env.N8N_WEBHOOK_SECRET, ts, body);
    const validRes = await n8nPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-qbitx-timestamp": ts,
          "x-qbitx-signature": `sha256=${sig}`,
        },
        body,
      })
    );
    expect(validRes.status).toBe(200);
  });

  it("5. /api/system/status & qbitx://architecture/status leak zero secrets, exclude is_demo rows, and enforce <= 2500ms probe caps", async () => {
    const sentinelSecrets = [
      "AIzaSyPhase9FakeGeminiKey1234567890",
      "sk-ant-phase9-anthropic-secret-999",
      "sk-proj-phase9-openai-secret-999",
      "deepseek-phase9-secret-token-999",
      "moonshot-phase9-secret-token-999",
      "mcp-phase9-secret-bearer-token-999",
      "n8n-phase9-secret-webhook-key-999",
      "better-auth-phase9-top-secret-key-999",
      "supersecretdbpass999",
    ];

    process.env.GOOGLE_GENERATIVE_AI_API_KEY = sentinelSecrets[0];
    process.env.ANTHROPIC_API_KEY = sentinelSecrets[1];
    process.env.OPENAI_API_KEY = sentinelSecrets[2];
    process.env.DEEPSEEK_API_KEY = sentinelSecrets[3];
    process.env.MOONSHOT_API_KEY = sentinelSecrets[4];
    process.env.MCP_API_KEY = sentinelSecrets[5];
    process.env.N8N_WEBHOOK_SECRET = sentinelSecrets[6];
    process.env.BETTER_AUTH_SECRET = sentinelSecrets[7];
    process.env.DATABASE_URL = `postgresql://qbitx:${sentinelSecrets[8]}@db.example.internal:5432/qbitx`;
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:19992";
    process.env.TEMPORAL_BRIDGE_URL = "http://user:supersecretdbpass999@127.0.0.1:19993";
    process.env.DAGSTER_GRAPHQL_URL = "http://127.0.0.1:19994/graphql";

    await db.insert(schema.aiUsageLogs).values({
      id: "p9-demo-only-row",
      provider: "demo",
      model: "DemoAIProvider",
      routingReason: "unconfigured",
      complexity: "simple",
      inputTokens: 50000,
      outputTokens: 50000,
      cachedTokens: 0,
      dedupedChunksCount: 0,
      latencyMs: 5,
      estimatedCostUsd: 0,
      isDemo: true,
      fallbackUsed: true,
      cacheHit: false,
    });

    // Simulate slow/hanging external HTTP probes that reject after abort signal
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal) {
            signal.addEventListener(
              "abort",
              () =>
                reject(
                  new Error(
                    `Aborted connecting to https://user:${sentinelSecrets[8]}@internal.host using Bearer ${sentinelSecrets[5]}`
                  )
                ),
              { once: true }
            );
          }
        })
    );

    const startedAt = Date.now();
    const res = await systemStatusGet();
    const elapsedMs = Date.now() - startedAt;

    fetchSpy.mockRestore();

    expect(res.status).toBe(200);
    // All external probes run concurrently and abort <= 2500ms
    expect(elapsedMs).toBeLessThan(3500);

    const rawJson = await res.text();
    for (const secret of sentinelSecrets) {
      expect(rawJson).not.toContain(secret);
    }

    const parsed = JSON.parse(rawJson);
    expect(parsed.tokenOptimization.totalLiveCalls).toBe(0);
    expect(parsed.tokenOptimization.demoCallsExcludedCount).toBe(1);

    // Check MCP qbitx://architecture/status zero secret leaks as well
    await withInternalMcpClient(async (client) => {
      const archRes = await client.readResource({ uri: "qbitx://architecture/status" });
      const text = "text" in archRes.contents[0] ? archRes.contents[0].text : "";
      for (const secret of sentinelSecrets) {
        expect(text).not.toContain(secret);
      }
    });

    // Direct redactSensitiveText sanity check
    const redacted = redactSensitiveText(
      `Failed postgres://admin:${sentinelSecrets[8]}@host/db with Bearer ${sentinelSecrets[5]} and ${sentinelSecrets[0]}`
    );
    expect(redacted).not.toContain(sentinelSecrets[8]);
    expect(redacted).not.toContain(sentinelSecrets[5]);
    expect(redacted).not.toContain(sentinelSecrets[0]);
  });
});
