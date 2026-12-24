import { z } from "zod";
import { aiRouter, type UnifiedLLMRouter } from "@/lib/ai/router";
import type { DebuggerDiagnosis, QbitXAgentGraphState, QbitXAgentGraphUpdate } from "../state";
import { searchCurriculum, type SearchCurriculumResult } from "../tools/search-curriculum";

export const debuggerDiagnosisSchema = z.object({
  rootCause: z.string().min(4).max(800),
  severity: z.enum(["low", "medium", "high", "critical"]),
  hints: z.array(z.string().min(2)).min(1).max(4),
  fixSuggestion: z.string().min(4).max(1200),
  correctedSnippet: z.string().max(4000).optional(),
});

function buildDeterministicDiagnosis(state: QbitXAgentGraphState): DebuggerDiagnosis {
  const code = state.codeSnippet || "";
  const err = state.testError || "";

  if (/\bany\b/.test(code) || /TypeError|not assignable|undefined/i.test(err)) {
    return {
      rootCause:
        err.trim()
          ? `Runtime or TypeScript type mismatch detected: ${err.trim().slice(0, 220)}`
          : "Loose typing or unguarded nullable access detected in the submitted snippet.",
      severity: "high",
      hints: [
        "Inspect the exact variable/parameter whose type narrows to undefined or fails the assertion.",
        "Add an explicit guard clause before indexing or accessing properties on unknown values.",
      ],
      fixSuggestion:
        "Replace implicit `any` or unsafe assertions with explicit union narrowing (`if (!value) return ...`) and match the expected return type.",
    };
  }

  if (/\(low\s*\+\s*high\)\s*\/\s*2/.test(code)) {
    return {
      rootCause: "Midpoint expression `(low + high) / 2` can overflow 32-bit integers on large inputs.",
      severity: "medium",
      hints: [
        "Rewrite midpoint calculation using subtraction relative to `low`.",
        "Verify the loop terminates strictly (`low = mid + 1` or `high = mid - 1`).",
      ],
      fixSuggestion: "Use `const mid = low + Math.floor((high - low) / 2);` for overflow safety.",
    };
  }

  return {
    rootCause:
      err.trim()
        ? `Execution failed with signal: ${err.trim().slice(0, 240)}`
        : "Logical boundary or state invariant needs step-by-step verification.",
    severity: "medium",
    hints: [
      "Trace the inputs leading into the failing branch using a minimal edge case (empty input, 0, or 1 element).",
      "Check asynchronous error handling and ensure every promise rejection or early return preserves state invariants.",
    ],
    fixSuggestion:
      "Add boundary assertions at function entry, verify loop/recursion termination conditions, and re-run the failing test case.",
  };
}

function formatDiagnosisMarkdown(diag: DebuggerDiagnosis): string {
  const hintsMd = diag.hints.map((h, i) => `${i + 1}. ${h}`).join("\n");
  const lines = [
    `### Root Cause Diagnosis (\`${diag.severity.toUpperCase()}\`)`,
    diag.rootCause,
    "",
    "### Socratic Debugging Hints",
    hintsMd,
    "",
    "### Recommended Fix",
    diag.fixSuggestion,
  ];
  if (diag.correctedSnippet?.trim()) {
    lines.push("", "```ts", diag.correctedSnippet.trim(), "```");
  }
  return lines.join("\n");
}

export function createDebuggerNode(deps?: {
  router?: UnifiedLLMRouter;
  searchCurriculumFn?: (
    query: string,
    options?: { courseId?: string; topK?: number }
  ) => Promise<SearchCurriculumResult>;
}) {
  const router = deps?.router ?? aiRouter;
  const searchFn = deps?.searchCurriculumFn ?? searchCurriculum;

  return async function debuggerNode(
    state: QbitXAgentGraphState
  ): Promise<QbitXAgentGraphUpdate> {
    const lastUserMsg =
      [...state.messages].reverse().find((m) => m.role === "user")?.content ||
      "Analyze and debug this code.";

    const ragQuery = `${lastUserMsg} ${state.testError}`.trim();
    const rag = await searchFn(ragQuery, {
      courseId: state.courseId || undefined,
      topK: 2,
    });

    const debugPrompt = [
      `Student question: ${lastUserMsg}`,
      state.lessonTitle ? `Lesson: ${state.lessonTitle}` : "",
      state.testError ? `Test/Runtime Error:\n${state.testError}` : "",
      state.codeSnippet ? `Submitted Code:\n\`\`\`\n${state.codeSnippet}\n\`\`\`` : "",
      "Diagnose the root cause cleanly and return JSON matching the schema with actionable Socratic hints first.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const llmRes = await router.generate({
      prompt: debugPrompt,
      conversationId: state.sessionId || undefined,
      contextChunks: rag.contextChunks,
      outputSchema: debuggerDiagnosisSchema,
      outputSchemaName: "QbitXDebuggerDiagnosis",
      preferredProvider: state.preferredProvider,
      preferredModel: state.preferredModel || undefined,
      context: {
        userId: state.userId || undefined,
        conversationId: state.sessionId || undefined,
        lessonTitle: state.lessonTitle || undefined,
        courseTitle: state.courseTitle || undefined,
        codeContext: state.codeSnippet || undefined,
        testError: state.testError || undefined,
        mode: "socratic_debug",
      },
      skipTelemetry: !state.userId && !state.sessionId,
    });

    const diagnosis: DebuggerDiagnosis = llmRes.parsed
      ? llmRes.parsed
      : buildDeterministicDiagnosis(state);

    let formatted = formatDiagnosisMarkdown(diagnosis);
    if (rag.citations.length > 0) {
      const citationLines = rag.citations
        .map((c) => `- **${c.label} ${c.title}**${c.sourceUrl ? ` (\`${c.sourceUrl}\`)` : ""}`)
        .join("\n");
      formatted = `${formatted}\n\n---\n**Related References:**\n${citationLines}`;
    }

    const nextHop = state.hopCount + 1;
    return {
      structuredDiagnosis: diagnosis,
      finalResponse: formatted,
      ragCitations: rag.citations,
      hopCount: nextHop,
      completedAgents: ["debugger"],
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
          node: "debugger",
          status: "completed",
          detail: `Diagnosed issue (${diagnosis.severity}) via ${llmRes.provider}/${llmRes.model}.`,
          intent: state.intent,
          citationsCount: rag.citations.length,
          hop: nextHop,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  };
}
