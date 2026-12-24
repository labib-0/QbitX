import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { LLMProviderId, PromptComplexity } from "./types";

export interface AIUsageTelemetryInput {
  userId?: string | null;
  conversationId?: string | null;
  provider: LLMProviderId;
  model: string;
  routingReason: string;
  complexity: PromptComplexity;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  dedupedChunksCount: number;
  latencyMs: number;
  estimatedCostUsd: number;
  isDemo: boolean;
  fallbackUsed: boolean;
  cacheHit: boolean;
  metadata?: Record<string, unknown>;
}

/**
 * Persist live inference telemetry in PostgreSQL (`ai_usage_logs`).
 * Never logs unconfigured DemoAIProvider fallback responses as live LLM usage.
 */
export async function recordAIUsageTelemetry(
  entry: AIUsageTelemetryInput
): Promise<string | null> {
  if (entry.isDemo || entry.provider === "demo") {
    return null;
  }

  try {
    const id = `aiu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await db.insert(schema.aiUsageLogs).values({
      id,
      userId: entry.userId || null,
      conversationId: entry.conversationId || null,
      provider: entry.provider,
      model: entry.model,
      routingReason: entry.routingReason,
      complexity: entry.complexity,
      inputTokens: Math.max(0, Math.round(entry.inputTokens)),
      outputTokens: Math.max(0, Math.round(entry.outputTokens)),
      cachedTokens: Math.max(0, Math.round(entry.cachedTokens)),
      dedupedChunksCount: Math.max(0, Math.round(entry.dedupedChunksCount)),
      latencyMs: Math.max(0, Math.round(entry.latencyMs)),
      estimatedCostUsd: Number(entry.estimatedCostUsd.toFixed(6)),
      isDemo: false,
      fallbackUsed: entry.fallbackUsed,
      cacheHit: entry.cacheHit,
      metadata: entry.metadata || null,
    });
    return id;
  } catch {
    // Non-fatal in unit tests or transient FK edge cases
    return null;
  }
}

export interface AIUsageSummary {
  totalCalls: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  cacheHits: number;
  totalDedupedChunks: number;
  avgLatencyMs: number;
  totalEstimatedCostUsd: number;
  simpleCalls: number;
  complexCalls: number;
  byProvider: Array<{
    provider: string;
    calls: number;
    avgLatencyMs: number;
    costUsd: number;
  }>;
}

export async function getAIUsageSummary(): Promise<AIUsageSummary> {
  const empty: AIUsageSummary = {
    totalCalls: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCachedTokens: 0,
    cacheHits: 0,
    totalDedupedChunks: 0,
    avgLatencyMs: 0,
    totalEstimatedCostUsd: 0,
    simpleCalls: 0,
    complexCalls: 0,
    byProvider: [],
  };

  try {
    const [totals] = await db
      .select({
        totalCalls: sql<number>`count(*)::int`,
        totalInputTokens: sql<number>`coalesce(sum(${schema.aiUsageLogs.inputTokens}), 0)::int`,
        totalOutputTokens: sql<number>`coalesce(sum(${schema.aiUsageLogs.outputTokens}), 0)::int`,
        totalCachedTokens: sql<number>`coalesce(sum(${schema.aiUsageLogs.cachedTokens}), 0)::int`,
        cacheHits: sql<number>`count(*) filter (where ${schema.aiUsageLogs.cacheHit} = true)::int`,
        totalDedupedChunks: sql<number>`coalesce(sum(${schema.aiUsageLogs.dedupedChunksCount}), 0)::int`,
        avgLatencyMs: sql<number>`coalesce(round(avg(${schema.aiUsageLogs.latencyMs})), 0)::int`,
        totalEstimatedCostUsd: sql<number>`coalesce(sum(${schema.aiUsageLogs.estimatedCostUsd}), 0)::real`,
        simpleCalls: sql<number>`count(*) filter (where ${schema.aiUsageLogs.complexity} = 'simple')::int`,
        complexCalls: sql<number>`count(*) filter (where ${schema.aiUsageLogs.complexity} = 'complex')::int`,
      })
      .from(schema.aiUsageLogs)
      .where(eq(schema.aiUsageLogs.isDemo, false));

    const providerRows = await db
      .select({
        provider: schema.aiUsageLogs.provider,
        calls: sql<number>`count(*)::int`,
        avgLatencyMs: sql<number>`coalesce(round(avg(${schema.aiUsageLogs.latencyMs})), 0)::int`,
        costUsd: sql<number>`coalesce(sum(${schema.aiUsageLogs.estimatedCostUsd}), 0)::real`,
      })
      .from(schema.aiUsageLogs)
      .where(eq(schema.aiUsageLogs.isDemo, false))
      .groupBy(schema.aiUsageLogs.provider);

    return {
      totalCalls: Number(totals?.totalCalls || 0),
      totalInputTokens: Number(totals?.totalInputTokens || 0),
      totalOutputTokens: Number(totals?.totalOutputTokens || 0),
      totalCachedTokens: Number(totals?.totalCachedTokens || 0),
      cacheHits: Number(totals?.cacheHits || 0),
      totalDedupedChunks: Number(totals?.totalDedupedChunks || 0),
      avgLatencyMs: Number(totals?.avgLatencyMs || 0),
      totalEstimatedCostUsd: Number(Number(totals?.totalEstimatedCostUsd || 0).toFixed(6)),
      simpleCalls: Number(totals?.simpleCalls || 0),
      complexCalls: Number(totals?.complexCalls || 0),
      byProvider: providerRows.map((p) => ({
        provider: p.provider,
        calls: Number(p.calls || 0),
        avgLatencyMs: Number(p.avgLatencyMs || 0),
        costUsd: Number(Number(p.costUsd || 0).toFixed(6)),
      })),
    };
  } catch {
    return empty;
  }
}
