export type ChunkStrategy = "fixed" | "semantic";
export type RetrievalMode = "naive" | "hybrid";
export type EmbeddingProviderName = "gemini" | "openai" | "ollama" | "lexical-hash";

export interface ChunkingOptions {
  strategy?: ChunkStrategy;
  /** Target tokens per chunk for fixed-size chunking (default 160). */
  chunkSizeTokens?: number;
  /** Token overlap between adjacent fixed chunks (default 32). */
  overlapTokens?: number;
  /** Max tokens per semantic chunk before hard boundary break (default 240). */
  maxSemanticTokens?: number;
  /** Minimum tokens before allowing a semantic topic-shift split (default 45). */
  minSemanticTokens?: number;
  /** Cosine similarity drop threshold for semantic topic shift (default 0.42). */
  similarityThreshold?: number;
}

export interface DocumentChunkPiece {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  strategy: ChunkStrategy;
  heading?: string;
  similarityToPrev?: number;
}

export interface RAGIngestDocumentInput {
  sourceType: "course" | "lesson" | "article" | "manual" | "documentation";
  sourceId: string;
  courseId?: string | null;
  lessonId?: string | null;
  title: string;
  sourceUrl?: string | null;
  content: string;
  chunkStrategy?: ChunkStrategy;
  chunkingOptions?: ChunkingOptions;
  metadata?: Record<string, unknown>;
  force?: boolean;
  preferredEmbeddingProvider?: EmbeddingProviderName | "auto";
}

export interface RAGIngestResult {
  documentId: string;
  sourceType: string;
  sourceId: string;
  title: string;
  chunkStrategy: ChunkStrategy;
  chunkCount: number;
  embeddingProvider: EmbeddingProviderName;
  skippedUnchanged: boolean;
  pgvectorPopulated: boolean;
}

export interface RAGSearchOptions {
  mode?: RetrievalMode;
  topK?: number;
  courseId?: string;
  lessonId?: string;
  sourceType?: RAGIngestDocumentInput["sourceType"];
  chunkStrategy?: ChunkStrategy;
  dedupThreshold?: number;
  rrfK?: number;
  vectorWeight?: number;
  ftsWeight?: number;
  preferredEmbeddingProvider?: EmbeddingProviderName | "auto";
}

export interface RetrievedRAGChunk {
  citationIndex: number;
  chunkId: string;
  documentId: string;
  chunkIndex: number;
  chunkStrategy: ChunkStrategy;
  title: string;
  sourceType: string;
  sourceId: string;
  sourceUrl: string | null;
  courseId: string | null;
  lessonId: string | null;
  content: string;
  snippet: string;
  tokenCount: number;
  vectorScore: number;
  ftsScore: number;
  rrfScore: number;
  score: number;
  embedding?: number[];
  metadata?: Record<string, unknown> | null;
}

export interface RAGSearchResult {
  query: string;
  mode: RetrievalMode;
  chunks: RetrievedRAGChunk[];
  citations: Array<{
    citationIndex: number;
    label: string;
    title: string;
    sourceType: string;
    sourceId: string;
    sourceUrl: string | null;
    score: number;
  }>;
  dedupedCount: number;
  vectorBackend: "pgvector_hnsw" | "jsonb_cosine";
  ftsBackend: "postgres_tsvector_gin" | "none";
  embeddingProvider: EmbeddingProviderName;
  candidateCount: number;
  latencyMs: number;
}
