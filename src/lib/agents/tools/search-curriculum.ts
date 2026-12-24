import type { ContextChunkInput } from "@/lib/ai/types";
import { retrieveHybrid } from "@/lib/rag";
import type { AgentCitation } from "../state";

export interface SearchCurriculumResult {
  contextChunks: ContextChunkInput[];
  citations: AgentCitation[];
  dedupedCount: number;
}

export async function searchCurriculum(
  query: string,
  options?: {
    courseId?: string;
    topK?: number;
  }
): Promise<SearchCurriculumResult> {
  try {
    const rag = await retrieveHybrid(query, {
      topK: options?.topK ?? 4,
      courseId: options?.courseId || undefined,
      dedupThreshold: 0.92,
    });

    const contextChunks: ContextChunkInput[] = rag.chunks.map((chunk) => ({
      id: chunk.chunkId,
      title: chunk.title,
      source: chunk.sourceUrl || chunk.sourceId,
      content: chunk.content,
      embedding: chunk.embedding,
      score: chunk.score,
    }));

    return {
      contextChunks,
      citations: rag.citations,
      dedupedCount: rag.dedupedCount,
    };
  } catch {
    return {
      contextChunks: [],
      citations: [],
      dedupedCount: 0,
    };
  }
}
