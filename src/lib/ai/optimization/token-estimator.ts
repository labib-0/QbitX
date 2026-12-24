import type { LLMProviderId, RouterChatMessage } from "../types";

interface ModelPricingPerMillion {
  inputUsd: number;
  outputUsd: number;
  cachedInputUsd: number;
}

const PRICING_TABLE: Record<string, ModelPricingPerMillion> = {
  // Gemini (3.5/3.8/4.x defaults — retired 2.5 defaults removed)
  "gemini-3.5-flash-lite": { inputUsd: 0.1, outputUsd: 0.4, cachedInputUsd: 0.025 },
  "gemini-3.8-flash": { inputUsd: 0.3, outputUsd: 2.5, cachedInputUsd: 0.075 },
  "gemini-4-hydrogen": { inputUsd: 1.25, outputUsd: 10.0, cachedInputUsd: 0.3125 },
  "gemini-flash-lite-latest": { inputUsd: 0.1, outputUsd: 0.4, cachedInputUsd: 0.025 },
  "gemini-flash-latest": { inputUsd: 0.3, outputUsd: 2.5, cachedInputUsd: 0.075 },
  // Claude
  "claude-3-5-haiku-latest": { inputUsd: 0.8, outputUsd: 4.0, cachedInputUsd: 0.08 },
  "claude-3-5-sonnet-latest": { inputUsd: 3.0, outputUsd: 15.0, cachedInputUsd: 0.3 },
  // OpenAI
  "gpt-4o-mini": { inputUsd: 0.15, outputUsd: 0.6, cachedInputUsd: 0.075 },
  "gpt-4o": { inputUsd: 2.5, outputUsd: 10.0, cachedInputUsd: 1.25 },
  // DeepSeek
  "deepseek-chat": { inputUsd: 0.27, outputUsd: 1.1, cachedInputUsd: 0.07 },
  "deepseek-reasoner": { inputUsd: 0.55, outputUsd: 2.19, cachedInputUsd: 0.14 },
  // Kimi / Moonshot
  "moonshot-v1-8k": { inputUsd: 1.6, outputUsd: 1.6, cachedInputUsd: 0.8 },
  "moonshot-v1-32k": { inputUsd: 3.3, outputUsd: 3.3, cachedInputUsd: 1.65 },
};

/**
 * Estimate token count cleanly (~3.6 chars/token + whitespace adjustments)
 * without requiring heavy native WASM tokenizers in serverless bundles.
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const charEstimate = Math.ceil(trimmed.length / 3.6);
  const wordCount = trimmed.split(/\s+/).length;
  return Math.max(charEstimate, Math.ceil(wordCount * 1.28));
}

export function estimateMessagesTokens(messages: RouterChatMessage[]): number {
  let total = 0;
  for (const m of messages) {
    total += 4 + estimateTokens(m.content);
  }
  return total;
}

export function estimateCostUsd(params: {
  provider: LLMProviderId;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
}): number {
  if (params.provider === "ollama" || params.provider === "demo") {
    return 0;
  }

  const normalizedModel = params.model.toLowerCase();
  const matchedKey = Object.keys(PRICING_TABLE).find((k) => normalizedModel.includes(k));
  const rate = matchedKey
    ? PRICING_TABLE[matchedKey]
    : { inputUsd: 0.5, outputUsd: 1.5, cachedInputUsd: 0.125 };

  const cached = Math.min(params.inputTokens, Math.max(0, params.cachedTokens || 0));
  const uncachedInput = Math.max(0, params.inputTokens - cached);

  const cost =
    (uncachedInput / 1_000_000) * rate.inputUsd +
    (cached / 1_000_000) * rate.cachedInputUsd +
    (Math.max(0, params.outputTokens) / 1_000_000) * rate.outputUsd;

  return Number(cost.toFixed(6));
}
