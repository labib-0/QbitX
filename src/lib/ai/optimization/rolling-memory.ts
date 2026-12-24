import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { RouterChatMessage } from "../types";
import { estimateTokens } from "./token-estimator";

export interface RollingMemoryRecord {
  id: string;
  conversationId: string;
  userId: string;
  summaryText: string;
  condensedTurnsCount: number;
  tokenEstimate: number;
}

/**
 * Deterministic fallback condenser used when no live LLM call is performed for summarization
 * or when operating in zero-key/offline environments.
 */
export function buildExtractiveSummary(
  existingSummary: string | null,
  evictedMessages: RouterChatMessage[],
  maxChars = 1200
): string {
  const bullets = evictedMessages
    .filter((m) => m.content.trim().length > 0)
    .map((m) => {
      const compact = m.content.replace(/\s+/g, " ").trim().slice(0, 140);
      return `- ${m.role === "user" ? "Student" : "Mentor"}: ${compact}`;
    });

  const combined = [
    existingSummary ? existingSummary.trim() : "",
    ...bullets,
  ]
    .filter(Boolean)
    .join("\n");

  if (combined.length <= maxChars) {
    return combined;
  }
  return combined.slice(combined.length - maxChars).replace(/^[^\n]*\n/, "");
}

export async function getRollingSessionMemory(
  conversationId: string
): Promise<RollingMemoryRecord | null> {
  try {
    const rows = await db
      .select()
      .from(schema.aiSessionMemories)
      .where(eq(schema.aiSessionMemories.conversationId, conversationId))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    return {
      id: row.id,
      conversationId: row.conversationId,
      userId: row.userId,
      summaryText: row.summaryText,
      condensedTurnsCount: row.condensedTurnsCount,
      tokenEstimate: row.tokenEstimate,
    };
  } catch {
    return null;
  }
}

export async function condenseAndPersistMemory(params: {
  conversationId: string;
  userId: string;
  evictedMessages: RouterChatMessage[];
  summarizerFn?: (existingSummary: string | null, evicted: RouterChatMessage[]) => Promise<string>;
}): Promise<RollingMemoryRecord | null> {
  if (params.evictedMessages.length === 0) {
    return getRollingSessionMemory(params.conversationId);
  }

  try {
    const existing = await getRollingSessionMemory(params.conversationId);
    let nextSummary: string;

    if (params.summarizerFn) {
      try {
        nextSummary = await params.summarizerFn(existing?.summaryText || null, params.evictedMessages);
      } catch {
        nextSummary = buildExtractiveSummary(existing?.summaryText || null, params.evictedMessages);
      }
    } else {
      nextSummary = buildExtractiveSummary(existing?.summaryText || null, params.evictedMessages);
    }

    const totalTurns = (existing?.condensedTurnsCount || 0) + params.evictedMessages.length;
    const tokenEstimate = estimateTokens(nextSummary);
    const lastId = params.evictedMessages[params.evictedMessages.length - 1]?.id || null;
    const now = new Date();

    if (existing) {
      const [updated] = await db
        .update(schema.aiSessionMemories)
        .set({
          summaryText: nextSummary,
          condensedTurnsCount: totalTurns,
          tokenEstimate,
          lastCondensedMessageId: lastId,
          updatedAt: now,
        })
        .where(eq(schema.aiSessionMemories.id, existing.id))
        .returning();

      return updated;
    }

    const [created] = await db
      .insert(schema.aiSessionMemories)
      .values({
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        conversationId: params.conversationId,
        userId: params.userId,
        summaryText: nextSummary,
        condensedTurnsCount: totalTurns,
        tokenEstimate,
        lastCondensedMessageId: lastId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return created;
  } catch {
    return null;
  }
}
