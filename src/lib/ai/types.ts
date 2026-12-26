import type { z } from "zod";
import type { AITutorMode } from "@/services/ai/IAIProvider";

export type LLMProviderId =
  | "gemini"
  | "claude"
  | "openai"
  | "deepseek"
  | "kimi"
  | "ollama"
  | "demo";

export type LLMProviderPreference = "auto" | LLMProviderId;

export type PromptComplexity = "simple" | "complex";

export interface RouterChatMessage {
  id?: string;
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ContextChunkInput {
  id?: string;
  title?: string;
  source?: string;
  content: string;
  embedding?: number[];
  score?: number;
}

export interface AIRouteContext {
  userId?: string;
  userName?: string;
  conversationId?: string;
  courseTitle?: string;
  lessonTitle?: string;
  codeContext?: string;
  testError?: string;
  milestoneTitle?: string;
  targetRole?: string;
  experienceLevel?: string;
  mode?: AITutorMode;
  staticSystemContext?: string;
  learnerMemoryContext?: string;
}

export interface ByokProviderOverride {
  /** Router provider ID ("claude" for Anthropic). */
  provider: Exclude<LLMProviderId, "demo" | "ollama">;
  /** Raw decrypted key kept strictly in memory for a single request. */
  apiKey: string;
  model?: string;
  keyHint?: string;
}

export interface AIRouterByokError {
  errorCode: "BYOK_KEY_ERROR";
  provider: Exclude<LLMProviderId, "demo" | "ollama">;
  status: number;
  message: string;
}

export interface AIRouterRequest<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  prompt: string;
  systemPrompt?: string;
  staticPrefix?: string;
  conversationId?: string;
  conversationHistory?: RouterChatMessage[];
  contextChunks?: ContextChunkInput[];
  context?: AIRouteContext;
  preferredProvider?: LLMProviderPreference;
  preferredModel?: string;
  temperature?: number;
  maxTokens?: number;
  outputSchema?: TSchema;
  outputSchemaName?: string;
  /** Disable DemoAI fallback when strict live provider diagnostic is requested. */
  allowDemoFallback?: boolean;
  /** Optional concurrency-safe per-request user API key override (never mutates process.env). */
  byokOverride?: ByokProviderOverride;
  /** Max tokens retained in conversation sliding window before eviction to rolling memory. */
  maxHistoryTokens?: number;
  /** Minimum recent turns retained verbatim inside sliding window. */
  minRecentTurns?: number;
  /** Similarity threshold above which duplicate context chunks are dropped (default 0.92). */
  dedupThreshold?: number;
  /** Set true in unit tests to inject synthetic LLM clients cleanly. */
  skipTelemetry?: boolean;
}

export interface AIRouterResult<TOutput = unknown> {
  content: string;
  parsed?: TOutput;
  provider: LLMProviderId;
  model: string;
  configured: boolean;
  fallbackUsed: boolean;
  isDemo: boolean;
  routingReason: string;
  complexity: PromptComplexity;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  cacheMode: "explicit" | "implicit_prefix_only" | "not_applicable";
  cacheHit: boolean;
  dedupedChunksCount: number;
  evictedTurnsCount: number;
  summaryUsed: boolean;
  latencyMs: number;
  estimatedCostUsd: number;
  providerStatus?: number;
  keySource?: "platform" | "byok";
  errorReason?: string;
  byokError?: AIRouterByokError;
}

export interface ProviderHealthStatus {
  id: LLMProviderId;
  name: string;
  configured: boolean;
  status: "active" | "fallback" | "unconfigured";
  models: string[];
  detail: string;
}
