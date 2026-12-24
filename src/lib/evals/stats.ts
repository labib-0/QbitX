import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";

export interface DescriptiveStatsSummary {
  n: number;
  mean: number;
  median: number;
  p50: number;
  p95: number;
  min: number;
  max: number;
  sampleStdDev: number;
}

export interface RagLiftMetrics {
  recallAt3LiftPct: number | null;
  recallAt5LiftPct: number | null;
  mrrLiftPct: number | null;
  latencyDeltaMs: number | null;
}

export interface LifecycleDescriptiveAnalytics {
  usageSampleSize: number;
  evalRunsSampleSize: number;
  usageLatencyMs: DescriptiveStatsSummary;
  usageInputTokens: DescriptiveStatsSummary;
  usageOutputTokens: DescriptiveStatsSummary;
  usageCachedTokens: DescriptiveStatsSummary;
  evalAvgLatencyMs: DescriptiveStatsSummary;
  naiveMrr: DescriptiveStatsSummary;
  hybridMrr: DescriptiveStatsSummary;
  ragLift: RagLiftMetrics;
}

function roundTo(val: number, decimals = 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Compute exact descriptive statistics over numeric telemetry samples:
 * sample size (n), mean, median (p50), p95, min, max, and Bessel-corrected sample standard deviation.
 */
export function computeDescriptiveStats(
  rawValues: number[],
  decimals = 2
): DescriptiveStatsSummary {
  const sorted = rawValues
    .filter((v) => Number.isFinite(v))
    .slice()
    .sort((a, b) => a - b);

  const n = sorted.length;
  if (n === 0) {
    return {
      n: 0,
      mean: 0,
      median: 0,
      p50: 0,
      p95: 0,
      min: 0,
      max: 0,
      sampleStdDev: 0,
    };
  }

  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += sorted[i];
  }
  const mean = sum / n;

  const median =
    n % 2 === 1
      ? sorted[(n - 1) / 2]
      : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

  const p95Index = Math.min(n - 1, Math.max(0, Math.ceil(0.95 * n) - 1));
  const p95 = sorted[p95Index];

  let sampleStdDev = 0;
  if (n > 1) {
    let sqDiffSum = 0;
    for (let i = 0; i < n; i += 1) {
      const diff = sorted[i] - mean;
      sqDiffSum += diff * diff;
    }
    sampleStdDev = Math.sqrt(sqDiffSum / (n - 1));
  }

  return {
    n,
    mean: roundTo(mean, decimals),
    median: roundTo(median, decimals),
    p50: roundTo(median, decimals),
    p95: roundTo(p95, decimals),
    min: roundTo(sorted[0], decimals),
    max: roundTo(sorted[n - 1], decimals),
    sampleStdDev: roundTo(sampleStdDev, decimals),
  };
}

/**
 * Compute relative percentage change: ((improved - baseline) / baseline) * 100.
 * Returns null cleanly when baseline is zero, negative, or missing.
 */
export function computeRelativeLiftPercent(
  baseline: number | null | undefined,
  improved: number | null | undefined
): number | null {
  if (
    baseline === null ||
    baseline === undefined ||
    improved === null ||
    improved === undefined ||
    !Number.isFinite(baseline) ||
    !Number.isFinite(improved) ||
    baseline <= 0
  ) {
    return null;
  }

  return roundTo(((improved - baseline) / baseline) * 100, 2);
}

export async function getLifecycleDescriptiveAnalytics(): Promise<LifecycleDescriptiveAnalytics> {
  const emptyStats = computeDescriptiveStats([]);
  const fallback: LifecycleDescriptiveAnalytics = {
    usageSampleSize: 0,
    evalRunsSampleSize: 0,
    usageLatencyMs: emptyStats,
    usageInputTokens: emptyStats,
    usageOutputTokens: emptyStats,
    usageCachedTokens: emptyStats,
    evalAvgLatencyMs: emptyStats,
    naiveMrr: emptyStats,
    hybridMrr: emptyStats,
    ragLift: {
      recallAt3LiftPct: null,
      recallAt5LiftPct: null,
      mrrLiftPct: null,
      latencyDeltaMs: null,
    },
  };

  try {
    const [usageRows, evalRows] = await Promise.all([
      db
        .select({
          latencyMs: schema.aiUsageLogs.latencyMs,
          inputTokens: schema.aiUsageLogs.inputTokens,
          outputTokens: schema.aiUsageLogs.outputTokens,
          cachedTokens: schema.aiUsageLogs.cachedTokens,
        })
        .from(schema.aiUsageLogs)
        .where(eq(schema.aiUsageLogs.isDemo, false))
        .orderBy(desc(schema.aiUsageLogs.createdAt))
        .limit(5000),
      db
        .select({
          retrievalMode: schema.aiEvalRuns.retrievalMode,
          recallAt3: schema.aiEvalRuns.recallAt3,
          recallAt5: schema.aiEvalRuns.recallAt5,
          mrr: schema.aiEvalRuns.mrr,
          avgLatencyMs: schema.aiEvalRuns.avgLatencyMs,
        })
        .from(schema.aiEvalRuns)
        .orderBy(desc(schema.aiEvalRuns.createdAt))
        .limit(200),
    ]);

    const naiveRows = evalRows.filter((r) => r.retrievalMode === "naive");
    const hybridRows = evalRows.filter((r) => r.retrievalMode === "hybrid");
    const latestNaive = naiveRows[0] || null;
    const latestHybrid = hybridRows[0] || null;

    return {
      usageSampleSize: usageRows.length,
      evalRunsSampleSize: evalRows.length,
      usageLatencyMs: computeDescriptiveStats(usageRows.map((r) => r.latencyMs), 2),
      usageInputTokens: computeDescriptiveStats(usageRows.map((r) => r.inputTokens), 1),
      usageOutputTokens: computeDescriptiveStats(usageRows.map((r) => r.outputTokens), 1),
      usageCachedTokens: computeDescriptiveStats(usageRows.map((r) => r.cachedTokens), 1),
      evalAvgLatencyMs: computeDescriptiveStats(evalRows.map((r) => r.avgLatencyMs), 2),
      naiveMrr: computeDescriptiveStats(naiveRows.map((r) => r.mrr), 4),
      hybridMrr: computeDescriptiveStats(hybridRows.map((r) => r.mrr), 4),
      ragLift: {
        recallAt3LiftPct: computeRelativeLiftPercent(
          latestNaive?.recallAt3,
          latestHybrid?.recallAt3
        ),
        recallAt5LiftPct: computeRelativeLiftPercent(
          latestNaive?.recallAt5,
          latestHybrid?.recallAt5
        ),
        mrrLiftPct: computeRelativeLiftPercent(latestNaive?.mrr, latestHybrid?.mrr),
        latencyDeltaMs:
          latestNaive && latestHybrid
            ? Math.round(latestHybrid.avgLatencyMs - latestNaive.avgLatencyMs)
            : null,
      },
    };
  } catch {
    return fallback;
  }
}
