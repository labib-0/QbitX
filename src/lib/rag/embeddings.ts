import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { isVercelRuntime } from "@/lib/config/runtime-profile";
import type { EmbeddingProviderName } from "./types";

export const RAG_EMBEDDING_DIM = 768;

function resolveGeminiKey(): string | undefined {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) return undefined;
  const trimmed = key.trim();
  if (!trimmed || /your-.*key|placeholder|replace-with/i.test(trimmed)) return undefined;
  return trimmed;
}

function resolveOpenAIKey(): string | undefined {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return undefined;
  const trimmed = key.trim();
  if (!trimmed || /your-.*key|placeholder/i.test(trimmed)) return undefined;
  return trimmed;
}

function resolveOllamaBaseUrl(): string | undefined {
  const raw = process.env.OLLAMA_BASE_URL?.trim();
  if (!raw) return undefined;
  if (isVercelRuntime() && /localhost|127\.0\.0\.1/i.test(raw)) return undefined;
  return raw.replace(/\/+$/, "");
}

/**
 * Resize/fold and L2-normalize an arbitrary-length vector to exact 768 dims so
 * pgvector vector(768) HNSW indexes and JSONB cosine search remain uniformly compatible.
 */
export function normalizeVectorTo768(input: number[]): number[] {
  const out = new Array<number>(RAG_EMBEDDING_DIM).fill(0);
  if (input.length === 0) return out;

  for (let i = 0; i < input.length; i += 1) {
    const val = Number.isFinite(input[i]) ? input[i] : 0;
    out[i % RAG_EMBEDDING_DIM] += val;
  }

  let normSq = 0;
  for (let i = 0; i < RAG_EMBEDDING_DIM; i += 1) {
    normSq += out[i] * out[i];
  }
  if (normSq === 0) return out;
  const invNorm = 1 / Math.sqrt(normSq);
  return out.map((v) => Number((v * invNorm).toFixed(7)));
}

function tokenizeNormalized(text: string): string[] {
  const expanded = text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_/.-]+/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!expanded) return [];
  return expanded.split(" ").filter((t) => t.length > 1);
}

function fnv1aHash(str: string, seed = 2166136261): number {
  let hash = seed;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministic 768-dim weighted unigram + bigram + char-trigram projection.
 * Used as a zero-network deterministic embedder when external embedding APIs
 * are offline/unconfigured (strictly tagged as "lexical-hash").
 */
export function computeDeterministic768Embedding(text: string): number[] {
  const vec = new Array<number>(RAG_EMBEDDING_DIM).fill(0);
  const tokens = tokenizeNormalized(text);
  if (tokens.length === 0) return vec;

  const projectFeature = (feat: string, weight: number) => {
    const h1 = fnv1aHash(feat, 2166136261);
    const h2 = fnv1aHash(feat, 16777619);
    const idx1 = h1 % RAG_EMBEDDING_DIM;
    const idx2 = h2 % RAG_EMBEDDING_DIM;
    const sign1 = (h1 & 1) === 0 ? 1 : -1;
    const sign2 = (h2 & 2) === 0 ? 1 : -1;
    vec[idx1] += sign1 * weight;
    vec[idx2] += sign2 * (weight * 0.5);
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    projectFeature(`u:${tok}`, 2.0);

    if (i < tokens.length - 1) {
      projectFeature(`b:${tok}_${tokens[i + 1]}`, 1.4);
    }

    if (tok.length >= 4) {
      for (let j = 0; j <= tok.length - 3; j += 1) {
        projectFeature(`c:${tok.slice(j, j + 3)}`, 0.45);
      }
    }
  }

  return normalizeVectorTo768(vec);
}

export function resolveActiveEmbeddingProvider(
  preferred: EmbeddingProviderName | "auto" = "auto"
): EmbeddingProviderName {
  if (preferred === "lexical-hash") return "lexical-hash";
  if (preferred === "gemini" && resolveGeminiKey()) return "gemini";
  if (preferred === "openai" && resolveOpenAIKey()) return "openai";
  if (preferred === "ollama" && resolveOllamaBaseUrl()) return "ollama";

  if (preferred === "auto") {
    if (resolveGeminiKey()) return "gemini";
    if (resolveOpenAIKey()) return "openai";
    if (resolveOllamaBaseUrl()) return "ollama";
  }

  return "lexical-hash";
}

export interface BatchEmbeddingResult {
  vectors: number[][];
  provider: EmbeddingProviderName;
  dim: number;
}

export async function embedTexts(
  texts: string[],
  options?: {
    taskType?: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
    preferredProvider?: EmbeddingProviderName | "auto";
  }
): Promise<BatchEmbeddingResult> {
  if (texts.length === 0) {
    return {
      vectors: [],
      provider: resolveActiveEmbeddingProvider(options?.preferredProvider),
      dim: RAG_EMBEDDING_DIM,
    };
  }

  const provider = resolveActiveEmbeddingProvider(options?.preferredProvider);
  const taskType = options?.taskType ?? "RETRIEVAL_DOCUMENT";

  if (provider === "gemini") {
    const apiKey = resolveGeminiKey();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
        const response = await ai.models.embedContent({
          model,
          contents: texts,
          config: {
            taskType,
            outputDimensionality: RAG_EMBEDDING_DIM,
          },
        });
        const vectors = (response.embeddings || []).map((emb) =>
          normalizeVectorTo768(emb.values || [])
        );
        if (vectors.length === texts.length && vectors.every((v) => v.length === RAG_EMBEDDING_DIM)) {
          return { vectors, provider: "gemini", dim: RAG_EMBEDDING_DIM };
        }
      } catch {
        // Fall through cleanly if Gemini quota/network errors occur
      }
    }
  }

  if (provider === "openai" || (options?.preferredProvider === "auto" && resolveOpenAIKey())) {
    const apiKey = resolveOpenAIKey();
    if (apiKey) {
      try {
        const client = new OpenAI({ apiKey, timeout: 15_000 });
        const res = await client.embeddings.create({
          model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
          input: texts,
          dimensions: RAG_EMBEDDING_DIM,
        });
        const vectors = res.data.map((item) => normalizeVectorTo768(item.embedding));
        if (vectors.length === texts.length) {
          return { vectors, provider: "openai", dim: RAG_EMBEDDING_DIM };
        }
      } catch {
        // Fall through cleanly
      }
    }
  }

  if (provider === "ollama" || (options?.preferredProvider === "auto" && resolveOllamaBaseUrl())) {
    const baseUrl = resolveOllamaBaseUrl();
    if (baseUrl) {
      try {
        const model = process.env.OLLAMA_EMBEDDING_MODEL || "nomic-embed-text";
        const vectors: number[][] = [];
        for (const text of texts) {
          const res = await fetch(`${baseUrl}/api/embeddings`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model, prompt: text }),
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) throw new Error(`Ollama embeddings HTTP ${res.status}`);
          const data = (await res.json()) as { embedding?: number[] };
          if (!Array.isArray(data.embedding)) throw new Error("Missing Ollama embedding vector");
          vectors.push(normalizeVectorTo768(data.embedding));
        }
        if (vectors.length === texts.length) {
          return { vectors, provider: "ollama", dim: RAG_EMBEDDING_DIM };
        }
      } catch {
        // Fall through cleanly to deterministic hash projection
      }
    }
  }

  return {
    vectors: texts.map((t) => computeDeterministic768Embedding(t)),
    provider: "lexical-hash",
    dim: RAG_EMBEDDING_DIM,
  };
}

export async function embedText(
  text: string,
  options?: {
    taskType?: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
    preferredProvider?: EmbeddingProviderName | "auto";
  }
): Promise<{ vector: number[]; provider: EmbeddingProviderName; dim: number }> {
  const res = await embedTexts([text], options);
  return {
    vector: res.vectors[0] || computeDeterministic768Embedding(text),
    provider: res.provider,
    dim: res.dim,
  };
}
