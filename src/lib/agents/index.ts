import { END, START, StateGraph } from "@langchain/langgraph";
import { aiRouter, type UnifiedLLMRouter } from "@/lib/ai/router";
import type { ByokProviderOverride, LLMProviderPreference, RouterChatMessage } from "@/lib/ai/types";
import { BYOKKeyError, fromRouterProviderId } from "@/server/ai/byok";
import {
  QbitXAgentState,
  type AgentCitation,
  type AgentRoleId,
  type AgentTelemetryMeta,
  type AgentTraceEvent,
  type DebuggerDiagnosis,
  type QbitXAgentGraphState,
} from "./state";
import { createSupervisorNode } from "./supervisor";
import { createTutorNode } from "./nodes/tutor";
import { createDebuggerNode } from "./nodes/debugger";
import { createCareerCoachNode } from "./nodes/career-coach";
import type { SearchCurriculumResult } from "./tools/search-curriculum";

export const DEFAULT_AGENT_MAX_HOPS = 4;
export const DEFAULT_GRAPH_RECURSION_LIMIT = 8;

export interface AgentDependencies {
  router?: UnifiedLLMRouter;
  byokOverride?: ByokProviderOverride;
  searchCurriculumFn?: (
    query: string,
    options?: { courseId?: string; topK?: number }
  ) => Promise<SearchCurriculumResult>;
  forceLoopForTesting?: boolean;
}

export interface RunQbitXAgentInput {
  sessionId?: string;
  userId?: string;
  prompt: string;
  history?: RouterChatMessage[];
  codeSnippet?: string;
  testError?: string;
  courseTitle?: string;
  lessonTitle?: string;
  courseId?: string;
  mode?: string;
  preferredProvider?: LLMProviderPreference;
  preferredModel?: string;
  maxHops?: number;
  needsFollowUp?: boolean;
  enableMcpTools?: boolean;
}

export interface QbitXAgentRunOutput {
  content: string;
  intent: string;
  selectedAgent: AgentRoleId;
  completedAgents: string[];
  citations: AgentCitation[];
  structuredDiagnosis: DebuggerDiagnosis | null;
  traceEvents: AgentTraceEvent[];
  hopCount: number;
  telemetry: AgentTelemetryMeta;
}

export type QbitXAgentStreamChunk =
  | { type: "trace"; node: string; events: AgentTraceEvent[]; state: Partial<QbitXAgentGraphState> }
  | { type: "result"; data: QbitXAgentRunOutput };

/**
 * Create a request-scoped router wrapper capturing a decrypted BYOK key solely in memory
 * so raw API keys NEVER enter LangGraph state snapshots, trace events, or SSE payloads.
 */
function resolveAgentRouter(deps?: AgentDependencies): UnifiedLLMRouter | undefined {
  const baseRouter = deps?.router ?? aiRouter;
  const override = deps?.byokOverride;
  if (!override) return deps?.router;

  const proxy = Object.create(baseRouter) as UnifiedLLMRouter;
  proxy.generate = async (request) => {
    const res = await baseRouter.generate({
      ...request,
      byokOverride: override,
      allowDemoFallback: false,
    });
    if (res.byokError) {
      throw new BYOKKeyError(
        res.byokError.message,
        fromRouterProviderId(res.byokError.provider),
        res.byokError.status
      );
    }
    return res;
  };
  return proxy;
}

export function createQbitXAgentGraph(deps?: AgentDependencies) {
  const scopedRouter = resolveAgentRouter(deps);
  const supervisorNode = createSupervisorNode({
    router: scopedRouter,
    forceLoopForTesting: deps?.forceLoopForTesting,
  });
  const tutorNode = createTutorNode({
    router: scopedRouter,
    searchCurriculumFn: deps?.searchCurriculumFn,
  });
  const debuggerNode = createDebuggerNode({
    router: scopedRouter,
    searchCurriculumFn: deps?.searchCurriculumFn,
  });
  const careerCoachNode = createCareerCoachNode({
    router: scopedRouter,
    searchCurriculumFn: deps?.searchCurriculumFn,
  });

  const graph = new StateGraph(QbitXAgentState)
    .addNode("supervisor", supervisorNode)
    .addNode("tutor", tutorNode)
    .addNode("debugger", debuggerNode)
    .addNode("career_coach", careerCoachNode)
    .addEdge(START, "supervisor")
    .addConditionalEdges("supervisor", (state) => state.selectedAgent, {
      tutor: "tutor",
      debugger: "debugger",
      career_coach: "career_coach",
      finish: END,
    })
    .addEdge("tutor", "supervisor")
    .addEdge("debugger", "supervisor")
    .addEdge("career_coach", "supervisor");

  return graph.compile();
}

let defaultCompiledGraph: ReturnType<typeof createQbitXAgentGraph> | null = null;

function getCompiledGraph(deps?: AgentDependencies) {
  if (deps) {
    return createQbitXAgentGraph(deps);
  }
  if (!defaultCompiledGraph) {
    defaultCompiledGraph = createQbitXAgentGraph();
  }
  return defaultCompiledGraph;
}

function buildInitialState(input: RunQbitXAgentInput) {
  const cleanHistory = (input.history || []).filter((m) => m.content.trim().length > 0);
  const messages: RouterChatMessage[] = [
    ...cleanHistory,
    { role: "user", content: input.prompt.trim() },
  ];

  const boundedMaxHops = Math.max(
    1,
    Math.min(DEFAULT_AGENT_MAX_HOPS, input.maxHops ?? DEFAULT_AGENT_MAX_HOPS)
  );

  return {
    sessionId: input.sessionId || "",
    userId: input.userId || "",
    messages,
    codeSnippet: input.codeSnippet || "",
    testError: input.testError || "",
    courseTitle: input.courseTitle || "",
    lessonTitle: input.lessonTitle || "",
    courseId: input.courseId || "",
    requestedMode: input.mode || "",
    preferredProvider: input.preferredProvider || "auto",
    preferredModel: input.preferredModel || "",
    maxHops: boundedMaxHops,
    needsFollowUp: Boolean(input.needsFollowUp),
    enableMcpTools: Boolean(input.enableMcpTools),
  };
}

function formatRunOutput(state: QbitXAgentGraphState): QbitXAgentRunOutput {
  const primaryAgent =
    (state.completedAgents[state.completedAgents.length - 1] as AgentRoleId | undefined) ||
    state.selectedAgent ||
    "finish";

  return {
    content: state.finalResponse,
    intent: state.intent,
    selectedAgent: primaryAgent,
    completedAgents: state.completedAgents,
    citations: state.ragCitations,
    structuredDiagnosis: state.structuredDiagnosis,
    traceEvents: state.traceEvents,
    hopCount: state.hopCount,
    telemetry: state.telemetryMeta,
  };
}

export async function runQbitXAgent(
  input: RunQbitXAgentInput,
  deps?: AgentDependencies
): Promise<QbitXAgentRunOutput> {
  const compiled = getCompiledGraph(deps);
  const finalState = await compiled.invoke(buildInitialState(input), {
    recursionLimit: DEFAULT_GRAPH_RECURSION_LIMIT,
  });

  return formatRunOutput(finalState);
}

export async function* streamQbitXAgent(
  input: RunQbitXAgentInput,
  deps?: AgentDependencies
): AsyncGenerator<QbitXAgentStreamChunk, QbitXAgentRunOutput, void> {
  const compiled = getCompiledGraph(deps);
  const initialState = buildInitialState(input);
  const stream = await compiled.stream(initialState, {
    recursionLimit: DEFAULT_GRAPH_RECURSION_LIMIT,
    streamMode: "updates",
  });

  // Track accumulated final state fields incrementally during streamed graph updates
  let mergedState: QbitXAgentGraphState = {
    sessionId: initialState.sessionId,
    userId: initialState.userId,
    messages: initialState.messages,
    codeSnippet: initialState.codeSnippet,
    testError: initialState.testError,
    courseTitle: initialState.courseTitle,
    lessonTitle: initialState.lessonTitle,
    courseId: initialState.courseId,
    requestedMode: initialState.requestedMode,
    preferredProvider: initialState.preferredProvider,
    preferredModel: initialState.preferredModel,
    intent: "general_help",
    selectedAgent: "finish",
    ragCitations: [],
    hopCount: 0,
    maxHops: initialState.maxHops,
    needsFollowUp: initialState.needsFollowUp,
    enableMcpTools: initialState.enableMcpTools,
    mcpContextText: "",
    mcpToolsUsed: [],
    completedAgents: [],
    traceEvents: [],
    structuredDiagnosis: null,
    telemetryMeta: {
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      dedupedChunksCount: 0,
      estimatedCostUsd: 0,
    },
    finalResponse: "",
  };

  for await (const updateChunk of stream) {
    const entries = Object.entries(updateChunk as Record<string, Partial<QbitXAgentGraphState>>);
    for (const [nodeName, delta] of entries) {
      const prevTraces = mergedState.traceEvents;
      const newTraces = Array.isArray(delta.traceEvents) ? delta.traceEvents : [];
      const prevCompleted = mergedState.completedAgents;
      const newCompleted = Array.isArray(delta.completedAgents) ? delta.completedAgents : [];

      mergedState = {
        ...mergedState,
        ...delta,
        completedAgents: Array.from(new Set([...prevCompleted, ...newCompleted])),
        traceEvents: [...prevTraces, ...newTraces],
        telemetryMeta: delta.telemetryMeta
          ? {
              provider: delta.telemetryMeta.provider || mergedState.telemetryMeta.provider,
              model: delta.telemetryMeta.model || mergedState.telemetryMeta.model,
              totalInputTokens:
                mergedState.telemetryMeta.totalInputTokens +
                (delta.telemetryMeta.totalInputTokens || 0),
              totalOutputTokens:
                mergedState.telemetryMeta.totalOutputTokens +
                (delta.telemetryMeta.totalOutputTokens || 0),
              totalCachedTokens:
                mergedState.telemetryMeta.totalCachedTokens +
                (delta.telemetryMeta.totalCachedTokens || 0),
              dedupedChunksCount:
                mergedState.telemetryMeta.dedupedChunksCount +
                (delta.telemetryMeta.dedupedChunksCount || 0),
              estimatedCostUsd: Number(
                (
                  mergedState.telemetryMeta.estimatedCostUsd +
                  (delta.telemetryMeta.estimatedCostUsd || 0)
                ).toFixed(6)
              ),
            }
          : mergedState.telemetryMeta,
      };

      yield {
        type: "trace",
        node: nodeName,
        events: newTraces,
        state: delta,
      };
    }
  }

  const finalResult = formatRunOutput(mergedState);
  yield { type: "result", data: finalResult };
  return finalResult;
}

export * from "./state";
export { searchCurriculum } from "./tools/search-curriculum";
export { supervisorDecisionSchema, classifyIntentDeterministic } from "./supervisor";
export { debuggerDiagnosisSchema } from "./nodes/debugger";
