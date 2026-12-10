/**
 * src/services/ai/AIProviderFactory.ts
 * Multi-provider AI factory that automatically chooses configured LLM providers
 * (OpenAI, Google Gemini, Anthropic Claude) and gracefully falls back to DemoAIProvider.
 */

import { IAIProvider, AIContext, AIMessagePayload } from "./IAIProvider";
import { DemoAIProvider } from "./DemoAIProvider";
import {
  FutureOpenAIProvider,
  FutureGeminiProvider,
  FutureClaudeProvider,
  StructuredCodeReviewResult,
  evaluateDemoCodeReview,
} from "./FutureLLMProviders";
import { db, schema } from "@/server/db";

export type AIProviderType = "auto" | "demo" | "openai" | "gemini" | "claude";

export class AIProviderFactory {
  private static activeProvider: IAIProvider = new DemoAIProvider();

  static getAvailableProviders() {
    return [
      { id: "openai", name: "OpenAI (gpt-4o-mini)", configured: FutureOpenAIProvider.isConfigured() },
      { id: "gemini", name: "Google Gemini", configured: FutureGeminiProvider.isConfigured() },
      { id: "claude", name: "Anthropic Claude", configured: FutureClaudeProvider.isConfigured() },
      { id: "demo", name: "DemoAIProvider (Built-in Pedagogical Engine)", configured: true },
    ];
  }

  static getProvider(type: AIProviderType = "auto"): IAIProvider {
    if (type === "auto") {
      return this.resolveBestProvider();
    }
    switch (type) {
      case "openai":
        return FutureOpenAIProvider.isConfigured() ? new FutureOpenAIProvider() : new DemoAIProvider();
      case "gemini":
        return FutureGeminiProvider.isConfigured() ? new FutureGeminiProvider() : new DemoAIProvider();
      case "claude":
        return FutureClaudeProvider.isConfigured() ? new FutureClaudeProvider() : new DemoAIProvider();
      case "demo":
      default:
        return this.activeProvider;
    }
  }

  static resolveBestProvider(preferred?: AIProviderType): IAIProvider {
    const envPreferred = (preferred && preferred !== "auto" ? preferred : process.env.AI_PROVIDER) as AIProviderType | undefined;

    if (envPreferred === "openai" && FutureOpenAIProvider.isConfigured()) return new FutureOpenAIProvider();
    if (envPreferred === "gemini" && FutureGeminiProvider.isConfigured()) return new FutureGeminiProvider();
    if (envPreferred === "claude" && FutureClaudeProvider.isConfigured()) return new FutureClaudeProvider();
    if (envPreferred === "demo") return new DemoAIProvider();

    if (FutureOpenAIProvider.isConfigured()) return new FutureOpenAIProvider();
    if (FutureGeminiProvider.isConfigured()) return new FutureGeminiProvider();
    if (FutureClaudeProvider.isConfigured()) return new FutureClaudeProvider();

    return new DemoAIProvider();
  }

  static setProvider(provider: IAIProvider) {
    this.activeProvider = provider;
  }

  static async generateChatWithFallback(params: {
    prompt: string;
    conversationHistory?: Array<{ role: "user" | "assistant" | "system"; content: string }>;
    context?: Record<string, unknown>;
    preferredProvider?: AIProviderType;
  }): Promise<{
    content: string;
    model: string;
    configured: boolean;
    fallbackUsed: boolean;
    suggestedFollowUps?: string[];
  }> {
    const provider = this.resolveBestProvider(params.preferredProvider);
    const enrichedContext: AIContext & {
      conversationHistory?: Array<{ role: "user" | "assistant" | "system"; content: string }>;
    } = {
      ...(params.context || {}),
      conversationHistory: params.conversationHistory || [],
    };

    try {
      const payload: AIMessagePayload = await provider.sendMessage(params.prompt, enrichedContext);
      const isDemo = provider instanceof DemoAIProvider;
      return {
        content: payload.text,
        model: provider.getProviderName(),
        configured: !isDemo,
        fallbackUsed: isDemo,
        suggestedFollowUps: payload.suggestedFollowUps,
      };
    } catch (error) {
      console.warn("[AIProviderFactory] Primary LLM provider failed, falling back to DemoAIProvider:", error);
      const demo = new DemoAIProvider();
      const payload = await demo.sendMessage(params.prompt, enrichedContext);
      return {
        content: payload.text,
        model: demo.getProviderName(),
        configured: false,
        fallbackUsed: true,
        suggestedFollowUps: payload.suggestedFollowUps,
      };
    }
  }

  static async generateCodeReviewWithFallback(params: {
    code: string;
    language: string;
    userId?: string;
    preferredProvider?: AIProviderType;
  }): Promise<StructuredCodeReviewResult & { id: string; userId: string; language: string; codeSnippet: string }> {
    const provider = this.resolveBestProvider(params.preferredProvider);
    const reviewId = `rev-ai-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    let result: StructuredCodeReviewResult;
    try {
      if (provider instanceof FutureOpenAIProvider) {
        result = await provider.reviewCode(params.code, params.language);
      } else if (provider instanceof FutureGeminiProvider) {
        result = await provider.reviewCode(params.code, params.language, params.userId);
      } else if (provider instanceof FutureClaudeProvider) {
        result = await provider.reviewCode(params.code, params.language);
      } else {
        result = evaluateDemoCodeReview(params.code, params.language);
      }
    } catch (error) {
      console.warn("[AIProviderFactory] Code review provider failed, falling back to Demo analyzer:", error);
      result = evaluateDemoCodeReview(params.code, params.language);
    }

    const record = {
      id: reviewId,
      userId: params.userId || "anonymous",
      language: params.language,
      codeSnippet: params.code.substring(0, 5000),
      summary: result.summary,
      findings: result.findings,
      suggestions: result.suggestions,
    };

    if (params.userId && !(provider instanceof FutureGeminiProvider && result.configured)) {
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
