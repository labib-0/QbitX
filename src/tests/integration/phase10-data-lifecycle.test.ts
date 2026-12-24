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
import {
  computeDescriptiveStats,
  computeRelativeLiftPercent,
  getLifecycleDescriptiveAnalytics,
} from "@/lib/evals";
import { GET as docsExportGet } from "@/app/api/docs/export/route";
import { GET as systemStatusGet } from "@/app/api/system/status/route";

describe("Data Lifecycle: Pure TS Descriptive Stats & Authenticated Docs Export", () => {
  const originalEnv = { ...process.env };
  const testUserId = "usr-phase10-export-stu";

  beforeAll(async () => {
    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    await ensureDbSchema();

    const existing = await db.select().from(schema.users).where(eq(schema.users.id, testUserId));
    if (existing.length === 0) {
      await db.insert(schema.users).values({
        id: testUserId,
        name: "Export Tester",
        email: "export.tester@qbitx.test",
        role: "student",
        status: "active",
        emailVerified: true,
      });
    }
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.KIMI_API_KEY;
    delete process.env.MOONSHOT_API_KEY;
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.TEMPORAL_BRIDGE_URL;
    delete process.env.DAGSTER_GRAPHQL_URL;

    clearRateLimitStore();
    mockGetSession.mockReset();
    await db.delete(schema.aiUsageLogs);
    await db.delete(schema.aiEvalRuns);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await db.delete(schema.users).where(eq(schema.users.id, testUserId));
    await closeDb();
  });

  it("1. computeDescriptiveStats computes exact n, mean, median/p50, p95, and Bessel sampleStdDev", () => {
    expect(computeDescriptiveStats([])).toEqual({
      n: 0,
      mean: 0,
      median: 0,
      p50: 0,
      p95: 0,
      min: 0,
      max: 0,
      sampleStdDev: 0,
    });

    const single = computeDescriptiveStats([42]);
    expect(single).toEqual({
      n: 1,
      mean: 42,
      median: 42,
      p50: 42,
      p95: 42,
      min: 42,
      max: 42,
      sampleStdDev: 0,
    });

    // Even count [10, 20, 30, 40]: mean=25, median=25, sampleStdDev=sqrt(500/3)=12.91
    const evenStats = computeDescriptiveStats([40, 10, 30, 20]);
    expect(evenStats.n).toBe(4);
    expect(evenStats.mean).toBe(25);
    expect(evenStats.median).toBe(25);
    expect(evenStats.p50).toBe(25);
    expect(evenStats.p95).toBe(40);
    expect(evenStats.sampleStdDev).toBeCloseTo(12.91, 2);

    // Discrete 20-sample range 100..2000 step 100 -> p95 is index ceil(0.95*20)-1 = 18 -> 1900
    const twenty = Array.from({ length: 20 }, (_, i) => (i + 1) * 100);
    const twentyStats = computeDescriptiveStats(twenty);
    expect(twentyStats.n).toBe(20);
    expect(twentyStats.p50).toBe(1050);
    expect(twentyStats.p95).toBe(1900);
  });

  it("2. computeRelativeLiftPercent calculates accurate % lift and handles null/zero baselines cleanly", () => {
    expect(computeRelativeLiftPercent(0.8333, 0.9)).toBeCloseTo(8.0, 2);
    expect(computeRelativeLiftPercent(0.8, 0.6)).toBe(-25);
    expect(computeRelativeLiftPercent(0, 0.5)).toBeNull();
    expect(computeRelativeLiftPercent(null, 0.5)).toBeNull();
  });

  it("3. getLifecycleDescriptiveAnalytics and /api/system/status expose real PostgreSQL stats and exclude is_demo rows", async () => {
    await db.insert(schema.aiUsageLogs).values([
      {
        id: "p10-live-1",
        userId: testUserId,
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        routingReason: "complexity:simple",
        complexity: "simple",
        inputTokens: 100,
        outputTokens: 40,
        cachedTokens: 60,
        dedupedChunksCount: 1,
        latencyMs: 100,
        estimatedCostUsd: 0.0001,
        isDemo: false,
        fallbackUsed: false,
        cacheHit: true,
      },
      {
        id: "p10-live-2",
        userId: testUserId,
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        routingReason: "complexity:complex",
        complexity: "complex",
        inputTokens: 300,
        outputTokens: 120,
        cachedTokens: 0,
        dedupedChunksCount: 0,
        latencyMs: 300,
        estimatedCostUsd: 0.0005,
        isDemo: false,
        fallbackUsed: false,
        cacheHit: false,
      },
      {
        id: "p10-demo-ignored",
        userId: testUserId,
        provider: "demo",
        model: "DemoAIProvider",
        routingReason: "unconfigured",
        complexity: "simple",
        inputTokens: 99999,
        outputTokens: 99999,
        cachedTokens: 0,
        dedupedChunksCount: 0,
        latencyMs: 99999,
        estimatedCostUsd: 99,
        isDemo: true,
        fallbackUsed: true,
        cacheHit: false,
      },
    ]);

    await db.insert(schema.aiEvalRuns).values([
      {
        id: "p10-eval-naive",
        runLabel: "p10:naive",
        datasetVersion: "1.0.0",
        retrievalMode: "naive",
        judgeProvider: "retrieval-only",
        judgeModel: "none",
        recallAt3: 0.8,
        recallAt5: 0.85,
        mrr: 0.75,
        avgLatencyMs: 10,
        casesTotal: 15,
        casesPassed: 13,
      },
      {
        id: "p10-eval-hybrid",
        runLabel: "p10:hybrid",
        datasetVersion: "1.0.0",
        retrievalMode: "hybrid",
        judgeProvider: "retrieval-only",
        judgeModel: "none",
        recallAt3: 0.9,
        recallAt5: 0.9,
        mrr: 0.9,
        avgLatencyMs: 14,
        casesTotal: 15,
        casesPassed: 14,
      },
    ]);

    const stats = await getLifecycleDescriptiveAnalytics();
    expect(stats.usageSampleSize).toBe(2);
    expect(stats.usageLatencyMs.n).toBe(2);
    expect(stats.usageLatencyMs.mean).toBe(200);
    expect(stats.usageLatencyMs.p50).toBe(200);
    expect(stats.usageLatencyMs.p95).toBe(300);
    expect(stats.ragLift.recallAt3LiftPct).toBeCloseTo(12.5, 2);
    expect(stats.ragLift.mrrLiftPct).toBeCloseTo(20.0, 2);
    expect(stats.ragLift.latencyDeltaMs).toBe(4);

    const statusRes = await systemStatusGet();
    expect(statusRes.status).toBe(200);
    const statusJson = await statusRes.json();
    expect(statusJson.statistics.usageLatencyMs.n).toBe(2);
    expect(statusJson.statistics.ragLift.mrrLiftPct).toBeCloseTo(20.0, 2);
  });

  it("4. /api/docs/export requires session (401), validates format (400), exports non-PII JSON and formula-safe CSV", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    const unauthRes = await docsExportGet(
      new NextRequest("http://localhost:3000/api/docs/export?format=json")
    );
    expect(unauthRes.status).toBe(401);

    mockGetSession.mockResolvedValue({
      user: { id: testUserId, role: "student", status: "active" },
      session: { id: "sess-p10-exp" },
    });

    const badFormatRes = await docsExportGet(
      new NextRequest("http://localhost:3000/api/docs/export?format=xml")
    );
    expect(badFormatRes.status).toBe(400);

    await db.insert(schema.aiEvalRuns).values({
      id: "p10-export-eval-1",
      runLabel: "=CMD|calc",
      datasetVersion: "1.0.0",
      retrievalMode: "hybrid",
      judgeProvider: "retrieval-only",
      judgeModel: "none",
      recallAt3: 0.9,
      recallAt5: 0.95,
      mrr: 0.88,
      avgLatencyMs: 11,
      casesTotal: 15,
      casesPassed: 14,
    });

    const jsonRes = await docsExportGet(
      new NextRequest("http://localhost:3000/api/docs/export?format=json")
    );
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get("content-type")).toContain("application/json");
    expect(jsonRes.headers.get("content-disposition")).toContain("qbitx-ai-telemetry-summary.json");
    const jsonText = await jsonRes.text();
    expect(jsonText).not.toContain(testUserId);
    expect(jsonText).not.toContain("export.tester@qbitx.test");
    const parsed = JSON.parse(jsonText);
    expect(parsed.privacyScope).toBe("aggregated_non_pii");
    expect(parsed.evalRuns.length).toBe(1);

    const csvRes = await docsExportGet(
      new NextRequest("http://localhost:3000/api/docs/export?format=csv")
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    expect(csvRes.headers.get("content-disposition")).toContain("qbitx-ai-telemetry-summary.csv");
    const csvText = await csvRes.text();
    expect(csvText).toContain("usage_descriptive_stats,all_live_llm_calls,aggregated");
    expect(csvText).toContain("eval_run,'=CMD|calc,hybrid");
  });
});
