import type { RouterChatMessage } from "../types";
import { estimateTokens } from "./token-estimator";

export interface SlidingWindowOptions {
  maxHistoryTokens?: number;
  minRecentTurns?: number;
}

export interface SlidingWindowResult {
  keptMessages: RouterChatMessage[];
  evictedMessages: RouterChatMessage[];
  keptTokens: number;
  evictedTokens: number;
}

const DEFAULT_MAX_HISTORY_TOKENS = 2400;
const DEFAULT_MIN_RECENT_TURNS = 4;

/**
 * Bound conversation history to a token budget while preserving the most recent
 * N messages verbatim so active multi-turn coherence never degrades unexpectedly.
 */
export function trimConversationWindow(
  history: RouterChatMessage[],
  options?: SlidingWindowOptions
): SlidingWindowResult {
  const maxTokens = Math.max(100, options?.maxHistoryTokens ?? DEFAULT_MAX_HISTORY_TOKENS);
  const minRecent = Math.max(1, options?.minRecentTurns ?? DEFAULT_MIN_RECENT_TURNS);

  const nonSystem = history.filter((m) => m.role !== "system" && m.content.trim().length > 0);
  if (nonSystem.length === 0) {
    return {
      keptMessages: [],
      evictedMessages: [],
      keptTokens: 0,
      evictedTokens: 0,
    };
  }

  let runningTokens = 0;
  let cutIndex = nonSystem.length;

  for (let i = nonSystem.length - 1; i >= 0; i -= 1) {
    const msgTokens = 4 + estimateTokens(nonSystem[i].content);
    const keptSoFar = nonSystem.length - i;

    if (runningTokens + msgTokens > maxTokens && keptSoFar > minRecent) {
      break;
    }

    runningTokens += msgTokens;
    cutIndex = i;
  }

  const evictedMessages = nonSystem.slice(0, cutIndex);
  const keptMessages = nonSystem.slice(cutIndex);
  const evictedTokens = evictedMessages.reduce((acc, m) => acc + 4 + estimateTokens(m.content), 0);

  return {
    keptMessages,
    evictedMessages,
    keptTokens: runningTokens,
    evictedTokens,
  };
}
