/**
 * src/services/ai/AIProviderFactory.ts
 * Multi-provider facade delegating chat & structured code review directly through
 * `src/lib/ai/router.ts` (Gemini, Claude, ChatGPT, DeepSeek, Kimi, Local Ollama)
 * with explicit unconfigured fallback to DemoAIProvider.
 */

import { IAIProvider, AITutorMode } from "./IAIProvider";
import { DemoAIProvider } from "./DemoAIProvider";
import {
  FutureOpenAIProvider,
  FutureGeminiProvider,
  FutureClaudeProvider,
  FutureDeepSeekProvider,
  FutureKimiProvider,
  FutureOllamaProvider,
  StructuredCodeReviewResult,
  evaluateDemoCodeReview,
} from "./FutureLLMProviders";
import { db, schema } from "@/server/db";
import {
  aiRouter,
  CodeReviewOutputSchema,
  isProviderConfigured,
  type AIRouteContext,
  type AIRouterByokError,
  type ByokProviderOverride,
  type ContextChunkInput,
  type LLMProviderPreference,
} from "@/lib/ai";

export type AIProviderType = LLMProviderPreference;

export class AIProviderFactory {
  private static activeProvider: IAIProvider = new DemoAIProvider();

  static getAvailableProviders() {
    return [
      { id: "gemini", name: "Google Gemini", configured: isProviderConfigured("gemini") },
      { id: "claude", name: "Anthropic Claude", configured: isProviderConfigured("claude") },
      { id: "openai", name: "OpenAI (gpt-4o-mini / gpt-4o)", configured: isProviderConfigured("openai") },
      { id: "deepseek", name: "DeepSeek", configured: isProviderConfigured("deepseek") },
      { id: "kimi", name: "Kimi / Moonshot", configured: isProviderConfigured("kimi") },
      { id: "ollama", name: "Local Ollama", configured: isProviderConfigured("ollama") },
      { id: "demo", name: "DemoAIProvider (Built-in Pedagogical Fallback)", configured: true },
    ];
  }

  static getProvider(type: AIProviderType = "auto"): IAIProvider {
    if (type === "auto") {
      return this.resolveBestProvider();
    }
    switch (type) {
      case "gemini":
        return FutureGeminiProvider.isConfigured() ? new FutureGeminiProvider() : new DemoAIProvider();
      case "claude":
        return FutureClaudeProvider.isConfigured() ? new FutureClaudeProvider() : new DemoAIProvider();
      case "openai":
        return FutureOpenAIProvider.isConfigured() ? new FutureOpenAIProvider() : new DemoAIProvider();
      case "deepseek":
        return FutureDeepSeekProvider.isConfigured() ? new FutureDeepSeekProvider() : new DemoAIProvider();
      case "kimi":
        return FutureKimiProvider.isConfigured() ? new FutureKimiProvider() : new DemoAIProvider();
      case "ollama":
        return FutureOllamaProvider.isConfigured() ? new FutureOllamaProvider() : new DemoAIProvider();
      case "demo":
      default:
        return this.activeProvider;
    }
  }

  static resolveBestProvider(preferred?: AIProviderType): IAIProvider {
    const envPreferred = (
      preferred && preferred !== "auto" ? preferred : process.env.AI_PROVIDER
    ) as AIProviderType | undefined;

    if (envPreferred === "gemini" && FutureGeminiProvider.isConfigured()) return new FutureGeminiProvider();
    if (envPreferred === "claude" && FutureClaudeProvider.isConfigured()) return new FutureClaudeProvider();
    if (envPreferred === "openai" && FutureOpenAIProvider.isConfigured()) return new FutureOpenAIProvider();
    if (envPreferred === "deepseek" && FutureDeepSeekProvider.isConfigured()) return new FutureDeepSeekProvider();
    if (envPreferred === "kimi" && FutureKimiProvider.isConfigured()) return new FutureKimiProvider();
    if (envPreferred === "ollama" && FutureOllamaProvider.isConfigured()) return new FutureOllamaProvider();
    if (envPreferred === "demo") return new DemoAIProvider();

    if (FutureGeminiProvider.isConfigured()) return new FutureGeminiProvider();
    if (FutureOpenAIProvider.isConfigured()) return new FutureOpenAIProvider();
    if (FutureClaudeProvider.isConfigured()) return new FutureClaudeProvider();
    if (FutureDeepSeekProvider.isConfigured()) return new FutureDeepSeekProvider();
    if (FutureKimiProvider.isConfigured()) return new FutureKimiProvider();

    return new DemoAIProvider();
  }

  static setProvider(provider: IAIProvider) {
    this.activeProvider = provider;
  }

  static async generateChatWithFallback(params: {
    prompt: string;
    conversationId?: string;
    conversationHistory?: Array<{ id?: string; role: "user" | "assistant" | "system"; content: string }>;
    contextChunks?: ContextChunkInput[];
    context?: Record<string, unknown>;
    preferredProvider?: AIProviderType;
    preferredModel?: string;
    byokOverride?: ByokProviderOverride;
  }): Promise<{
    content: string;
    model: string;
    provider: string;
    configured: boolean;
    fallbackUsed: boolean;
    isDemo: boolean;
    keySource: "platform" | "byok";
    byokError?: AIRouterByokError;
    routingReason: string;
    complexity: "simple" | "complex";
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
    dedupedChunksCount: number;
    latencyMs: number;
    estimatedCostUsd: number;
    suggestedFollowUps?: string[];
  }> {
    const ctxRecord = params.context || {};
    const routeContext: AIRouteContext = {
      userId: typeof ctxRecord.userId === "string" ? ctxRecord.userId : undefined,
      userName: typeof ctxRecord.userName === "string" ? ctxRecord.userName : undefined,
      conversationId: params.conversationId,
      courseTitle: typeof ctxRecord.courseTitle === "string" ? ctxRecord.courseTitle : undefined,
      lessonTitle: typeof ctxRecord.lessonTitle === "string" ? ctxRecord.lessonTitle : undefined,
      codeContext: typeof ctxRecord.codeContext === "string" ? ctxRecord.codeContext : undefined,
      testError: typeof ctxRecord.testError === "string" ? ctxRecord.testError : undefined,
      milestoneTitle: typeof ctxRecord.milestoneTitle === "string" ? ctxRecord.milestoneTitle : undefined,
      targetRole: typeof ctxRecord.targetRole === "string" ? ctxRecord.targetRole : undefined,
      experienceLevel: typeof ctxRecord.experienceLevel === "string" ? ctxRecord.experienceLevel : undefined,
      mode: (typeof ctxRecord.mode === "string" ? ctxRecord.mode : undefined) as AITutorMode | undefined,
      learnerMemoryContext:
        typeof ctxRecord.learnerMemoryContext === "string"
          ? ctxRecord.learnerMemoryContext
          : undefined,
    };

    const routed = await aiRouter.generate({
      prompt: params.prompt,
      conversationId: params.conversationId,
      conversationHistory: params.conversationHistory,
      contextChunks: params.contextChunks,
      context: routeContext,
      preferredProvider: params.preferredProvider,
      preferredModel: params.preferredModel,
      byokOverride: params.byokOverride,
      allowDemoFallback: !params.byokOverride,
    });

    const suggestedFollowUps = new DemoAIProvider().getSuggestedPrompts().slice(0, 2);

    return {
      content: routed.content,
      model: routed.provider === "demo" ? routed.model : `${routed.provider} (${routed.model})`,
      provider: routed.provider,
      configured: routed.configured,
      fallbackUsed: routed.fallbackUsed,
      isDemo: routed.isDemo,
      keySource: routed.keySource || (params.byokOverride ? "byok" : "platform"),
      byokError: routed.byokError,
      routingReason: routed.routingReason,
      complexity: routed.complexity,
      inputTokens: routed.inputTokens,
      outputTokens: routed.outputTokens,
      cachedTokens: routed.cachedTokens,
      dedupedChunksCount: routed.dedupedChunksCount,
      latencyMs: routed.latencyMs,
      estimatedCostUsd: routed.estimatedCostUsd,
      suggestedFollowUps,
    };
  }

  static async generateCodeReviewWithFallback(params: {
    code: string;
    language: string;
    userId?: string;
    preferredProvider?: AIProviderType;
  }): Promise<StructuredCodeReviewResult & { id: string; userId: string; language: string; codeSnippet: string }> {
    const reviewId = `rev-ai-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const routed = await aiRouter.generate({
      prompt: `Review the following ${params.language} code snippet for correctness, security, performance, and style.\n\n\`\`\`${params.language}\n${params.code}\n\`\`\``,
      systemPrompt:
        "You are a Principal Software Engineer performing security, correctness, performance, and TypeScript code review. Output strict JSON matching the schema.",
      preferredProvider: params.preferredProvider,
      allowDemoFallback: false,
      temperature: 0.2,
      outputSchema: CodeReviewOutputSchema,
      outputSchemaName: "code_review",
      context: {
        userId: params.userId,
        mode: "code_review",
        codeContext: params.code,
      },
    });

    const result: StructuredCodeReviewResult = routed.parsed
      ? {
          summary: routed.parsed.summary,
          findings: routed.parsed.findings,
          suggestions: routed.parsed.suggestions,
          model: `${routed.provider} (${routed.model})`,
          configured: true,
          fallbackUsed: routed.fallbackUsed,
        }
      : evaluateDemoCodeReview(params.code, params.language);

    const record = {
      id: reviewId,
      userId: params.userId || "anonymous",
      language: params.language,
      codeSnippet: params.code.substring(0, 5000),
      summary: result.summary,
      findings: result.findings,
      suggestions: result.suggestions,
    };

    if (params.userId) {
      try {
        await db.insert(schema.aiCodeReviews).values(record);
      } catch {
        // Skip persistence if called in non-DB isolated mock test
      }
    }

    return {
      ...record,
      model: result.model,
      configured: result.configured,
      fallbackUsed: result.fallbackUsed,
    };
  }
}
