import type { AIRouteContext, LLMProviderId, PromptComplexity } from "../types";

export const DEFAULT_OLLAMA_MODELS = ["qwen3.5:4b", "deepseek-r1", "deepseek-coder", "llama3.2"] as const;

export interface ComplexityClassification {
  complexity: PromptComplexity;
  taskType: "quick_hint" | "code_debugging" | "architecture_review" | "structured_eval" | "general_tutor";
  reason: string;
}

const COMPLEX_KEYWORD_RE =
  /\b(debug|fix|stack trace|error|exception|architecture|refactor|optimi[sz]e|concurrency|deadlock|race condition|distributed|sql|migration|index|security|vulnerability|audit|system design|capstone)\b/i;

export function classifyPromptComplexity(params: {
  prompt: string;
  context?: AIRouteContext;
  contextChunkCount?: number;
  historyTurns?: number;
  hasStructuredSchema?: boolean;
}): ComplexityClassification {
  const mode = params.context?.mode;
  const codeLen = (params.context?.codeContext || "").trim().length;
  const hasError = Boolean(params.context?.testError?.trim());
  const promptTrimmed = params.prompt.trim();

  if (mode === "code_review" || codeLen > 240 || hasError) {
    return {
      complexity: "complex",
      taskType: mode === "code_review" ? "architecture_review" : "code_debugging",
      reason: hasError
        ? "Debugging with live stack/test error signal"
        : codeLen > 240
        ? "Multi-line code inspection requires reasoning model"
        : "Structured code review mode",
    };
  }

  if (
    promptTrimmed.length > 260 ||
    COMPLEX_KEYWORD_RE.test(promptTrimmed) ||
    (params.contextChunkCount ?? 0) >= 3 ||
    (params.historyTurns ?? 0) >= 8 ||
    params.hasStructuredSchema
  ) {
    return {
      complexity: "complex",
      taskType: params.hasStructuredSchema ? "structured_eval" : "general_tutor",
      reason: "Multi-factor prompt / deep technical reasoning",
    };
  }

  return {
    complexity: "simple",
    taskType: "quick_hint",
    reason: "Short conceptual or formatting query routed to fast economical model",
  };
}

export function selectModelForProvider(
  provider: LLMProviderId,
  complexity: PromptComplexity,
  explicitModel?: string
): string {
  if (explicitModel && explicitModel.trim()) {
    return explicitModel.trim();
  }

  switch (provider) {
    case "gemini":
      if (process.env.GEMINI_MODEL && complexity === "complex") {
        return process.env.GEMINI_MODEL;
      }
      return complexity === "simple"
        ? process.env.GEMINI_SIMPLE_MODEL || "gemini-3.5-flash-lite"
        : process.env.GEMINI_COMPLEX_MODEL || "gemini-3.5-flash-lite";

    case "claude":
      return complexity === "simple"
        ? process.env.ANTHROPIC_SIMPLE_MODEL || "claude-3-5-haiku-latest"
        : process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest";

    case "openai":
      return complexity === "simple"
        ? process.env.OPENAI_SIMPLE_MODEL || "gpt-4o-mini"
        : process.env.OPENAI_MODEL || "gpt-4o";

    case "deepseek":
      return complexity === "simple"
        ? process.env.DEEPSEEK_SIMPLE_MODEL || "deepseek-chat"
        : process.env.DEEPSEEK_COMPLEX_MODEL || "deepseek-reasoner";

    case "kimi":
      return complexity === "simple"
        ? process.env.KIMI_SIMPLE_MODEL || "moonshot-v1-8k"
        : process.env.KIMI_COMPLEX_MODEL || "moonshot-v1-32k";

    case "ollama":
      return complexity === "simple"
        ? process.env.OLLAMA_SIMPLE_MODEL || "qwen3.5:4b"
        : process.env.OLLAMA_COMPLEX_MODEL || "deepseek-r1";

    case "demo":
    default:
      return "demo-pedagogical-fallback";
  }
}
