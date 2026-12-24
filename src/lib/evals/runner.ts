import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db, schema } from "@/server/db";
import { retrieveRAG } from "@/lib/rag";
import type { RetrievalMode } from "@/lib/rag/types";
import type { UnifiedLLMRouter } from "@/lib/ai/router";
import { aiRouter } from "@/lib/ai/router";
import type { LLMProviderPreference } from "@/lib/ai/types";
import { EventBus } from "@/services/automation/EventBus";
import { computeMRR, computeRecallAtK } from "./retrieval-metrics";
import { evaluateAnswerWithJudge } from "./llm-judge";
import type {
  EvalCaseResult,
  GoldenDataset,
  ModeEvaluationSummary,
} from "./types";

export function loadGoldenDataset(
  customPath = path.join(process.cwd(), "evals/datasets/qbitx-golden.json")
): GoldenDataset {
  const raw = fs.readFileSync(customPath, "utf-8");
  return JSON.parse(raw) as GoldenDataset;
}

export interface RunEvaluationOptions {
  mode?: "naive" | "hybrid" | "both";
  retrievalOnly?: boolean;
  limit?: number;
  runLabel?: string;
  persist?: boolean;
  router?: UnifiedLLMRouter;
  preferredProvider?: LLMProviderPreference;
  datasetPath?: string;
}

export async function runEvaluationSuite(
  options: RunEvaluationOptions = {}
): Promise<ModeEvaluationSummary[]> {
  const dataset = loadGoldenDataset(options.datasetPath);
  const maxCases =
    typeof options.limit === "number" && options.limit > 0
      ? dataset.cases.slice(0, options.limit)
      : dataset.cases;

  const modesToRun: RetrievalMode[] =
    options.mode === "naive"
      ? ["naive"]
      : options.mode === "hybrid"
      ? ["hybrid"]
      : ["naive", "hybrid"];

  const router = options.router ?? aiRouter;
  const retrievalOnly = Boolean(options.retrievalOnly);
  const shouldPersist = options.persist ?? true;
  const baseLabel =
    options.runLabel ||
    `eval-${retrievalOnly ? "retrieval" : "full"}-${new Date().toISOString().slice(0, 10)}`;

  const summaries: ModeEvaluationSummary[] = [];

  for (const mode of modesToRun) {
    const caseResults: EvalCaseResult[] = [];
    let sumR3 = 0;
    let sumR5 = 0;
    let sumMrr = 0;
    let sumLatency = 0;
    let sumDedup = 0;
    let casesPassed = 0;

    let judgeProvider = retrievalOnly ? "retrieval-only" : "unconfigured";
    let judgeModel = retrievalOnly ? "none" : "unconfigured";
    let faithSum = 0;
    let techSum = 0;
    let claritySum = 0;
    let judgeCount = 0;

    for (const evalCase of maxCases) {
      const rag = await retrieveRAG(evalCase.query, { mode, topK: 5 });
      const retrievedSlugs = rag.chunks.map((c) => c.sourceId);

      const r3 = computeRecallAtK(retrievedSlugs, evalCase.expectedDocSlugs, 3);
      const r5 = computeRecallAtK(retrievedSlugs, evalCase.expectedDocSlugs, 5);
      const mrr = computeMRR(retrievedSlugs, evalCase.expectedDocSlugs);

      sumR3 += r3;
      sumR5 += r5;
      sumMrr += mrr;
      sumLatency += rag.latencyMs;
      sumDedup += rag.dedupedCount;

      const passedRetrieval = r5 > 0;
      if (passedRetrieval) casesPassed += 1;

      let judgeRes = null;
      if (!retrievalOnly) {
        const retrievedContext = rag.chunks
          .map((c) => `[${c.citationIndex} ${c.title}] ${c.content}`)
          .join("\n\n");

        const answerRes = await router.generate({
          prompt: evalCase.query,
          contextChunks: rag.chunks.map((c) => ({
            id: c.chunkId,
            title: c.title,
            source: c.sourceUrl || c.sourceId,
            content: c.content,
            embedding: c.embedding,
            score: c.score,
          })),
          preferredProvider: options.preferredProvider ?? "auto",
          allowDemoFallback: true,
          skipTelemetry: true,
        });

        judgeRes = await evaluateAnswerWithJudge({
          query: evalCase.query,
          retrievedContext,
          referenceKeyPoints: evalCase.referenceKeyPoints,
          candidateAnswer: answerRes.content,
          router,
          preferredProvider: options.preferredProvider,
        });

        if (judgeRes.evaluated && judgeRes.scores) {
          judgeProvider = judgeRes.provider;
          judgeModel = judgeRes.model;
          faithSum += judgeRes.scores.faithfulness;
          techSum += judgeRes.scores.technicalCorrectness;
          claritySum += judgeRes.scores.pedagogicalClarity;
          judgeCount += 1;
        } else {
          judgeProvider = judgeRes.provider;
          judgeModel = judgeRes.model;
        }
      }

      caseResults.push({
        caseId: evalCase.id,
        category: evalCase.category,
        query: evalCase.query,
        retrievedSlugs,
        expectedSlugs: evalCase.expectedDocSlugs,
        recallAt3: r3,
        recallAt5: r5,
        mrr,
        dedupedCount: rag.dedupedCount,
        latencyMs: rag.latencyMs,
        passedRetrieval,
        judge: judgeRes,
      });
    }

    const total = maxCases.length;
    const summary: ModeEvaluationSummary = {
      runId: `evalrun-${crypto.randomBytes(5).toString("hex")}`,
      runLabel: `${baseLabel}:${mode}`,
      datasetVersion: dataset.datasetVersion,
      retrievalMode: mode,
      judgeProvider,
      judgeModel,
      recallAt3: total > 0 ? Number((sumR3 / total).toFixed(4)) : 0,
      recallAt5: total > 0 ? Number((sumR5 / total).toFixed(4)) : 0,
      mrr: total > 0 ? Number((sumMrr / total).toFixed(4)) : 0,
      avgFaithfulness: judgeCount > 0 ? Number((faithSum / judgeCount).toFixed(2)) : null,
      avgTechnicalCorrectness: judgeCount > 0 ? Number((techSum / judgeCount).toFixed(2)) : null,
      avgPedagogicalClarity: judgeCount > 0 ? Number((claritySum / judgeCount).toFixed(2)) : null,
      avgLatencyMs: total > 0 ? Math.round(sumLatency / total) : 0,
      avgDedupedCount: total > 0 ? Number((sumDedup / total).toFixed(2)) : 0,
      casesTotal: total,
      casesPassed,
      caseResults,
    };

    if (shouldPersist) {
      await db.insert(schema.aiEvalRuns).values({
        id: summary.runId,
        runLabel: summary.runLabel,
        datasetVersion: summary.datasetVersion,
        retrievalMode: summary.retrievalMode,
        judgeProvider: summary.judgeProvider,
        judgeModel: summary.judgeModel,
        recallAt3: summary.recallAt3,
        recallAt5: summary.recallAt5,
        mrr: summary.mrr,
        avgFaithfulness: summary.avgFaithfulness,
        avgTechnicalCorrectness: summary.avgTechnicalCorrectness,
        avgPedagogicalClarity: summary.avgPedagogicalClarity,
        avgLatencyMs: summary.avgLatencyMs,
        casesTotal: summary.casesTotal,
        casesPassed: summary.casesPassed,
        detailsJson: {
          avgDedupedCount: summary.avgDedupedCount,
          retrievalOnly,
          cases: caseResults.map((c) => ({
            caseId: c.caseId,
            category: c.category,
            recallAt3: c.recallAt3,
            recallAt5: c.recallAt5,
            mrr: c.mrr,
            passedRetrieval: c.passedRetrieval,
          })),
        },
      });

      await EventBus.publish({
        eventType: "eval.completed",
        actorId: "system",
        actorRole: "system",
        targetType: "evaluation",
        targetId: summary.runId,
        data: {
          retrievalMode: summary.retrievalMode,
          recallAt3: summary.recallAt3,
          recallAt5: summary.recallAt5,
          mrr: summary.mrr,
          casesTotal: summary.casesTotal,
          casesPassed: summary.casesPassed,
        },
      });
    }

    summaries.push(summary);
  }

  return summaries;
}
