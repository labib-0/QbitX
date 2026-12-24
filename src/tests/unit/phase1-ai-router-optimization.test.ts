import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { closeDb, db, getRawClient, schema } from "@/server/db";
import {
  UnifiedLLMRouter,
  classifyPromptComplexity,
  selectModelForProvider,
  buildOrderedGeminiPrompts,
  GeminiContextCacheRegistry,
  zodToJsonSchema,
  parseStructuredOutput,
  TutoringStepSchema,
  trimConversationWindow,
  deduplicateContextChunks,
  cosineSimilarity,
  condenseAndPersistMemory,
  getRollingSessionMemory,
  getAIUsageSummary,
} from "@/lib/ai";
import type { GoogleGenAI } from "@google/genai";

const P1_USER_ID = "usr-p1-router-test";
const P1_CONV_ID = "conv-p1-router-test";

describe("Phase 1: Multi-LLM Router, 6 Optimization Mechanisms & Telemetry", () => {
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    let migrated = false;
    try {
      await db.select({ id: schema.aiUsageLogs.id }).from(schema.aiUsageLogs).limit(1);
      await db.select({ id: schema.aiSessionMemories.id }).from(schema.aiSessionMemories).limit(1);
      migrated = true;
    } catch {
      migrated = false;
    }

    if (!migrated) {
      const client = getRawClient();
      const migDir = path.join(process.cwd(), "src/server/db/migrations");
      for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
        const sqlContent = fs.readFileSync(path.join(migDir, file), "utf-8");
        for (const stmt of sqlContent
          .split("--> statement-breakpoint")
          .map((s) => s.trim())
          .filter(Boolean)) {
          try {
            await client.exec(stmt);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (!msg.includes("already exists") && !msg.includes("duplicate")) throw err;
          }
        }
      }
    }

    await db
      .insert(schema.users)
      .values({
        id: P1_USER_ID,
        name: "Phase1 Router Tester",
        email: "phase1.router@qbitx.test",
        role: "student",
        status: "active",
      })
      .onConflictDoNothing();

    await db
      .insert(schema.aiConversations)
      .values({
        id: P1_CONV_ID,
        userId: P1_USER_ID,
        title: "Phase 1 Sliding Window Memory Test",
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await db.delete(schema.aiUsageLogs).where(eq(schema.aiUsageLogs.userId, P1_USER_ID));
    await db.delete(schema.aiSessionMemories).where(eq(schema.aiSessionMemories.userId, P1_USER_ID));
    await db.delete(schema.aiConversations).where(eq(schema.aiConversations.id, P1_CONV_ID));
    await db.delete(schema.users).where(eq(schema.users.id, P1_USER_ID));
    await closeDb();
  });

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.MOONSHOT_API_KEY;
    delete process.env.KIMI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("1. Cheap-Model Routing classifies simple vs complex prompts and picks economical vs flagship models", () => {
    const simpleClass = classifyPromptComplexity({ prompt: "What is Big-O of push?" });
    expect(simpleClass.complexity).toBe("simple");
    expect(selectModelForProvider("gemini", simpleClass.complexity)).toBe("gemini-3.5-flash-lite");
    expect(selectModelForProvider("claude", simpleClass.complexity)).toBe("claude-3-5-haiku-latest");
    expect(selectModelForProvider("openai", simpleClass.complexity)).toBe("gpt-4o-mini");
    expect(selectModelForProvider("deepseek", simpleClass.complexity)).toBe("deepseek-chat");
    expect(selectModelForProvider("kimi", simpleClass.complexity)).toBe("moonshot-v1-8k");
    expect(selectModelForProvider("ollama", simpleClass.complexity)).toBe("qwen3.5:4b");

    const complexClass = classifyPromptComplexity({
      prompt: "Debug this distributed SQL migration deadlock race condition",
      context: { mode: "code_review", testError: "FATAL: deadlock detected" },
    });
    expect(complexClass.complexity).toBe("complex");
    expect(selectModelForProvider("gemini", complexClass.complexity)).toBe("gemini-3.5-flash-lite");
    expect(selectModelForProvider("claude", complexClass.complexity)).toBe("claude-3-5-sonnet-latest");
    expect(selectModelForProvider("openai", complexClass.complexity)).toBe("gpt-4o");
    expect(selectModelForProvider("deepseek", complexClass.complexity)).toBe("deepseek-reasoner");
    expect(selectModelForProvider("kimi", complexClass.complexity)).toBe("moonshot-v1-32k");
    expect(selectModelForProvider("ollama", complexClass.complexity)).toBe("deepseek-r1");
  });

  it("2. Gemini Context Caching handles static-prefix ordering and explicit cache threshold/TTL registry", async () => {
    const ordered = buildOrderedGeminiPrompts({
      staticSystemPrompt: "SYSTEM DIRECTIVE",
      staticCurriculumContext: "IMMUTABLE CURRICULUM",
      rollingSummary: "PREVIOUS SUMMARY",
      dynamicContext: "CURRENT LINE 42",
    });

    expect(ordered.staticPrefix.indexOf("SYSTEM DIRECTIVE")).toBeLessThan(
      ordered.staticPrefix.indexOf("IMMUTABLE CURRICULUM")
    );
    expect(ordered.dynamicTail.indexOf("PREVIOUS SUMMARY")).toBeLessThan(
      ordered.dynamicTail.indexOf("CURRENT LINE 42")
    );

    const registry = new GeminiContextCacheRegistry();
    const createMock = vi.fn().mockResolvedValue({ name: "cachedContents/qbitx-test-1" });
    const fakeClient = { caches: { create: createMock } } as unknown as GoogleGenAI;

    // Below minimum token floor -> uses implicit static-prefix only
    const shortRes = await registry.prepareContextCache({
      aiClient: fakeClient,
      model: "gemini-3.5-flash-lite",
      staticPrefix: "Short prompt",
      minTokens: 1024,
    });
    expect(shortRes.mode).toBe("implicit_prefix_only");
    expect(createMock).not.toHaveBeenCalled();

    // Above minimum token floor -> creates explicit cache, then hits registry on repeat
    const longPrefix = "QbitX PostgreSQL B-Tree indexing curriculum reference. ".repeat(140);
    const firstExplicit = await registry.prepareContextCache({
      aiClient: fakeClient,
      model: "gemini-3.5-flash-lite",
      staticPrefix: longPrefix,
      minTokens: 200,
    });
    expect(firstExplicit.mode).toBe("explicit");
    expect(firstExplicit.cachedContentName).toBe("cachedContents/qbitx-test-1");
    expect(firstExplicit.createdNewCache).toBe(true);
    expect(createMock).toHaveBeenCalledTimes(1);

    const secondExplicit = await registry.prepareContextCache({
      aiClient: fakeClient,
      model: "gemini-3.5-flash-lite",
      staticPrefix: longPrefix,
      minTokens: 200,
    });
    expect(secondExplicit.mode).toBe("explicit");
    expect(secondExplicit.cachedContentName).toBe("cachedContents/qbitx-test-1");
    expect(secondExplicit.createdNewCache).toBe(false);
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(registry.getStats().hits).toBe(1);
  });

  it("3. Structured Outputs converts Zod schemas to JSON Schema and validates responses cleanly", () => {
    const jsonSchema = zodToJsonSchema(TutoringStepSchema);
    expect(jsonSchema).toMatchObject({
      type: "object",
      required: ["concept", "explanation"],
    });

    const parsed = parseStructuredOutput(
      '```json\n{"concept":"Binary Search","explanation":"Halves sorted intervals.","complexitySummary":"O(log n)"}\n```',
      TutoringStepSchema
    );
    expect(parsed.concept).toBe("Binary Search");
    expect(parsed.complexitySummary).toBe("O(log n)");
  });

  it("4. Sliding-Window Trimmer evicts old messages while preserving recent turns verbatim", () => {
    const history = Array.from({ length: 10 }, (_, idx) => ({
      id: `m-${idx}`,
      role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `Turn ${idx}: `.concat("Explain database transactions and index scans cleanly. ".repeat(6)),
    }));

    const trimmed = trimConversationWindow(history, {
      maxHistoryTokens: 260,
      minRecentTurns: 3,
    });

    expect(trimmed.keptMessages.length).toBeGreaterThanOrEqual(3);
    expect(trimmed.evictedMessages.length).toBeGreaterThan(0);
    expect(trimmed.keptMessages[trimmed.keptMessages.length - 1].id).toBe("m-9");
  });

  it("5. Rolling Summary Memory condenses evicted turns into ai_session_memories", async () => {
    const saved = await condenseAndPersistMemory({
      conversationId: P1_CONV_ID,
      userId: P1_USER_ID,
      evictedMessages: [
        { id: "m-1", role: "user", content: "What does VACUUM ANALYZE do in PostgreSQL?" },
        { id: "m-2", role: "assistant", content: "It reclaims dead tuple storage and updates planner statistics." },
      ],
    });

    expect(saved).not.toBeNull();
    expect(saved?.condensedTurnsCount).toBe(2);
    expect(saved?.summaryText).toContain("VACUUM ANALYZE");

    const loaded = await getRollingSessionMemory(P1_CONV_ID);
    expect(loaded?.summaryText).toContain("planner statistics");
  });

  it("6. Semantic Chunk Deduplication filters cosine > 0.92 vectors and near-duplicate text", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);

    const chunks = [
      { id: "c1", content: "B-Trees support range queries", embedding: [0.99, 0.05, 0.01] },
      { id: "c2", content: "B-Trees support range queries duplicate", embedding: [0.989, 0.051, 0.012] },
      { id: "c3", content: "GIN indexes accelerate tsvector searches", embedding: [0.05, 0.99, 0.02] },
    ];

    const result = deduplicateContextChunks(chunks, 0.92);
    expect(result.uniqueChunks.map((c) => c.id)).toEqual(["c1", "c3"]);
    expect(result.dedupedCount).toBe(1);
  });

  it("7. Multi-LLM Router falls back health-aware to Gemini, logs live telemetry, and skips DemoAI from live usage counts", async () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-gemini-key";
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";

    const ollamaRunner = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:11434"));
    const geminiRunner = vi.fn().mockResolvedValue({
      text: '{"concept":"Indexes","explanation":"B-Tree reduces lookup from O(n) to O(log n)."}',
      model: "gemini-3.5-flash-lite",
      inputTokens: 420,
      outputTokens: 64,
      cachedTokens: 300,
      cacheMode: "explicit" as const,
    });

    const router = new UnifiedLLMRouter({
      ollama: ollamaRunner,
      gemini: geminiRunner,
    });

    const routed = await router.generate({
      prompt: "Explain B-Tree complexity for architecture design review",
      conversationId: P1_CONV_ID,
      preferredProvider: "ollama",
      outputSchema: TutoringStepSchema,
      contextChunks: [
        { id: "k1", content: "Chunk A", embedding: [1, 0, 0] },
        { id: "k2", content: "Chunk A copy", embedding: [0.999, 0.01, 0] },
        { id: "k3", content: "Chunk B", embedding: [0, 1, 0] },
      ],
      context: { userId: P1_USER_ID, mode: "explain_concept" },
    });

    expect(ollamaRunner).toHaveBeenCalledTimes(1);
    expect(geminiRunner).toHaveBeenCalledTimes(1);
    expect(routed.provider).toBe("gemini");
    expect(routed.fallbackUsed).toBe(true);
    expect(routed.isDemo).toBe(false);
    expect(routed.cachedTokens).toBe(300);
    expect(routed.cacheHit).toBe(true);
    expect(routed.dedupedChunksCount).toBe(1);
    expect(routed.routingReason).toContain("ollama_failed");
    expect(routed.routingReason).toContain("fallback:gemini");
    expect(routed.parsed?.concept).toBe("Indexes");

    const summaryAfterLive = await getAIUsageSummary();
    expect(summaryAfterLive.totalCalls).toBeGreaterThanOrEqual(1);
    expect(summaryAfterLive.totalCachedTokens).toBeGreaterThanOrEqual(300);

    // Unconfigured DemoAI fallback must NOT count as a live LLM call in ai_usage_logs
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    const demoRouter = new UnifiedLLMRouter({});
    const demoRes = await demoRouter.generate({
      prompt: "Explain Binary Search",
      context: { userId: P1_USER_ID },
    });
    expect(demoRes.provider).toBe("demo");
    expect(demoRes.isDemo).toBe(true);
    expect(demoRes.configured).toBe(false);

    const summaryAfterDemo = await getAIUsageSummary();
    expect(summaryAfterDemo.totalCalls).toBe(summaryAfterLive.totalCalls);
  });
});
