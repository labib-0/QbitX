import crypto from "node:crypto";
import type { GoogleGenAI } from "@google/genai";
import { estimateTokens } from "./token-estimator";

export interface OrderedGeminiPrompts {
  staticPrefix: string;
  dynamicTail: string;
  staticTokens: number;
}

export interface GeminiCacheLookupResult {
  mode: "explicit" | "implicit_prefix_only";
  cachedContentName?: string;
  estimatedStaticTokens: number;
  cacheKey: string;
  createdNewCache: boolean;
}

interface CacheRegistryEntry {
  cacheName: string;
  model: string;
  expiresAtMs: number;
  estimatedTokens: number;
}

const DEFAULT_MIN_EXPLICIT_CACHE_TOKENS = Number(
  process.env.GEMINI_EXPLICIT_CACHE_MIN_TOKENS || "1024"
);
const DEFAULT_CACHE_TTL_SECONDS = Number(
  process.env.GEMINI_EXPLICIT_CACHE_TTL_SECONDS || "1800"
);

/**
 * Deterministic static-prefix ordering ensures volatile per-turn context appears strictly
 * AFTER immutable system/curriculum instructions so Gemini implicit caching hits reliably.
 */
export function buildOrderedGeminiPrompts(params: {
  staticSystemPrompt: string;
  staticCurriculumContext?: string;
  rollingSummary?: string;
  dynamicContext?: string;
}): OrderedGeminiPrompts {
  const staticParts = [
    params.staticSystemPrompt.trim(),
    params.staticCurriculumContext ? `### Curriculum Knowledge Base\n${params.staticCurriculumContext.trim()}` : "",
  ].filter(Boolean);

  const dynamicParts = [
    params.rollingSummary ? `### Earlier Session Summary\n${params.rollingSummary.trim()}` : "",
    params.dynamicContext ? `### Active Student Context\n${params.dynamicContext.trim()}` : "",
  ].filter(Boolean);

  const staticPrefix = staticParts.join("\n\n");
  const dynamicTail = dynamicParts.join("\n\n");

  return {
    staticPrefix,
    dynamicTail,
    staticTokens: estimateTokens(staticPrefix),
  };
}

export class GeminiContextCacheRegistry {
  private readonly entries = new Map<string, CacheRegistryEntry>();
  private hits = 0;
  private misses = 0;

  computeCacheKey(model: string, staticPrefix: string): string {
    return crypto.createHash("sha256").update(`${model}::${staticPrefix}`).digest("hex").slice(0, 32);
  }

  getStats() {
    return {
      activeEntries: this.entries.size,
      hits: this.hits,
      misses: this.misses,
    };
  }

  clear(): void {
    this.entries.clear();
    this.hits = 0;
    this.misses = 0;
  }

  async prepareContextCache(params: {
    aiClient: GoogleGenAI;
    model: string;
    staticPrefix: string;
    minTokens?: number;
    ttlSeconds?: number;
  }): Promise<GeminiCacheLookupResult> {
    const estimatedStaticTokens = estimateTokens(params.staticPrefix);
    const minFloor = params.minTokens ?? DEFAULT_MIN_EXPLICIT_CACHE_TOKENS;
    const cacheKey = this.computeCacheKey(params.model, params.staticPrefix);

    if (estimatedStaticTokens < minFloor || !params.staticPrefix.trim()) {
      return {
        mode: "implicit_prefix_only",
        estimatedStaticTokens,
        cacheKey,
        createdNewCache: false,
      };
    }

    const now = Date.now();
    const existing = this.entries.get(cacheKey);
    if (existing && existing.expiresAtMs > now + 15_000) {
      this.hits += 1;
      return {
        mode: "explicit",
        cachedContentName: existing.cacheName,
        estimatedStaticTokens: existing.estimatedTokens,
        cacheKey,
        createdNewCache: false,
      };
    }

    this.misses += 1;
    const ttlSeconds = Math.max(60, params.ttlSeconds ?? DEFAULT_CACHE_TTL_SECONDS);

    try {
      const created = await params.aiClient.caches.create({
        model: params.model,
        config: {
          displayName: `qbitx-ctx-${cacheKey.slice(0, 12)}`,
          systemInstruction: params.staticPrefix,
          ttl: `${ttlSeconds}s`,
        },
      });

      if (created?.name) {
        this.entries.set(cacheKey, {
          cacheName: created.name,
          model: params.model,
          expiresAtMs: now + ttlSeconds * 1000,
          estimatedTokens: estimatedStaticTokens,
        });

        return {
          mode: "explicit",
          cachedContentName: created.name,
          estimatedStaticTokens,
          cacheKey,
          createdNewCache: true,
        };
      }
    } catch {
      // If Gemini API rejects below server-side token minimum or preview model cache unsupported,
      // safely fall back to deterministic implicit static-prefix ordering.
    }

    return {
      mode: "implicit_prefix_only",
      estimatedStaticTokens,
      cacheKey,
      createdNewCache: false,
    };
  }
}

export const geminiCacheRegistry = new GeminiContextCacheRegistry();
