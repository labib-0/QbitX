import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { aiRouter, type UnifiedLLMRouter } from "@/lib/ai/router";
import type { QbitXAgentGraphState, QbitXAgentGraphUpdate } from "../state";
import { searchCurriculum, type SearchCurriculumResult } from "../tools/search-curriculum";

async function loadStudentCareerContext(userId: string): Promise<{
  targetRole?: string;
  experienceLevel?: string;
}> {
  if (!userId) return {};
  try {
    const rows = await db
      .select({
        targetRoleSlug: schema.studentProfiles.targetRoleSlug,
        track: schema.studentProfiles.track,
        experienceLevel: schema.studentProfiles.experienceLevel,
      })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, userId))
      .limit(1);

    if (rows.length === 0) return {};
    return {
      targetRole: rows[0].targetRoleSlug || rows[0].track || undefined,
      experienceLevel: rows[0].experienceLevel || undefined,
    };
  } catch {
    return {};
  }
}

export function createCareerCoachNode(deps?: {
  router?: UnifiedLLMRouter;
  searchCurriculumFn?: (
    query: string,
    options?: { courseId?: string; topK?: number }
  ) => Promise<SearchCurriculumResult>;
}) {
  const router = deps?.router ?? aiRouter;
  const searchFn = deps?.searchCurriculumFn ?? searchCurriculum;

  return async function careerCoachNode(
    state: QbitXAgentGraphState
  ): Promise<QbitXAgentGraphUpdate> {
    const lastUserMsg =
      [...state.messages].reverse().find((m) => m.role === "user")?.content ||
      "Help me plan my next engineering milestone.";

    const [careerCtx, rag] = await Promise.all([
      loadStudentCareerContext(state.userId),
      searchFn(lastUserMsg, { courseId: state.courseId || undefined, topK: 3 }),
    ]);

    const llmRes = await router.generate({
      prompt: lastUserMsg,
      conversationId: state.sessionId || undefined,
      conversationHistory: state.messages.slice(0, -1),
      contextChunks: rag.contextChunks,
      preferredProvider: state.preferredProvider,
      preferredModel: state.preferredModel || undefined,
      context: {
        userId: state.userId || undefined,
        conversationId: state.sessionId || undefined,
        lessonTitle: state.lessonTitle || undefined,
        courseTitle: state.courseTitle || undefined,
        targetRole: careerCtx.targetRole,
        experienceLevel: careerCtx.experienceLevel,
        mode: "career_coach",
      },
      skipTelemetry: !state.userId && !state.sessionId,
    });

    let answerText = llmRes.content.trim();
    if (rag.citations.length > 0 && !answerText.includes("[1]")) {
      const citationLines = rag.citations
        .map((c) => `- **${c.label} ${c.title}**${c.sourceUrl ? ` (\`${c.sourceUrl}\`)` : ""}`)
        .join("\n");
      answerText = `${answerText}\n\n---\n**Recommended Resources:**\n${citationLines}`;
    }

    const nextHop = state.hopCount + 1;
    return {
      finalResponse: answerText,
      ragCitations: rag.citations,
      hopCount: nextHop,
      completedAgents: ["career_coach"],
      needsFollowUp: false,
      telemetryMeta: {
        provider: llmRes.provider,
        model: llmRes.model,
        totalInputTokens: llmRes.inputTokens,
        totalOutputTokens: llmRes.outputTokens,
        totalCachedTokens: llmRes.cachedTokens,
        dedupedChunksCount: llmRes.dedupedChunksCount + rag.dedupedCount,
        estimatedCostUsd: llmRes.estimatedCostUsd,
      },
      traceEvents: [
        {
          node: "career_coach",
          status: "completed",
          detail: `Delivered project/career coaching (${careerCtx.targetRole || "general track"}) via ${llmRes.provider}/${llmRes.model}.`,
          intent: state.intent,
          citationsCount: rag.citations.length,
          hop: nextHop,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  };
}
