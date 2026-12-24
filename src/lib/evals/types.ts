import type { RetrievalMode } from "@/lib/rag/types";

export type EvalCaseCategory =
  | "programming_concept"
  | "code_debugging"
  | "career_guidance";

export interface GoldenEvalCase {
  id: string;
  category: EvalCaseCategory;
  difficulty: "beginner" | "intermediate" | "advanced";
  query: string;
  expectedDocSlugs: string[];
  referenceKeyPoints: string[];
}

export interface GoldenDataset {
  datasetVersion: string;
  description: string;
  cases: GoldenEvalCase[];
}

export interface JudgeScores {
  faithfulness: number;
  technicalCorrectness: number;
  pedagogicalClarity: number;
  rationale: string;
}

export interface JudgeEvaluationResult {
  evaluated: boolean;
  provider: string;
  model: string;
  scores: JudgeScores | null;
  reason?: string;
}

export interface EvalCaseResult {
  caseId: string;
  category: EvalCaseCategory;
  query: string;
  retrievedSlugs: string[];
  expectedSlugs: string[];
  recallAt3: number;
  recallAt5: number;
  mrr: number;
  dedupedCount: number;
  latencyMs: number;
  passedRetrieval: boolean;
  judge: JudgeEvaluationResult | null;
}

export interface ModeEvaluationSummary {
  runId: string;
  runLabel: string;
  datasetVersion: string;
  retrievalMode: RetrievalMode;
  judgeProvider: string;
  judgeModel: string;
  recallAt3: number;
  recallAt5: number;
  mrr: number;
  avgFaithfulness: number | null;
  avgTechnicalCorrectness: number | null;
  avgPedagogicalClarity: number | null;
  avgLatencyMs: number;
  avgDedupedCount: number;
  casesTotal: number;
  casesPassed: number;
  caseResults: EvalCaseResult[];
}
