import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { UnifiedLLMRouter, type ProviderInvokePayload } from "@/lib/ai/router";
import {
  DEFAULT_AGENT_MAX_HOPS,
  runQbitXAgent,
  streamQbitXAgent,
} from "@/lib/agents";

const mockGetSession = vi.fn();
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import { auth } from "@/server/auth";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import { eq } from "drizzle-orm";
import { POST as agentPost } from "@/app/api/ai/agent/route";

describe("Phase 3: LangGraph.js Multi-Agent Supervisor Orchestration", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv, GOOGLE_GENERATIVE_AI_API_KEY: "test-gemini-key" };
    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    mockGetSession.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await closeDb();
  });

  it("1. Supervisor classifies intent via structured JSON and routes to Tutor with RAG citations", async () => {
    const receivedSystemAndContext: string[] = [];

    const mockRouter = new UnifiedLLMRouter({
      gemini: async (payload: ProviderInvokePayload) => {
        if (payload.outputSchemaName === "QbitXSupervisorDecision") {
          return {
            text: JSON.stringify({
              intent: "concept_explanation",
              nextAgent: "tutor",
              reasoning: "Conceptual Binary Search explanation best handled by Tutor + RAG.",
            }),
            model: "gemini-3.5-flash-lite",
            inputTokens: 120,
            outputTokens: 32,
            cachedTokens: 0,
            cacheMode: "implicit_prefix_only",
          };
        }

        receivedSystemAndContext.push(`${payload.staticPrefix}\n${payload.dynamicTail}`);
        return {
          text: "Binary Search halves the search interval in O(log n) [1].",
          model: "gemini-3.5-flash-lite",
          inputTokens: 280,
          outputTokens: 64,
          cachedTokens: 0,
          cacheMode: "implicit_prefix_only",
        };
      },
    });

    const result = await runQbitXAgent(
      { prompt: "Explain Binary Search complexity", maxHops: 4 },
      {
        router: mockRouter,
        searchCurriculumFn: async () => ({
          dedupedCount: 1,
          citations: [
            {
              citationIndex: 1,
              label: "[1]",
              title: "Algorithms: Binary Search & Avoiding Integer Overflow",
              sourceType: "documentation",
              sourceId: "core-binary-search-bigo",
              sourceUrl: "/courses/algo-101",
              score: 0.032,
            },
          ],
          contextChunks: [
            {
              id: "chunk-bs-1",
              title: "Algorithms: Binary Search & Avoiding Integer Overflow",
              source: "/courses/algo-101",
              content: "Binary Search runs in O(log n) and avoids overflow with low + Math.floor((high - low) / 2).",
            },
          ],
        }),
      }
    );

    expect(result.intent).toBe("concept_explanation");
    expect(result.selectedAgent).toBe("tutor");
    expect(result.completedAgents).toEqual(["tutor"]);
    expect(result.citations.length).toBe(1);
    expect(result.citations[0].sourceUrl).toBe("/courses/algo-101");
    expect(result.content).toContain("O(log n)");
    expect(receivedSystemAndContext[0]).toContain("Binary Search & Avoiding Integer Overflow");
    expect(result.hopCount).toBeLessThanOrEqual(DEFAULT_AGENT_MAX_HOPS);
    expect(result.telemetry.dedupedChunksCount).toBeGreaterThanOrEqual(1);
    expect(result.traceEvents.map((e) => e.node)).toEqual(["supervisor", "tutor", "finish"]);
  });

  it("2. Routes debugging requests to Code Debugger Agent and returns validated structured JSON diagnosis", async () => {
    const mockRouter = new UnifiedLLMRouter({
      gemini: async (payload: ProviderInvokePayload) => {
        if (payload.outputSchemaName === "QbitXSupervisorDecision") {
          return {
            text: JSON.stringify({
              intent: "code_debugging",
              nextAgent: "debugger",
              reasoning: "Code snippet and midpoint overflow issue detected.",
            }),
            model: "gemini-3.5-flash-lite",
            inputTokens: 130,
            outputTokens: 30,
            cachedTokens: 0,
            cacheMode: "implicit_prefix_only",
          };
        }

        if (payload.outputSchemaName === "QbitXDebuggerDiagnosis") {
          return {
            text: JSON.stringify({
              rootCause: "Midpoint `(low + high) / 2` can overflow 32-bit signed integers.",
              severity: "high",
              hints: [
                "Look closely at what happens when `low` and `high` are both near `INT_MAX`.",
                "Express the midpoint offset relative to `low` instead of adding both bounds first.",
              ],
              fixSuggestion: "Replace `(low + high) / 2` with `low + Math.floor((high - low) / 2)`.",
              correctedSnippet: "const mid = low + Math.floor((high - low) / 2);",
            }),
            model: "gemini-3.5-flash-lite",
            inputTokens: 340,
            outputTokens: 110,
            cachedTokens: 0,
            cacheMode: "implicit_prefix_only",
          };
        }

        throw new Error(`Unexpected schema ${payload.outputSchemaName}`);
      },
    });

    const result = await runQbitXAgent(
      {
        prompt: "Why does my binary search midpoint fail on huge arrays?",
        codeSnippet: "const mid = (low + high) / 2;",
        testError: "RangeError: index out of bounds due to overflow",
      },
      {
        router: mockRouter,
        searchCurriculumFn: async () => ({ contextChunks: [], citations: [], dedupedCount: 0 }),
      }
    );

    expect(result.selectedAgent).toBe("debugger");
    expect(result.structuredDiagnosis).not.toBeNull();
    expect(result.structuredDiagnosis?.severity).toBe("high");
    expect(result.structuredDiagnosis?.hints.length).toBe(2);
    expect(result.content).toContain("Root Cause Diagnosis");
    expect(result.content).toContain("Socratic Debugging Hints");
    expect(result.content).toContain("Math.floor((high - low) / 2)");
  });

  it("3. Routes career & project readiness queries to Career Coach Agent", async () => {
    const mockRouter = new UnifiedLLMRouter({
      gemini: async (payload: ProviderInvokePayload) => {
        if (payload.outputSchemaName === "QbitXSupervisorDecision") {
          return {
            text: JSON.stringify({
              intent: "career_guidance",
              nextAgent: "career_coach",
              reasoning: "Interview & capstone readiness inquiry.",
            }),
            model: "gemini-3.5-flash-lite",
            inputTokens: 90,
            outputTokens: 25,
            cachedTokens: 0,
            cacheMode: "implicit_prefix_only",
          };
        }

        return {
          text: "Focus on finishing milestone PR tests and deploying PostgreSQL hybrid RAG for your Backend Engineer portfolio.",
          model: "gemini-3.5-flash-lite",
          inputTokens: 200,
          outputTokens: 40,
          cachedTokens: 0,
          cacheMode: "implicit_prefix_only",
        };
      },
    });

    const result = await runQbitXAgent(
      { prompt: "How should I structure my capstone project for backend interviews?" },
      {
        router: mockRouter,
        searchCurriculumFn: async () => ({ contextChunks: [], citations: [], dedupedCount: 0 }),
      }
    );

    expect(result.selectedAgent).toBe("career_coach");
    expect(result.intent).toBe("career_guidance");
    expect(result.content).toContain("Backend Engineer portfolio");
  });

  it("4. Enforces maxHops guard deterministically to prevent infinite supervisor loops", async () => {
    let supervisorCalls = 0;
    const loopingRouter = new UnifiedLLMRouter({
      gemini: async (payload: ProviderInvokePayload) => {
        if (payload.outputSchemaName === "QbitXSupervisorDecision") {
          supervisorCalls += 1;
          return {
            text: JSON.stringify({
              intent: "looping_task",
              nextAgent: "tutor",
              reasoning: "Testing bounded loop termination.",
            }),
            model: "gemini-3.5-flash-lite",
            inputTokens: 50,
            outputTokens: 20,
            cachedTokens: 0,
            cacheMode: "implicit_prefix_only",
          };
        }

        return {
          text: "Iterative tutor step.",
          model: "gemini-3.5-flash-lite",
          inputTokens: 60,
          outputTokens: 15,
          cachedTokens: 0,
          cacheMode: "implicit_prefix_only",
        };
      },
    });

    const result = await runQbitXAgent(
      {
        prompt: "Keep looping step by step",
        maxHops: 4,
        needsFollowUp: true,
      },
      {
        router: loopingRouter,
        forceLoopForTesting: true,
        searchCurriculumFn: async () => ({ contextChunks: [], citations: [], dedupedCount: 0 }),
      }
    );

    expect(result.hopCount).toBeLessThanOrEqual(4);
    expect(supervisorCalls).toBeLessThanOrEqual(2);
    expect(result.traceEvents.some((e) => e.status === "halted_max_hops")).toBe(true);
  });

  it("5. Streams live node transition trace events via streamQbitXAgent()", async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const mockRouter = new UnifiedLLMRouter();

    const streamedNodes: string[] = [];
    let finalEventCount = 0;

    for await (const evt of streamQbitXAgent(
      { prompt: "Explain Binary Search complexity" },
      {
        router: mockRouter,
        searchCurriculumFn: async () => ({ contextChunks: [], citations: [], dedupedCount: 0 }),
      }
    )) {
      if (evt.type === "trace") {
        streamedNodes.push(evt.node);
      } else if (evt.type === "result") {
        finalEventCount += 1;
        expect(evt.data.content.length).toBeGreaterThan(10);
      }
    }

    expect(streamedNodes).toEqual(["supervisor", "tutor", "supervisor"]);
    expect(finalEventCount).toBe(1);
  });

  it("6. POST /api/ai/agent requires authenticated session and streams SSE trace + result frames", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    const unauthRes = await agentPost(
      new NextRequest("http://localhost:3000/api/ai/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "Explain RRF" }),
      })
    );
    expect(unauthRes.status).toBe(401);

    await ensureDbSchema();
    clearRateLimitStore();
    const userId = "usr-phase3-agent-sse";
    const existing = await db.select().from(schema.users).where(eq(schema.users.id, userId));
    if (existing.length === 0) {
      await db.insert(schema.users).values({
        id: userId,
        name: "Agent SSE Student",
        email: "agent-sse@qbitx.test",
        role: "student",
        status: "active",
        emailVerified: true,
      });
    }

    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    mockGetSession.mockResolvedValueOnce({
      user: { id: userId, name: "Agent SSE Student", role: "student", status: "active" },
      session: { id: "sess-agent-sse" },
    });

    const sseRes = await agentPost(
      new NextRequest("http://localhost:3000/api/ai/agent", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "text/event-stream",
        },
        body: JSON.stringify({
          prompt: "Explain Binary Search complexity",
          stream: true,
        }),
      })
    );

    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    const rawStreamText = await sseRes.text();
    expect(rawStreamText).toContain("event: trace");
    expect(rawStreamText).toContain("event: result");
    expect(rawStreamText).toContain("event: done");
    expect(rawStreamText).toContain("\"supervisor\"");

    await db.delete(schema.users).where(eq(schema.users.id, userId));
  }, 15000);
});
