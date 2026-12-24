import { Annotation } from "@langchain/langgraph";
import type { LLMProviderPreference, RouterChatMessage } from "@/lib/ai/types";

export type AgentRoleId = "tutor" | "debugger" | "career_coach" | "finish";

export interface AgentCitation {
  citationIndex: number;
  label: string;
  title: string;
  sourceType: string;
  sourceId: string;
  sourceUrl: string | null;
  score: number;
}

export interface AgentTraceEvent {
  node: string;
  status: string;
  detail: string;
  intent?: string;
  nextAgent?: AgentRoleId;
  citationsCount?: number;
  hop: number;
  timestamp: string;
}

export interface DebuggerDiagnosis {
  rootCause: string;
  severity: "low" | "medium" | "high" | "critical";
  hints: string[];
  fixSuggestion: string;
  correctedSnippet?: string;
}

export interface AgentTelemetryMeta {
  provider?: string;
  model?: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  dedupedChunksCount: number;
  estimatedCostUsd: number;
}

export const QbitXAgentState = Annotation.Root({
  sessionId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  userId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  messages: Annotation<RouterChatMessage[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  codeSnippet: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  testError: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  courseTitle: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  lessonTitle: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  courseId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  requestedMode: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  preferredProvider: Annotation<LLMProviderPreference>({
    reducer: (_, next) => next,
    default: () => "auto",
  }),
  preferredModel: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  intent: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "general_help",
  }),
  selectedAgent: Annotation<AgentRoleId>({
    reducer: (_, next) => next,
    default: () => "finish",
  }),
  ragCitations: Annotation<AgentCitation[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  hopCount: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  maxHops: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 4,
  }),
  needsFollowUp: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  enableMcpTools: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  mcpContextText: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  mcpToolsUsed: Annotation<string[]>({
    reducer: (prev, next) => Array.from(new Set([...prev, ...next])),
    default: () => [],
  }),
  completedAgents: Annotation<string[]>({
    reducer: (prev, next) => Array.from(new Set([...prev, ...next])),
    default: () => [],
  }),
  traceEvents: Annotation<AgentTraceEvent[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
  structuredDiagnosis: Annotation<DebuggerDiagnosis | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  telemetryMeta: Annotation<AgentTelemetryMeta>({
    reducer: (prev, next) => ({
      provider: next.provider || prev.provider,
      model: next.model || prev.model,
      totalInputTokens: prev.totalInputTokens + (next.totalInputTokens || 0),
      totalOutputTokens: prev.totalOutputTokens + (next.totalOutputTokens || 0),
      totalCachedTokens: prev.totalCachedTokens + (next.totalCachedTokens || 0),
      dedupedChunksCount: prev.dedupedChunksCount + (next.dedupedChunksCount || 0),
      estimatedCostUsd: Number((prev.estimatedCostUsd + (next.estimatedCostUsd || 0)).toFixed(6)),
    }),
    default: () => ({
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      dedupedChunksCount: 0,
      estimatedCostUsd: 0,
    }),
  }),
  finalResponse: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
});

export type QbitXAgentGraphState = typeof QbitXAgentState.State;
export type QbitXAgentGraphUpdate = typeof QbitXAgentState.Update;
