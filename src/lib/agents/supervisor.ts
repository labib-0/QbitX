import { z } from "zod";
import { aiRouter, type UnifiedLLMRouter } from "@/lib/ai/router";
import { callMcpTool, getDiscoveredMcpTools } from "@/lib/mcp/client";
import type {
  AgentRoleId,
  QbitXAgentGraphState,
  QbitXAgentGraphUpdate,
} from "./state";

export const supervisorDecisionSchema = z.object({
  intent: z.string().min(2).max(120),
  nextAgent: z.enum(["tutor", "debugger", "career_coach", "finish"]),
  reasoning: z.string().min(2).max(400),
});

export type SupervisorDecision = z.infer<typeof supervisorDecisionSchema>;

const DEBUG_SIGNAL_RE =
  /\b(debug|bug|error|exception|stack trace|fix|broken|failing|undefined|null|crash|syntax|typeerror|referenceerror|segfault|infinite loop)\b/i;

const CAREER_SIGNAL_RE =
  /\b(career|interview|resume|cv|portfolio|internship|job|roadmap|milestone|capstone|hiring|salary|role readiness|career_coach)\b/i;

export function classifyIntentDeterministic(state: QbitXAgentGraphState): SupervisorDecision {
  const lastUserMsg =
    [...state.messages].reverse().find((m) => m.role === "user")?.content || "";

  if (
    state.requestedMode === "socratic_debug" ||
    state.requestedMode === "code_review" ||
    Boolean(state.testError.trim()) ||
    Boolean(state.codeSnippet.trim()) ||
    DEBUG_SIGNAL_RE.test(lastUserMsg)
  ) {
    return {
      intent: "code_debugging",
      nextAgent: "debugger",
      reasoning:
        state.codeSnippet || state.testError
          ? "Code snippet or test failure signal detected; routing to Code Debugger Agent."
          : "Debugging intent detected in user query; routing to Code Debugger Agent.",
    };
  }

  if (state.requestedMode === "career_coach" || CAREER_SIGNAL_RE.test(lastUserMsg)) {
    return {
      intent: "career_guidance",
      nextAgent: "career_coach",
      reasoning: "Career/project milestone intent detected; routing to Project & Career Coach Agent.",
    };
  }

  return {
    intent: "concept_explanation",
    nextAgent: "tutor",
    reasoning: "Conceptual curriculum question routed to Hybrid RAG Tutor Agent.",
  };
}

export function createSupervisorNode(deps?: {
  router?: UnifiedLLMRouter;
  forceLoopForTesting?: boolean;
}) {
  const router = deps?.router ?? aiRouter;

  return async function supervisorNode(
    state: QbitXAgentGraphState
  ): Promise<QbitXAgentGraphUpdate> {
    const now = new Date().toISOString();

    // Hard bounded hop guard: prevents infinite loops before LangGraph recursionLimit hits
    if (state.hopCount >= state.maxHops) {
      return {
        selectedAgent: "finish",
        needsFollowUp: false,
        finalResponse:
          state.finalResponse ||
          "Reached maximum multi-agent reasoning hops for this turn. Here is the partial progress gathered so far.",
        traceEvents: [
          {
            node: "supervisor",
            status: "halted_max_hops",
            detail: `Halted safely at maxHops (${state.maxHops}) to respect serverless execution limits.`,
            nextAgent: "finish",
            intent: state.intent,
            hop: state.hopCount,
            timestamp: now,
          },
        ],
      };
    }

    // Normal termination after a specialist completes without follow-up handoff
    if (
      !deps?.forceLoopForTesting &&
      state.completedAgents.length > 0 &&
      state.finalResponse.trim().length > 0 &&
      !state.needsFollowUp
    ) {
      return {
        selectedAgent: "finish",
        traceEvents: [
          {
            node: "finish",
            status: "completed",
            detail: `Supervisor finalized response from ${state.completedAgents.join(" -> ")}.`,
            nextAgent: "finish",
            intent: state.intent,
            hop: state.hopCount,
            timestamp: now,
          },
        ],
      };
    }

    const lastUserMsg =
      [...state.messages].reverse().find((m) => m.role === "user")?.content || "";

    let mcpToolBanner = "";
    let mcpSnippet = state.mcpContextText || "";
    const invokedMcpTools: string[] = [];

    if (state.enableMcpTools || Boolean(process.env.MCP_SERVERS_JSON?.trim())) {
      try {
        const discovered = await getDiscoveredMcpTools({
          includeInternal: true,
          includeExternal: Boolean(process.env.MCP_SERVERS_JSON?.trim()),
        });
        if (discovered.tools.length > 0) {
          mcpToolBanner = discovered.tools.map((t) => `${t.serverName}:${t.name}`).join(", ");
          const lower = lastUserMsg.toLowerCase();
          let targetTool: { toolName: string; serverName?: string; args: Record<string, unknown> } | null =
            null;

          if (/\b(eval|evaluation|recall|mrr|benchmark)\b/i.test(lower)) {
            targetTool = { toolName: "get_eval_summary", serverName: "qbitx-internal", args: { limit: 3 } };
          } else if (/\b(workflow|automation|audit|job|event)\b/i.test(lower)) {
            targetTool = { toolName: "list_workflow_events", serverName: "qbitx-internal", args: { limit: 5 } };
          } else if (/\b(lesson|syllabus|module|course outline)\b/i.test(lower)) {
            targetTool = {
              toolName: "get_lesson_context",
              serverName: "qbitx-internal",
              args: { courseId: state.courseId || undefined, limit: 5 },
            };
          }

          if (targetTool) {
            const toolResult = await callMcpTool(targetTool);
            invokedMcpTools.push(targetTool.toolName);
            mcpSnippet = `MCP Tool [${targetTool.toolName}] output:\n${JSON.stringify(toolResult, null, 2).slice(0, 2000)}`;
          }
        }
      } catch {
        // Optional MCP lookup never blocks core routing
      }
    }

    const classifierPrompt = [
      "Classify the student's request and pick the single best next specialist agent:",
      "- 'tutor': Conceptual questions, algorithms, CS theory, curriculum explanations, examples.",
      "- 'debugger': Inspecting code snippets, stack traces, runtime/test errors, syntax bugs, code reviews.",
      "- 'career_coach': Project milestones, capstone architecture, interviews, resumes, career readiness.",
      "- 'finish': Only if a complete answer already exists and no further specialist is needed.",
      "",
      `Requested UI mode hint: ${state.requestedMode || "auto"}`,
      `Lesson context: ${state.lessonTitle || "General"} (${state.courseTitle || "QbitX Academy"})`,
      `Code attached: ${state.codeSnippet ? `Yes (${state.codeSnippet.length} chars)` : "No"}`,
      `Test error attached: ${state.testError ? state.testError.slice(0, 300) : "None"}`,
      `Already completed agents: ${state.completedAgents.join(", ") || "None"}`,
      mcpToolBanner ? `Discovered MCP tools: ${mcpToolBanner}` : "",
      `Student query: ${lastUserMsg}`,
    ]
      .filter(Boolean)
      .join("\n");

    let decision: SupervisorDecision;
    let tokensUpdate = {
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      dedupedChunksCount: 0,
      estimatedCostUsd: 0,
    };

    try {
      const llmRes = await router.generate({
        prompt: classifierPrompt,
        systemPrompt:
          "You are the QbitX Multi-Agent Supervisor Router. Always return valid JSON matching the requested schema.",
        outputSchema: supervisorDecisionSchema,
        outputSchemaName: "QbitXSupervisorDecision",
        preferredProvider: state.preferredProvider,
        preferredModel: state.preferredModel || undefined,
        maxTokens: 220,
        temperature: 0.1,
        context: {
          userId: state.userId || undefined,
          conversationId: state.sessionId || undefined,
        },
        skipTelemetry: !state.userId && !state.sessionId,
      });

      tokensUpdate = {
        totalInputTokens: llmRes.inputTokens,
        totalOutputTokens: llmRes.outputTokens,
        totalCachedTokens: llmRes.cachedTokens,
        dedupedChunksCount: llmRes.dedupedChunksCount,
        estimatedCostUsd: llmRes.estimatedCostUsd,
      };

      if (llmRes.parsed) {
        decision = llmRes.parsed;
      } else {
        decision = classifyIntentDeterministic(state);
      }
    } catch (err) {
      if ((err as { errorCode?: string } | null)?.errorCode === "BYOK_KEY_ERROR") {
        throw err;
      }
      decision = classifyIntentDeterministic(state);
    }

    let nextAgent: AgentRoleId = decision.nextAgent;
    if (
      !deps?.forceLoopForTesting &&
      nextAgent !== "finish" &&
      state.completedAgents.includes(nextAgent)
    ) {
      nextAgent = "finish";
    }

    const nextHop = state.hopCount + 1;
    return {
      intent: decision.intent,
      selectedAgent: nextAgent,
      hopCount: nextHop,
      ...(mcpSnippet ? { mcpContextText: mcpSnippet } : {}),
      ...(invokedMcpTools.length > 0 ? { mcpToolsUsed: invokedMcpTools } : {}),
      telemetryMeta: tokensUpdate,
      traceEvents: [
        {
          node: "supervisor",
          status: nextAgent === "finish" ? "completed" : "routing",
          detail:
            invokedMcpTools.length > 0
              ? `${decision.reasoning} (MCP: ${invokedMcpTools.join(", ")})`
              : decision.reasoning,
          intent: decision.intent,
          nextAgent,
          hop: nextHop,
          timestamp: now,
        },
      ],
    };
  };
}
