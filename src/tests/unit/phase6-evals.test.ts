import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { UnifiedLLMRouter, type ProviderInvokePayload } from "@/lib/ai/router";
import { seedCurriculumRag } from "@/lib/rag";
import { withInternalMcpClient } from "@/lib/mcp";
import {
  computeMRR,
  computeRecallAtK,
  evaluateAnswerWithJudge,
  loadGoldenDataset,
  runEvaluationSuite,
} from "@/lib/evals";

describe("Phase 6: AI Evaluation & Quality Measurement Framework", () => {
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;
    await ensureDbSchema();
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    await db.delete(schema.aiEvalRuns);
    await db.delete(schema.automationLogs);
    await db.delete(schema.automationJobs);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await closeDb();
  });

  it("1. Computes real Recall@3, Recall@5, and MRR with chunk-to-document deduplication", () => {
    // Duplicate chunks from doc-a shouldn't inflate top-k doc slots
    const retrieved = ["doc-a", "doc-a", "doc-b", "doc-c", "doc-d"];
    expect(computeRecallAtK(retrieved, ["doc-b"], 3)).toBe(1);
    expect(computeRecallAtK(retrieved, ["doc-b", "doc-c"], 3)).toBe(1);
    expect(computeRecallAtK(retrieved, ["doc-b", "doc-x"], 5)).toBe(0.5);
    expect(computeRecallAtK([], ["doc-a"], 3)).toBe(0);

    // Unique order: [doc-a (1), doc-b (2), doc-c (3)] -> doc-b is rank 2 -> MRR 0.5
    expect(computeMRR(retrieved, ["doc-b"])).toBe(0.5);
    expect(computeMRR(retrieved, ["doc-a"])).toBe(1);
    expect(computeMRR(retrieved, ["missing"])).toBe(0);
  });

  it("2. Loads the 15-case golden dataset spanning concepts, debugging, and career guidance", () => {
    const dataset = loadGoldenDataset();
    expect(dataset.cases.length).toBe(15);

    const categories = new Set(dataset.cases.map((c) => c.category));
    expect(categories.has("programming_concept")).toBe(true);
    expect(categories.has("code_debugging")).toBe(true);
    expect(categories.has("career_guidance")).toBe(true);

    for (const item of dataset.cases) {
      expect(item.expectedDocSlugs.length).toBeGreaterThanOrEqual(1);
      expect(item.referenceKeyPoints.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("3. LLM-as-a-Judge validates Zod rubric scores when configured and never fakes scores offline", async () => {
    // Unconfigured environment -> honest null scores (evaluated: false)
    const unconfigured = await evaluateAnswerWithJudge({
      query: "What is 3NF?",
      retrievedContext: "Third Normal Form removes transitive dependencies.",
      referenceKeyPoints: ["Eliminates transitive dependencies"],
      candidateAnswer: "3NF removes transitive dependencies so non-key fields depend only on PK.",
    });
    expect(unconfigured.evaluated).toBe(false);
    expect(unconfigured.scores).toBeNull();

    // Live/mocked structured JSON judge -> Zod validated scores
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-judge-key";
    const judgeRouter = new UnifiedLLMRouter({
      gemini: async (_payload: ProviderInvokePayload) => ({
        text: JSON.stringify({
          faithfulness: 5,
          technicalCorrectness: 4.5,
          pedagogicalClarity: 5,
          rationale: "Grounded cleanly in 3NF definition with clear step-by-step reasoning.",
        }),
        model: "gemini-3.5-flash-lite",
        inputTokens: 180,
        outputTokens: 45,
        cachedTokens: 0,
        cacheMode: "implicit_prefix_only",
      }),
    });

    const scored = await evaluateAnswerWithJudge({
      query: "What is 3NF?",
      retrievedContext: "Third Normal Form removes transitive dependencies.",
      referenceKeyPoints: ["Eliminates transitive dependencies"],
      candidateAnswer: "3NF removes transitive dependencies.",
      router: judgeRouter,
    });
    expect(scored.evaluated).toBe(true);
    expect(scored.scores?.faithfulness).toBe(5);
    expect(scored.scores?.technicalCorrectness).toBe(4.5);
    expect(scored.scores?.pedagogicalClarity).toBe(5);
  });

  it("4. Runs end-to-end --retrieval-only benchmark comparing Naive vs Hybrid, persists ai_eval_runs, and updates MCP get_eval_summary", async () => {
    await db.delete(schema.ragChunks);
    await db.delete(schema.ragDocuments);
    await seedCurriculumRag({ chunkStrategy: "semantic", force: true });

    const summaries = await runEvaluationSuite({
      mode: "both",
      retrievalOnly: true,
      limit: 6,
      runLabel: "vitest-retrieval",
      persist: true,
    });

    expect(summaries.length).toBe(2);
    const naive = summaries.find((s) => s.retrievalMode === "naive")!;
    const hybrid = summaries.find((s) => s.retrievalMode === "hybrid")!;

    expect(naive.casesTotal).toBe(6);
    expect(hybrid.casesTotal).toBe(6);
    expect(hybrid.recallAt5).toBeGreaterThanOrEqual(0.5);
    expect(hybrid.mrr).toBeGreaterThan(0);
    // Retrieval-only runs honestly preserve null for skipped LLM judge fields
    expect(hybrid.avgFaithfulness).toBeNull();

    const dbRuns = await db.select().from(schema.aiEvalRuns);
    expect(dbRuns.length).toBe(2);

    // MCP get_eval_summary tool now returns persisted metrics
    await withInternalMcpClient(async (client) => {
      const res = await client.callTool({
        name: "get_eval_summary",
        arguments: { limit: 5 },
      });
      const json = JSON.parse((res.content as Array<{ type: string; text: string }>)[0].text);
      expect(json.status).toBe("available");
      expect(json.totalRuns).toBe(2);
      expect(json.latest).not.toBeNull();
    });
  });
});
