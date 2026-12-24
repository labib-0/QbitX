import { aiRouter, type UnifiedLLMRouter } from "@/lib/ai/router";
import type { QbitXAgentGraphState, QbitXAgentGraphUpdate } from "../state";
import { searchCurriculum, type SearchCurriculumResult } from "../tools/search-curriculum";

export function createTutorNode(deps?: {
  router?: UnifiedLLMRouter;
  searchCurriculumFn?: (
    query: string,
    options?: { courseId?: string; topK?: number }
  ) => Promise<SearchCurriculumResult>;
}) {
  const router = deps?.router ?? aiRouter;
  const searchFn = deps?.searchCurriculumFn ?? searchCurriculum;

  return async function tutorNode(
    state: QbitXAgentGraphState
  ): Promise<QbitXAgentGraphUpdate> {
    const lastUserMsg =
      [...state.messages].reverse().find((m) => m.role === "user")?.content ||
      "Explain this topic clearly.";

    const rag = await searchFn(lastUserMsg, {
      courseId: state.courseId || undefined,
      topK: 4,
    });

    const contextChunksWithMcp = state.mcpContextText
      ? [
          ...rag.contextChunks,
          {
            id: "mcp-live-context",
            title: `MCP Live Tool Context (${state.mcpToolsUsed.join(", ") || "mcp"})`,
            source: "mcp://qbitx-internal",
            content: state.mcpContextText,
          },
        ]
      : rag.contextChunks;

    const llmRes = await router.generate({
      prompt: lastUserMsg,
      conversationId: state.sessionId || undefined,
      conversationHistory: state.messages.slice(0, -1),
      contextChunks: contextChunksWithMcp,
      preferredProvider: state.preferredProvider,
      preferredModel: state.preferredModel || undefined,
      context: {
        userId: state.userId || undefined,
        conversationId: state.sessionId || undefined,
        courseTitle: state.courseTitle || undefined,
        lessonTitle: state.lessonTitle || undefined,
        codeContext: state.codeSnippet || undefined,
        mode: "explain_concept",
      },
      skipTelemetry: !state.userId && !state.sessionId,
    });

    let answerText = llmRes.content.trim();
    if (rag.citations.length > 0 && !answerText.includes("[1]")) {
      const citationLines = rag.citations
        .map((c) => `- **${c.label} ${c.title}**${c.sourceUrl ? ` (\`${c.sourceUrl}\`)` : ""}`)
        .join("\n");
      answerText = `${answerText}\n\n---\n**Curriculum Sources:**\n${citationLines}`;
    }

    const nextHop = state.hopCount + 1;
    return {
      finalResponse: answerText,
      ragCitations: rag.citations,
      hopCount: nextHop,
      completedAgents: ["tutor"],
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
          node: "tutor",
          status: "completed",
          detail: `Explained concept using ${rag.citations.length} curriculum citation(s) via ${llmRes.provider}/${llmRes.model}.`,
          intent: state.intent,
          citationsCount: rag.citations.length,
          hop: nextHop,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  };
}
