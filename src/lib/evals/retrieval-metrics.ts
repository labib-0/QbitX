import { retrieveRAG } from "@/lib/rag";
import type { RetrievalMode } from "@/lib/rag/types";
import type { GoldenEvalCase } from "./types";

/**
 * Computes Recall@K over ranked retrieved document slugs deduplicated in rank order.
 * Returns fraction in [0, 1] of expectedDocSlugs appearing within the top K unique documents.
 */
export function computeRecallAtK(
  retrievedSlugs: string[],
  expectedSlugs: string[],
  k: number
): number {
  if (expectedSlugs.length === 0) return 1;
  if (k <= 0 || retrievedSlugs.length === 0) return 0;

  const uniqueTopK: string[] = [];
  const seen = new Set<string>();
  for (const slug of retrievedSlugs) {
    if (!seen.has(slug)) {
      seen.add(slug);
      uniqueTopK.push(slug);
      if (uniqueTopK.length >= k) break;
    }
  }

  const expectedSet = new Set(expectedSlugs);
  let hits = 0;
  for (const slug of uniqueTopK) {
    if (expectedSet.has(slug)) hits += 1;
  }

  return Number((hits / expectedSet.size).toFixed(4));
}

/**
 * Computes Mean Reciprocal Rank (MRR) contribution (1 / 1-based rank of first relevant document).
 */
export function computeMRR(
  retrievedSlugs: string[],
  expectedSlugs: string[]
): number {
  if (expectedSlugs.length === 0 || retrievedSlugs.length === 0) return 0;

  const expectedSet = new Set(expectedSlugs);
  const uniqueRanked: string[] = [];
  const seen = new Set<string>();

  for (const slug of retrievedSlugs) {
    if (!seen.has(slug)) {
      seen.add(slug);
      uniqueRanked.push(slug);
    }
  }

  for (let idx = 0; idx < uniqueRanked.length; idx += 1) {
    if (expectedSet.has(uniqueRanked[idx])) {
      return Number((1 / (idx + 1)).toFixed(4));
    }
  }

  return 0;
}

export interface RetrievalBenchmarkRow {
  mode: RetrievalMode;
  recallAt3: number;
  recallAt5: number;
  mrr: number;
  avgLatencyMs: number;
  avgDedupedCount: number;
  casesCount: number;
}

export async function compareRetrievalModes(
  cases: GoldenEvalCase[]
): Promise<{ naive: RetrievalBenchmarkRow; hybrid: RetrievalBenchmarkRow }> {
  const evaluateMode = async (mode: RetrievalMode): Promise<RetrievalBenchmarkRow> => {
    if (cases.length === 0) {
      return {
        mode,
        recallAt3: 0,
        recallAt5: 0,
        mrr: 0,
        avgLatencyMs: 0,
        avgDedupedCount: 0,
        casesCount: 0,
      };
    }

    let sumR3 = 0;
    let sumR5 = 0;
    let sumMrr = 0;
    let sumLatency = 0;
    let sumDedup = 0;

    for (const c of cases) {
      const rag = await retrieveRAG(c.query, { mode, topK: 5 });
      const slugs = rag.chunks.map((ch) => ch.sourceId);
      sumR3 += computeRecallAtK(slugs, c.expectedDocSlugs, 3);
      sumR5 += computeRecallAtK(slugs, c.expectedDocSlugs, 5);
      sumMrr += computeMRR(slugs, c.expectedDocSlugs);
      sumLatency += rag.latencyMs;
      sumDedup += rag.dedupedCount;
    }

    const n = cases.length;
    return {
      mode,
      recallAt3: Number((sumR3 / n).toFixed(4)),
      recallAt5: Number((sumR5 / n).toFixed(4)),
      mrr: Number((sumMrr / n).toFixed(4)),
      avgLatencyMs: Math.round(sumLatency / n),
      avgDedupedCount: Number((sumDedup / n).toFixed(2)),
      casesCount: n,
    };
  };

  const naive = await evaluateMode("naive");
  const hybrid = await evaluateMode("hybrid");
  return { naive, hybrid };
}
