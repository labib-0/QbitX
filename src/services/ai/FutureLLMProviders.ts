/**
 * src/services/ai/FutureLLMProviders.ts
 * Production OpenAI, Google Gemini, and Anthropic Claude provider implementations
 * plus deterministic static pedagogical code review fallback for zero-key demo mode.
 */

import { IAIProvider, AIContext, AIMessagePayload } from "./IAIProvider";
import { QBITX_SYSTEM_PROMPT, generateAIResponse, generateAICodeReview, isAIConfigured as isGeminiConfigured } from "@/server/ai";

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

function buildModeDirective(mode?: AIContext["mode"]): string {
  switch (mode) {
    case "socratic_debug":
      return "MODE = SOCRATIC DEBUG: Never give the complete fixed solution code directly. Identify the likely bug/assumption in the student's code or test failure, explain the conceptual cause concisely, and ask 1 targeted guiding question so the student fixes it.";
    case "code_review":
      return "MODE = CODE REVIEW: Critique correctness, edge cases, Big-O time/space complexity, TypeScript safety, and security cleanly in short bullets.";
    case "career_coach":
      return "MODE = CAREER COACH: Connect this topic directly to technical interviews, system tradeoffs, and portfolio storytelling for the student's target role.";
    case "explain_concept":
    default:
      return "MODE = EXPLAIN CONCEPT: Teach core intuition clearly with one compact, focused example.";
  }
}

function buildSystemPrompt(context?: AIContext): string {
  const ctxLines = [
    QBITX_SYSTEM_PROMPT,
    buildModeDirective(context?.mode),
    context?.userName ? `Student/User Name: ${context.userName}` : "",
    context?.targetRole ? `Student Target Career Role: ${context.targetRole}` : "",
    context?.experienceLevel ? `Experience Level: ${context.experienceLevel}` : "",
    context?.courseTitle ? `Course Context: ${context.courseTitle}` : "",
    context?.lessonTitle ? `Lesson Context: ${context.lessonTitle}` : "",
    context?.milestoneTitle ? `Project Milestone Rubric: ${context.milestoneTitle}` : "",
    context?.codeContext ? `Student Code Snippet:\n${context.codeContext}` : "",
    context?.testError ? `Recent Test/Runtime Output:\n${context.testError}` : "",
  ].filter(Boolean);
  return ctxLines.join("\n\n");
}

function parseJsonReview(rawText: string, model: string): StructuredCodeReviewResult {
  const cleanJson = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
  const parsed = JSON.parse(cleanJson);
  return {
    summary: String(parsed.summary || "Code review completed."),
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
    model,
    configured: true,
    fallbackUsed: false,
  };
}

export class FutureOpenAIProvider implements IAIProvider {
  static isConfigured(): boolean {
    return Boolean(process.env.OPENAI_API_KEY);
  }

  getProviderName(): string {
    return `OpenAI (${process.env.OPENAI_MODEL || "gpt-4o-mini"})`;
  }

  getSuggestedPrompts(): string[] {
    return [
      "Explain Dijkstra algorithm with Next.js route caching example",
      "Debug React useEffect race condition cleanly",
      "Design a PostgreSQL index strategy for lesson progress queries",
    ];
  }

  async sendMessage(
    prompt: string,
    context?: AIContext,
    onThinkingStage?: (stage: string) => void
  ): Promise<AIMessagePayload> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not configured.");
    }

    onThinkingStage?.("Routing request to OpenAI Chat Completions...");
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: buildSystemPrompt(context) },
    ];
    const rawHistory = (context as { conversationHistory?: Array<{ role?: string; content?: unknown }> } | undefined)?.conversationHistory;
    if (Array.isArray(rawHistory)) {
      for (const h of rawHistory.slice(-10)) {
        if (h?.role && h?.content && (h.role === "user" || h.role === "assistant" || h.role === "system")) {
          messages.push({ role: h.role, content: String(h.content) });
        }
      }
    }
    messages.push({ role: "user", content: prompt });

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.35,
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      throw new Error(`OpenAI API error (${res.status})`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload?.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error("Empty response from OpenAI API");
    }

    return {
      id: `ai-oai-${Date.now()}`,
      sender: "ai",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      suggestedFollowUps: this.getSuggestedPrompts().slice(0, 2),
    };
  }

  async reviewCode(code: string, language: string): Promise<StructuredCodeReviewResult> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You are a Principal Engineer performing security, correctness, and performance code review. Output strict JSON: {"summary": string, "findings": [{"category": "Security"|"Performance"|"Correctness"|"Style", "severity": "critical"|"warning"|"info", "message": string}], "suggestions": string[]}.',
          },
          { role: "user", content: `Language: ${language}\n\nCode:\n\`\`\`${language}\n${code}\n\`\`\`` },
        ],
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) throw new Error(`OpenAI review API error (${res.status})`);
    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload?.choices?.[0]?.message?.content;
    if (!text) throw new Error("Empty code review from OpenAI");
    return parseJsonReview(text, model);
  }
}

export class FutureGeminiProvider implements IAIProvider {
  static isConfigured(): boolean {
    return isGeminiConfigured();
  }

  getProviderName(): string {
    return `Google Gemini (${process.env.GEMINI_MODEL || "gemini-flash-latest"})`;
  }

  getSuggestedPrompts(): string[] {
    return [
      "Explain SQL Normalization & composite indexes",
      "System design walkthrough for a RAG citation pipeline",
      "Review my Next.js Route Handler for Zod + RBAC correctness",
    ];
  }

  async sendMessage(
    prompt: string,
    context?: AIContext,
    onThinkingStage?: (stage: string) => void
  ): Promise<AIMessagePayload> {
    if (!FutureGeminiProvider.isConfigured()) {
      throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not configured.");
    }

    onThinkingStage?.("Routing request to Google Gemini...");
    const conversationHistory = (
      context as { conversationHistory?: Array<{ role: "user" | "assistant" | "system"; content: string }> } | undefined
    )?.conversationHistory;
    const result = await generateAIResponse({
      prompt,
      conversationHistory,
      context: context ? { ...context } : undefined,
    });

    if (!result.configured || (result.providerStatus && result.providerStatus >= 500)) {
      throw new Error("Gemini provider unavailable");
    }

    return {
      id: `ai-gem-${Date.now()}`,
      sender: "ai",
      text: result.content,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      suggestedFollowUps: this.getSuggestedPrompts().slice(0, 2),
    };
  }

  async reviewCode(code: string, language: string, userId?: string): Promise<StructuredCodeReviewResult> {
    if (!FutureGeminiProvider.isConfigured()) {
      throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is not configured.");
    }
    const review = await generateAICodeReview({ code, language, userId });
    if (!review.configured) throw new Error("Gemini not configured");
    return {
      summary: review.summary,
      findings: (review.findings || []) as StructuredCodeReviewResult["findings"],
      suggestions: review.suggestions || [],
      model: process.env.GEMINI_MODEL || "gemini-flash-latest",
      configured: true,
      fallbackUsed: false,
    };
  }
}

export class FutureClaudeProvider implements IAIProvider {
  static isConfigured(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  }

  getProviderName(): string {
    return `Anthropic Claude (${process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest"})`;
  }

  getSuggestedPrompts(): string[] {
    return [
      "Review my microservice architecture for single points of failure",
      "Refactor TypeScript async logic to avoid N+1 database queries",
    ];
  }

  async sendMessage(
    prompt: string,
    context?: AIContext,
    onThinkingStage?: (stage: string) => void
  ): Promise<AIMessagePayload> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not configured.");
    }

    onThinkingStage?.("Routing request to Anthropic Claude...");
    const model = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest";

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        system: buildSystemPrompt(context),
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      throw new Error(`Anthropic API error (${res.status})`);
    }

    const payload = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = payload?.content?.find((c) => c?.type === "text")?.text?.trim();
    if (!text) {
      throw new Error("Empty response from Anthropic Claude API");
    }

    return {
      id: `ai-ant-${Date.now()}`,
      sender: "ai",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      suggestedFollowUps: this.getSuggestedPrompts(),
    };
  }

  async reviewCode(code: string, language: string): Promise<StructuredCodeReviewResult> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured.");
    const model = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest";

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        system:
          'You are an expert code reviewer. Respond ONLY with valid JSON: {"summary": string, "findings": [{"category": "Security"|"Performance"|"Correctness"|"Style", "severity": "critical"|"warning"|"info", "message": string}], "suggestions": string[]}.',
        messages: [{ role: "user", content: `Review ${language} snippet:\n\`\`\`${language}\n${code}\n\`\`\`` }],
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) throw new Error(`Anthropic review API error (${res.status})`);
    const payload = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = payload?.content?.find((c) => c?.type === "text")?.text;
    if (!text) throw new Error("Empty code review from Anthropic");
    return parseJsonReview(text, model);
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
    "Configure OPENAI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or ANTHROPIC_API_KEY in .env for deep LLM AST review."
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
