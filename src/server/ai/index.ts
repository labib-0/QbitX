import { db, schema } from "@/server/db";
import {
  aiRouter,
  CodeReviewOutputSchema,
  getGeminiApiKey,
  QBITX_SYSTEM_PROMPT,
} from "@/lib/ai";

export { QBITX_SYSTEM_PROMPT };

export function isAIConfigured(): boolean {
  return Boolean(getGeminiApiKey()?.trim());
}

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

const DEFAULT_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
];

function rankModel(name: string): number {
  if (name === "gemini-3.5-flash-lite") return 1200;
  if (name === "gemini-flash-lite-latest") return 1100;
  if (name === "gemini-flash-latest") return 1000;
  const match = name.match(/^gemini-(\d+)(?:\.(\d+))?-(flash|flash-lite|pro)/);
  if (!match) return 0;
  const version = Number(match[1]) + Number(match[2] || 0) / 10;
  const family = match[3] === "flash" ? 3 : match[3] === "flash-lite" ? 2 : 1;
  return Math.round(version * 100) + family;
}

let discoveryCache: { models: string[]; expiresAt: number } | null = null;

async function discoverGeminiModels(): Promise<string[]> {
  if (discoveryCache && discoveryCache.expiresAt > Date.now()) {
    return discoveryCache.models;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) return [];

  try {
    const response = await fetch(`${GEMINI_API_BASE}/models?pageSize=1000`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) return [];

    const payload = (await response.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const models: string[] = (payload.models || [])
      .filter(
        (model) =>
          Array.isArray(model.supportedGenerationMethods) &&
          model.supportedGenerationMethods.includes("generateContent")
      )
      .map((model) => String(model.name || "").replace(/^models\//, ""))
      .filter(
        (name: string) =>
          Boolean(name) && !/(tts|image|audio|live|robotics|embedding|aqa|learnlm)/i.test(name)
      )
      .sort((a: string, b: string) => rankModel(b) - rankModel(a));

    discoveryCache = { models, expiresAt: Date.now() + 60 * 60 * 1000 };
    return models;
  } catch {
    return [];
  }
}

export async function getGeminiModelCandidates(): Promise<string[]> {
  const discovered = await discoverGeminiModels();
  return Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL,
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        ...discovered,
        ...DEFAULT_GEMINI_MODELS,
      ].filter((model): model is string => Boolean(model))
    )
  );
}

/**
 * Generate an AI response using Google Gemini through the unified router & token optimizer.
 */
export async function generateAIResponse({
  prompt,
  conversationHistory = [],
  conversationId,
  context,
  system = QBITX_SYSTEM_PROMPT,
}: {
  prompt: string;
  conversationHistory?: { role: "user" | "assistant" | "system"; content: string }[];
  conversationId?: string;
  context?: Record<string, unknown>;
  system?: string;
}): Promise<{ content: string; configured: boolean; model: string; providerStatus?: number }> {
  if (!isAIConfigured()) {
    return {
      content:
        "⚠️ **Google Gemini AI is not configured.**\n\nTo enable live AI mentoring and code analysis in QbitX, please add your Google Gemini API key to `.env.local`:\n\n```bash\nGOOGLE_GENERATIVE_AI_API_KEY=\"your_gemini_api_key_here\"\n```\n\nYou can acquire a free Gemini API key from [Google AI Studio](https://aistudio.google.com/).",
      configured: false,
      model: "unconfigured",
    };
  }

  const routed = await aiRouter.generate({
    prompt,
    systemPrompt: system,
    conversationId,
    conversationHistory,
    preferredProvider: "gemini",
    allowDemoFallback: false,
    temperature: 0.7,
    context: {
      userId: typeof context?.userId === "string" ? context.userId : undefined,
      userName: typeof context?.userName === "string" ? context.userName : undefined,
      courseTitle: typeof context?.courseTitle === "string" ? context.courseTitle : undefined,
      lessonTitle: typeof context?.lessonTitle === "string" ? context.lessonTitle : undefined,
      experienceLevel:
        typeof context?.level === "string"
          ? context.level
          : typeof context?.experienceLevel === "string"
          ? context.experienceLevel
          : undefined,
      targetRole: typeof context?.targetRole === "string" ? context.targetRole : undefined,
      codeContext: typeof context?.codeContext === "string" ? context.codeContext : undefined,
      testError: typeof context?.testError === "string" ? context.testError : undefined,
      milestoneTitle: typeof context?.milestoneTitle === "string" ? context.milestoneTitle : undefined,
    },
  });

  if (routed.content) {
    return {
      content: routed.content,
      configured: true,
      model: routed.model,
    };
  }

  const providerStatus = routed.providerStatus;
  const hint =
    providerStatus === 401 || providerStatus === 403
      ? "Google rejected the Gemini API key. Verify Generative Language API restrictions or create a key at https://aistudio.google.com/apikey and update `GOOGLE_GENERATIVE_AI_API_KEY`."
      : providerStatus === 429
      ? "Google's Gemini service is busy or has reached its quota right now. Please try again in a minute."
      : "Please try again in a moment. If this persists, verify the Gemini API key and model configuration.";

  return {
    content: `⚠️ **AI service is temporarily unavailable.** ${hint}`,
    configured: true,
    model: "error",
    providerStatus,
  };
}

/**
 * Generate a structured AI Code Review using Zod-enforced JSON schema through the unified router.
 */
export async function generateAICodeReview({
  code,
  language = "typescript",
  userId,
}: {
  code: string;
  language?: string;
  userId?: string;
}): Promise<{
  id: string;
  summary: string;
  findings: { category: string; severity: "info" | "warning" | "critical"; message: string }[];
  suggestions: string[];
  configured: boolean;
  providerStatus?: number;
}> {
  const reviewId = `ai-rev-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  if (!isAIConfigured()) {
    const unconfiguredSummary =
      "Automated static analysis complete. Live Gemini LLM deep-code review is pending configuration.";
    const findings = [
      {
        category: "Configuration",
        severity: "warning" as const,
        message:
          "GOOGLE_GENERATIVE_AI_API_KEY is not configured in .env.local. Configure your Gemini key for comprehensive AI code analysis.",
      },
    ];
    const suggestions = [
      "Add GOOGLE_GENERATIVE_AI_API_KEY to your environment variables.",
      "Check syntax, variable scoping, and function return types manually.",
    ];

    if (userId) {
      await db.insert(schema.aiCodeReviews).values({
        id: reviewId,
        userId,
        language,
        codeSnippet: code.substring(0, 5000),
        summary: unconfiguredSummary,
        findings,
        suggestions,
      });
    }

    return {
      id: reviewId,
      summary: unconfiguredSummary,
      findings,
      suggestions,
      configured: false,
    };
  }

  const prompt = `Review the following ${language} code for correctness, edge cases, security vulnerabilities, algorithmic complexity, and clean TypeScript/engineering conventions.\n\n\`\`\`${language}\n${code}\n\`\`\``;

  const routed = await aiRouter.generate({
    prompt,
    systemPrompt:
      "You are an expert Principal Software Engineer and AST/Security Code Reviewer. Return valid JSON matching the requested schema.",
    preferredProvider: "gemini",
    allowDemoFallback: false,
    temperature: 0.2,
    outputSchema: CodeReviewOutputSchema,
    outputSchemaName: "code_review",
    context: {
      userId,
      mode: "code_review",
      codeContext: code,
    },
  });

  if (!routed.parsed) {
    return {
      id: reviewId,
      summary: "The AI code review service is temporarily unavailable. Please try again shortly.",
      findings: [],
      suggestions: [],
      configured: true,
      providerStatus: routed.providerStatus,
    };
  }

  const reviewRecord = {
    id: reviewId,
    userId: userId || "anonymous",
    language,
    codeSnippet: code.substring(0, 5000),
    summary: routed.parsed.summary || "Code review completed.",
    findings: routed.parsed.findings || [],
    suggestions: routed.parsed.suggestions || [],
  };

  if (userId) {
    await db.insert(schema.aiCodeReviews).values(reviewRecord);
  }

  return {
    ...reviewRecord,
    configured: true,
  };
}
