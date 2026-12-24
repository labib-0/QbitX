import type { ContextChunkInput } from "../types";

export interface DeduplicationResult<T extends ContextChunkInput> {
  uniqueChunks: T[];
  dedupedCount: number;
  removedIndices: number[];
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Compute deterministic normalized hashed token/trigram projection vector
 * so semantic dedup works reliably even when callers supply raw chunks without embeddings.
 */
export function computeTextHashEmbedding(text: string, dims = 64): number[] {
  const vec = new Array<number>(dims).fill(0);
  const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return vec;

  const words = normalized.split(" ");
  const features: string[] = [...words];
  for (let i = 0; i < words.length - 1; i += 1) {
    features.push(`${words[i]}_${words[i + 1]}`);
  }

  for (const feat of features) {
    let hash = 2166136261;
    for (let i = 0; i < feat.length; i += 1) {
      hash ^= feat.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const bucket = Math.abs(hash) % dims;
    const sign = (hash & 1) === 0 ? 1 : -1;
    vec[bucket] += sign;
  }

  let norm = 0;
  for (const val of vec) norm += val * val;
  if (norm === 0) return vec;
  const inv = 1 / Math.sqrt(norm);
  return vec.map((v) => v * inv);
}

/**
 * Deduplicate retrieved context chunks using cosine similarity threshold (default 0.92).
 * Retains earliest/highest-ranked entries and reports dropped count for usage telemetry.
 */
export function deduplicateContextChunks<T extends ContextChunkInput>(
  chunks: T[],
  similarityThreshold = 0.92
): DeduplicationResult<T> {
  if (chunks.length <= 1) {
    return { uniqueChunks: [...chunks], dedupedCount: 0, removedIndices: [] };
  }

  const kept: T[] = [];
  const keptEmbeddings: number[][] = [];
  const removedIndices: number[] = [];

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    const emb =
      Array.isArray(chunk.embedding) && chunk.embedding.length > 0
        ? chunk.embedding
        : computeTextHashEmbedding(chunk.content);

    let isDuplicate = false;
    for (let k = 0; k < keptEmbeddings.length; k += 1) {
      const targetEmb = keptEmbeddings[k];
      if (emb.length === targetEmb.length) {
        if (cosineSimilarity(emb, targetEmb) > similarityThreshold) {
          isDuplicate = true;
          break;
        }
      } else {
        const textSim = cosineSimilarity(
          computeTextHashEmbedding(chunk.content),
          computeTextHashEmbedding(kept[k].content)
        );
        if (textSim > similarityThreshold) {
          isDuplicate = true;
          break;
        }
      }
    }

    if (isDuplicate) {
      removedIndices.push(i);
    } else {
      kept.push(chunk);
      keptEmbeddings.push(emb);
    }
  }

  return {
    uniqueChunks: kept,
    dedupedCount: removedIndices.length,
    removedIndices,
  };
}
