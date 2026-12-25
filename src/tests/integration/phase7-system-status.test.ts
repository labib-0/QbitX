import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { GET as getSystemStatus } from "@/app/api/system/status/route";

describe("Phase 7: Live /api/system/status & /docs Telemetry Integration", () => {
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    await ensureDbSchema();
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
    delete process.env.TEMPORAL_BRIDGE_URL;
    delete process.env.DAGSTER_GRAPHQL_URL;
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;

    await db.delete(schema.aiUsageLogs);
    await db.delete(schema.aiEvalRuns);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await closeDb();
  });

  it("1. Returns structured payload with honest empty states & unconfigured badges when offline", async () => {
    const res = await getSystemStatus();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.success).toBe(true);
    expect(json.runtimeProfile.mode).toBe("localhost-showcase");
    expect(json.tokenOptimization.totalLiveCalls).toBe(0);
    expect(json.tokenOptimization.demoCallsExcludedCount).toBe(0);
    expect(json.evaluations.comparison.naive).toBeNull();
    expect(json.evaluations.comparison.hybrid).toBeNull();
    expect(json.evaluations.fineTuningStatus).toContain("Not used in this release");

    const geminiSub = json.subsystems.find((s: { id: string }) => s.id === "llm-gemini");
    const n8nSub = json.subsystems.find((s: { id: string }) => s.id === "orch-n8n");
    const mcpSub = json.subsystems.find((s: { id: string }) => s.id === "mcp-server");
    const dualAiSub = json.subsystems.find((s: { id: string }) => s.id === "dual-ai-chat");

    expect(geminiSub.status).toBe("unconfigured");
    expect(n8nSub.status).toBe("unconfigured");
    expect(mcpSub.status).toBe("active");
    expect(dualAiSub.status).toBe("active");
    expect(typeof json.tokenOptimization.aiConversationsCount).toBe("number");
    expect(json.topology.mcp.tools.length).toBeGreaterThanOrEqual(4);
    expect(json.topology.mcp.resources.length).toBeGreaterThanOrEqual(2);
  });

  it("2. Aggregates live ai_usage_logs & ai_eval_runs accurately while excluding demo rows", async () => {
    await db.insert(schema.aiUsageLogs).values([
      {
        id: "sys-usage-live-1",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        routingReason: "complexity:simple",
        complexity: "simple",
        inputTokens: 1200,
        outputTokens: 300,
        cachedTokens: 800,
        dedupedChunksCount: 2,
        latencyMs: 320,
        estimatedCostUsd: 0.00021,
        isDemo: false,
        fallbackUsed: false,
        cacheHit: true,
      },
      {
        id: "sys-usage-live-2",
        provider: "ollama",
        model: "qwen3.5:4b",
        routingReason: "local",
        complexity: "simple",
        inputTokens: 400,
        outputTokens: 150,
        cachedTokens: 0,
        dedupedChunksCount: 1,
        latencyMs: 180,
        estimatedCostUsd: 0,
        isDemo: false,
        fallbackUsed: false,
        cacheHit: false,
      },
      {
        id: "sys-usage-live-3",
        provider: "claude",
        model: "claude-3-5-sonnet-latest",
        routingReason: "complexity:complex",
        complexity: "complex",
        inputTokens: 900,
        outputTokens: 500,
        cachedTokens: 0,
        dedupedChunksCount: 0,
        latencyMs: 640,
        estimatedCostUsd: 0.0102,
        isDemo: false,
        fallbackUsed: false,
        cacheHit: false,
      },
      {
        id: "sys-usage-demo-excluded",
        provider: "demo",
        model: "DemoAIProvider",
        routingReason: "unconfigured",
        complexity: "simple",
        inputTokens: 99999,
        outputTokens: 99999,
        cachedTokens: 99999,
        dedupedChunksCount: 99,
        latencyMs: 5,
        estimatedCostUsd: 99,
        isDemo: true,
        fallbackUsed: true,
        cacheHit: false,
      },
    ]);

    await db.insert(schema.aiEvalRuns).values([
      {
        id: "sys-eval-naive",
        runLabel: "ci:naive",
        datasetVersion: "1.0.0",
        retrievalMode: "naive",
        judgeProvider: "gemini",
        judgeModel: "gemini-3.5-flash-lite",
        recallAt3: 0.73,
        recallAt5: 0.8,
        mrr: 0.71,
        avgFaithfulness: 4.3,
        avgTechnicalCorrectness: 4.4,
        avgPedagogicalClarity: 4.2,
        avgLatencyMs: 14,
        casesTotal: 15,
        casesPassed: 12,
      },
      {
        id: "sys-eval-hybrid",
        runLabel: "ci:hybrid",
        datasetVersion: "1.0.0",
        retrievalMode: "hybrid",
        judgeProvider: "gemini",
        judgeModel: "gemini-3.5-flash-lite",
        recallAt3: 0.93,
        recallAt5: 0.95,
        mrr: 0.89,
        avgFaithfulness: 4.8,
        avgTechnicalCorrectness: 4.7,
        avgPedagogicalClarity: 4.7,
        avgLatencyMs: 18,
        casesTotal: 15,
        casesPassed: 14,
      },
    ]);

    const res = await getSystemStatus();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.tokenOptimization.totalLiveCalls).toBe(3);
    expect(json.tokenOptimization.demoCallsExcludedCount).toBe(1);
    expect(json.tokenOptimization.totalInputTokens).toBe(2500);
    expect(json.tokenOptimization.totalOutputTokens).toBe(950);
    expect(json.tokenOptimization.cachedTokensSaved).toBe(800);
    expect(json.tokenOptimization.dedupedChunksSaved).toBe(3);
    expect(json.tokenOptimization.routingSplit).toEqual({
      cheap: 1,
      flagship: 1,
      local: 1,
    });

    expect(json.evaluations.totalRunsRecorded).toBe(2);
    expect(json.evaluations.comparison.naive.mrr).toBeCloseTo(0.71, 2);
    expect(json.evaluations.comparison.hybrid.mrr).toBeCloseTo(0.89, 2);
    expect(json.evaluations.comparison.hybrid.avgFaithfulness).toBeCloseTo(4.8, 2);
  });

  it("3. Reports vercel-hobby runtime profile and local-only Ollama status when VERCEL=1", async () => {
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";
    process.env.OLLAMA_BASE_URL = "http://localhost:11434";

    const res = await getSystemStatus();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.runtimeProfile.mode).toBe("vercel-hobby");
    const ollamaSub = json.subsystems.find((s: { id: string }) => s.id === "llm-ollama");
    expect(ollamaSub.status).toBe("local-only");
  });
});
