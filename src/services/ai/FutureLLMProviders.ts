/**
 * src/services/ai/FutureLLMProviders.ts
 * Thin IAIProvider adapters backed directly by the unified Multi-LLM Router (`src/lib/ai/router.ts`)
 * plus deterministic static pedagogical code review fallback when no live provider is available.
 */

import { IAIProvider, AIContext, AIMessagePayload } from "./IAIProvider";
import {
  aiRouter,
  CodeReviewOutputSchema,
  isProviderConfigured,
  type LLMProviderId,
} from "@/lib/ai";

export interface StructuredCodeReviewResult {
  summary: string;
  findings: Array<{
    category: string;
    severity: "critical" | "warning" | "info";
    message: string;
  }>;
  suggestions: string[];
  model: string;
  configured: boolean;
  fallbackUsed?: boolean;
}

class RouterBackedProvider implements IAIProvider {
  constructor(
    protected readonly providerId: Exclude<LLMProviderId, "demo">,
    private readonly displayName: string,
    private readonly prompts: string[]
  ) {}

  getProviderName(): string {
    return this.displayName;
  }

  getSuggestedPrompts(): string[] {
    return this.prompts;
  }

  async sendMessage(
    prompt: string,
    context?: AIContext,
    onThinkingStage?: (stage: string) => void
  ): Promise<AIMessagePayload> {
    if (!isProviderConfigured(this.providerId)) {
      throw new Error(`${this.displayName} is not configured.`);
    }

    onThinkingStage?.(`Routing request via Multi-LLM Router (${this.displayName})...`);
    const history = (
      context as {
        conversationHistory?: Array<{ role: "user" | "assistant" | "system"; content: string }>;
        conversationId?: string;
      } | undefined
    )?.conversationHistory;
    const conversationId = (
      context as { conversationId?: string } | undefined
    )?.conversationId;

    const routed = await aiRouter.generate({
      prompt,
      conversationId,
      conversationHistory: history,
      context: context ? { ...context, conversationId } : undefined,
      preferredProvider: this.providerId,
      allowDemoFallback: false,
    });

    if (!routed.configured || !routed.content) {
      throw new Error(`${this.displayName} returned unavailable status`);
    }

    return {
      id: `ai-${this.providerId}-${Date.now()}`,
      sender: "ai",
      text: routed.content,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      suggestedFollowUps: this.prompts.slice(0, 2),
    };
  }

  async reviewCode(code: string, language: string, userId?: string): Promise<StructuredCodeReviewResult> {
    if (!isProviderConfigured(this.providerId)) {
      throw new Error(`${this.displayName} is not configured.`);
    }

    const routed = await aiRouter.generate({
      prompt: `Perform a security, correctness, performance, and style review for this ${language} snippet:\n\n\`\`\`${language}\n${code}\n\`\`\``,
      systemPrompt:
        "You are an expert Principal Engineer performing structured code review. Respond strictly with valid JSON matching the schema.",
      preferredProvider: this.providerId,
      allowDemoFallback: false,
      temperature: 0.2,
      outputSchema: CodeReviewOutputSchema,
      outputSchemaName: "code_review",
      context: { userId, mode: "code_review", codeContext: code },
    });

    if (!routed.parsed) {
      throw new Error(`${this.displayName} code review failed.`);
    }

    return {
      summary: routed.parsed.summary,
      findings: routed.parsed.findings,
      suggestions: routed.parsed.suggestions,
      model: routed.model,
      configured: true,
      fallbackUsed: routed.fallbackUsed,
    };
  }
}

export class FutureOpenAIProvider extends RouterBackedProvider {
  static isConfigured(): boolean {
    return isProviderConfigured("openai");
  }

  constructor() {
    super("openai", `OpenAI (${process.env.OPENAI_MODEL || "gpt-4o-mini"})`, [
      "Explain Dijkstra algorithm with Next.js route caching example",
      "Debug React useEffect race condition cleanly",
      "Design a PostgreSQL index strategy for lesson progress queries",
    ]);
  }
}

export class FutureGeminiProvider extends RouterBackedProvider {
  static isConfigured(): boolean {
    return isProviderConfigured("gemini");
  }

  constructor() {
    super("gemini", `Google Gemini (${process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"})`, [
      "Explain SQL Normalization & composite indexes",
      "System design walkthrough for a RAG citation pipeline",
      "Review my Next.js Route Handler for Zod + RBAC correctness",
    ]);
  }
}

export class FutureClaudeProvider extends RouterBackedProvider {
  static isConfigured(): boolean {
    return isProviderConfigured("claude");
  }

  constructor() {
    super("claude", `Anthropic Claude (${process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest"})`, [
      "Review my microservice architecture for single points of failure",
      "Refactor TypeScript async logic to avoid N+1 database queries",
    ]);
  }
}

export class FutureDeepSeekProvider extends RouterBackedProvider {
  static isConfigured(): boolean {
    return isProviderConfigured("deepseek");
  }

  constructor() {
    super("deepseek", `DeepSeek (${process.env.DEEPSEEK_SIMPLE_MODEL || "deepseek-chat"})`, [
      "Trace dynamic programming state transitions",
      "Optimize SQL query execution plan",
    ]);
  }
}

export class FutureKimiProvider extends RouterBackedProvider {
  static isConfigured(): boolean {
    return isProviderConfigured("kimi");
  }

  constructor() {
    super("kimi", `Kimi (${process.env.KIMI_SIMPLE_MODEL || "moonshot-v1-8k"})`, [
      "Summarize long architecture RFCs clearly",
    ]);
  }
}

export class FutureOllamaProvider extends RouterBackedProvider {
  static isConfigured(): boolean {
    return isProviderConfigured("ollama");
  }

  constructor() {
    super("ollama", `Local Ollama (${process.env.OLLAMA_SIMPLE_MODEL || "qwen3.5:4b"})`, [
      "Explain recursion base cases locally",
    ]);
  }
}

export function evaluateDemoCodeReview(code: string, language: string): StructuredCodeReviewResult {
  const findings: StructuredCodeReviewResult["findings"] = [];
  const suggestions: string[] = [];

  if (/\beval\s*\(|new\s+Function\s*\(/i.test(code)) {
    findings.push({
      category: "Security",
      severity: "critical",
      message: "Avoid dynamic code execution (eval/new Function), which enables arbitrary code injection.",
    });
  }
  if (/dangerouslySetInnerHTML|\.innerHTML\s*=/i.test(code)) {
    findings.push({
      category: "Security",
      severity: "critical",
      message: "Direct DOM HTML injection risks XSS unless content is sanitized via DOMPurify or React text nodes.",
    });
  }
  if (/(SELECT|INSERT|UPDATE|DELETE)[\s\S]*\$\{/i.test(code)) {
    findings.push({
      category: "Security",
      severity: "critical",
      message: "String-interpolated SQL detected. Use parameterized Drizzle queries or prepared statements instead.",
    });
  }
  if (/:\s*any\b|\bas\s+any\b/.test(code)) {
    findings.push({
      category: "Style",
      severity: "warning",
      message: "Explicit 'any' suppresses TypeScript static safety; define an interface or Zod schema instead.",
    });
  }
  if (/console\.log\s*\(/.test(code)) {
    findings.push({
      category: "Style",
      severity: "info",
      message: "Replace debug console.log statements with structured server logging before production merge.",
    });
  }
  if (/await\s+.*for\s*\(|for\s*\([\s\S]*await\s+/m.test(code)) {
    findings.push({
      category: "Performance",
      severity: "warning",
      message: "Sequential awaits inside loops can cause N+1 latency; consider Promise.all or batched queries.",
    });
  }

  if (findings.length === 0) {
    findings.push({
      category: "Correctness",
      severity: "info",
      message: `Clean ${language} structure verified under QbitX Demo static analyzer. Consider adding unit test assertions for edge cases.`,
    });
  }

  suggestions.push(
    "Add explicit boundary checks and Zod schema validation at API/function boundaries.",
    "Configure GOOGLE_GENERATIVE_AI_API_KEY, ANTHROPIC_API_KEY, OPENAI_API_KEY, or OLLAMA_BASE_URL for deep LLM AST review."
  );

  return {
    summary: `DemoAI Static & Pedagogical Code Review (${language}): detected ${findings.length} insight(s).`,
    findings,
    suggestions,
    model: "demo-static-reviewer",
    configured: false,
    fallbackUsed: true,
  };
}
