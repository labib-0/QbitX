import { and, eq, sql } from "drizzle-orm";
import { cosineSimilarity, deduplicateContextChunks } from "@/lib/ai/optimization/chunk-dedup";
import { db, schema } from "@/server/db";
import { embedText } from "./embeddings";
import { hasPgVectorEmbeddingColumn } from "./ingest";
import type {
  ChunkStrategy,
  EmbeddingProviderName,
  RAGSearchOptions,
  RAGSearchResult,
  RetrievedRAGChunk,
} from "./types";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does",
  "for", "from", "how", "in", "into", "is", "it", "of", "on", "or",
  "that", "the", "this", "to", "what", "when", "where", "which", "why", "with",
]);

function buildOrTsQueryText(query: string): string {
  const terms = query
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
    .slice(0, 12);

  if (terms.length === 0) return "";
  return Array.from(new Set(terms)).join(" | ");
}

function buildSnippet(content: string, maxLen = 220): string {
  const clean = content.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trim()}...`;
}

async function detectIndexedEmbeddingProvider(): Promise<EmbeddingProviderName | null> {
  try {
    const row = await db
      .select({ embeddingProvider: schema.ragChunks.embeddingProvider })
      .from(schema.ragChunks)
      .limit(1);
    const val = row[0]?.embeddingProvider;
    if (val === "gemini" || val === "openai" || val === "ollama" || val === "lexical-hash") {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

interface CandidateChunkRow {
  chunkId: string;
  documentId: string;
  chunkIndex: number;
  chunkStrategy: ChunkStrategy;
  content: string;
  tokenCount: number;
  embeddingJson: number[];
  embeddingProvider: string;
  metadata: Record<string, unknown> | null;
  title: string;
  sourceType: string;
  sourceId: string;
  sourceUrl: string | null;
  courseId: string | null;
  lessonId: string | null;
}

export async function retrieveRAG(
  query: string,
  options: RAGSearchOptions = {}
): Promise<RAGSearchResult> {
  const startedAt = performance.now();
  const trimmedQuery = query.trim();
  const mode = options.mode ?? "hybrid";
  const topK = Math.max(1, Math.min(20, options.topK ?? 5));
  const rrfK = Math.max(1, options.rrfK ?? 60);
  const vectorWeight = options.vectorWeight ?? 1.0;
  const ftsWeight = options.ftsWeight ?? 1.0;
  const dedupThreshold = options.dedupThreshold ?? 0.92;

  if (!trimmedQuery) {
    return {
      query: trimmedQuery,
      mode,
      chunks: [],
      citations: [],
      dedupedCount: 0,
      vectorBackend: (await hasPgVectorEmbeddingColumn()) ? "pgvector_hnsw" : "jsonb_cosine",
      ftsBackend: mode === "hybrid" ? "postgres_tsvector_gin" : "none",
      embeddingProvider: "lexical-hash",
      candidateCount: 0,
      latencyMs: 0,
    };
  }

  // Keep query vector compatible with the indexed embedding space when not explicitly forced
  const indexedProvider = await detectIndexedEmbeddingProvider();
  const queryEmbed = await embedText(trimmedQuery, {
    taskType: "RETRIEVAL_QUERY",
    preferredProvider:
      options.preferredEmbeddingProvider && options.preferredEmbeddingProvider !== "auto"
        ? options.preferredEmbeddingProvider
        : indexedProvider || "auto",
  });

  const pgvectorAvailable = await hasPgVectorEmbeddingColumn();
  const vectorBackend = pgvectorAvailable ? "pgvector_hnsw" : "jsonb_cosine";

  // Build scope filters cleanly
  const conditions = [];
  if (options.courseId) {
    conditions.push(eq(schema.ragDocuments.courseId, options.courseId));
  }
  if (options.lessonId) {
    conditions.push(eq(schema.ragDocuments.lessonId, options.lessonId));
  }
  if (options.sourceType) {
    conditions.push(eq(schema.ragDocuments.sourceType, options.sourceType));
  }
  if (options.chunkStrategy) {
    conditions.push(eq(schema.ragChunks.chunkStrategy, options.chunkStrategy));
  }

  const candidatePoolLimit = Math.max(15, topK * 4);
  const vectorScores = new Map<string, number>();
  const ftsScores = new Map<string, number>();
  const rowMap = new Map<string, CandidateChunkRow>();

  // 1. Vector Similarity Path (Native pgvector HNSW when available, else JSONB cosine)
  let usedNativePgVector = false;
  if (pgvectorAvailable && queryEmbed.vector.length === 768) {
    try {
      const vecLiteral = `[${queryEmbed.vector.join(",")}]`;
      const scopeSql = sql.join(
        [
          sql`c."embedding" IS NOT NULL`,
          ...(options.courseId ? [sql`d."course_id" = ${options.courseId}`] : []),
          ...(options.lessonId ? [sql`d."lesson_id" = ${options.lessonId}`] : []),
          ...(options.sourceType ? [sql`d."source_type" = ${options.sourceType}`] : []),
          ...(options.chunkStrategy ? [sql`c."chunk_strategy" = ${options.chunkStrategy}`] : []),
        ],
        sql` AND `
      );

      const pgvRes = (await db.execute(sql`
        SELECT
          c."id" AS chunk_id,
          c."document_id" AS document_id,
          c."chunk_index" AS chunk_index,
          c."chunk_strategy" AS chunk_strategy,
          c."content" AS content,
          c."token_count" AS token_count,
          c."embedding_json" AS embedding_json,
          c."embedding_provider" AS embedding_provider,
          c."metadata" AS metadata,
          d."title" AS title,
          d."source_type" AS source_type,
          d."source_id" AS source_id,
          d."source_url" AS source_url,
          d."course_id" AS course_id,
          d."lesson_id" AS lesson_id,
          (1 - (c."embedding" <=> ${vecLiteral}::vector))::float8 AS vector_score
        FROM "rag_chunks" c
        INNER JOIN "rag_documents" d ON d."id" = c."document_id"
        WHERE ${scopeSql}
        ORDER BY c."embedding" <=> ${vecLiteral}::vector ASC
        LIMIT ${candidatePoolLimit}
      `)) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;

      const pgvRows = Array.isArray(pgvRes) ? pgvRes : pgvRes.rows || [];
      if (pgvRows.length > 0) {
        usedNativePgVector = true;
        for (const r of pgvRows) {
          const cid = String(r.chunk_id);
          vectorScores.set(cid, Number(r.vector_score || 0));
          rowMap.set(cid, {
            chunkId: cid,
            documentId: String(r.document_id),
            chunkIndex: Number(r.chunk_index || 0),
            chunkStrategy: (r.chunk_strategy === "fixed" ? "fixed" : "semantic") as ChunkStrategy,
            content: String(r.content || ""),
            tokenCount: Number(r.token_count || 0),
            embeddingJson: Array.isArray(r.embedding_json) ? (r.embedding_json as number[]) : [],
            embeddingProvider: String(r.embedding_provider || "lexical-hash"),
            metadata: (r.metadata as Record<string, unknown> | null) ?? null,
            title: String(r.title || ""),
            sourceType: String(r.source_type || ""),
            sourceId: String(r.source_id || ""),
            sourceUrl: r.source_url ? String(r.source_url) : null,
            courseId: r.course_id ? String(r.course_id) : null,
            lessonId: r.lesson_id ? String(r.lesson_id) : null,
          });
        }
      }
    } catch {
      usedNativePgVector = false;
    }
  }

  if (!usedNativePgVector) {
    const baseQuery = db
      .select({
        chunkId: schema.ragChunks.id,
        documentId: schema.ragChunks.documentId,
        chunkIndex: schema.ragChunks.chunkIndex,
        chunkStrategy: schema.ragChunks.chunkStrategy,
        content: schema.ragChunks.content,
        tokenCount: schema.ragChunks.tokenCount,
        embeddingJson: schema.ragChunks.embeddingJson,
        embeddingProvider: schema.ragChunks.embeddingProvider,
        metadata: schema.ragChunks.metadata,
        title: schema.ragDocuments.title,
        sourceType: schema.ragDocuments.sourceType,
        sourceId: schema.ragDocuments.sourceId,
        sourceUrl: schema.ragDocuments.sourceUrl,
        courseId: schema.ragDocuments.courseId,
        lessonId: schema.ragDocuments.lessonId,
      })
      .from(schema.ragChunks)
      .innerJoin(
        schema.ragDocuments,
        eq(schema.ragChunks.documentId, schema.ragDocuments.id)
      );

    const rows =
      conditions.length > 0
        ? await baseQuery.where(and(...conditions))
        : await baseQuery;

    for (const r of rows) {
      const sim = cosineSimilarity(queryEmbed.vector, r.embeddingJson || []);
      vectorScores.set(r.chunkId, sim);
      rowMap.set(r.chunkId, {
        ...r,
        chunkStrategy: r.chunkStrategy === "fixed" ? "fixed" : "semantic",
      });
    }
  }

  // 2. PostgreSQL Full-Text Search Path (`tsvector` + GIN + `ts_rank_cd`) for Hybrid Mode
  if (mode === "hybrid") {
    const orQueryText = buildOrTsQueryText(trimmedQuery);
    const scopeParts = [
      ...(options.courseId ? [sql`d."course_id" = ${options.courseId}`] : []),
      ...(options.lessonId ? [sql`d."lesson_id" = ${options.lessonId}`] : []),
      ...(options.sourceType ? [sql`d."source_type" = ${options.sourceType}`] : []),
      ...(options.chunkStrategy ? [sql`c."chunk_strategy" = ${options.chunkStrategy}`] : []),
    ];

    const matchCondition = orQueryText
      ? sql`(
          c."search_vector" @@ websearch_to_tsquery('english', ${trimmedQuery})
          OR c."search_vector" @@ to_tsquery('english', ${orQueryText})
        )`
      : sql`c."search_vector" @@ websearch_to_tsquery('english', ${trimmedQuery})`;

    const ftsWhere = sql.join([matchCondition, ...scopeParts], sql` AND `);

    const ftsRankExpr = orQueryText
      ? sql`(
          ts_rank_cd(c."search_vector", websearch_to_tsquery('english', ${trimmedQuery})) * 1.5
          + ts_rank_cd(c."search_vector", to_tsquery('english', ${orQueryText})) * 0.8
        )::float8`
      : sql`ts_rank_cd(c."search_vector", websearch_to_tsquery('english', ${trimmedQuery}))::float8`;

    try {
      const ftsRes = (await db.execute(sql`
        SELECT
          c."id" AS chunk_id,
          c."document_id" AS document_id,
          c."chunk_index" AS chunk_index,
          c."chunk_strategy" AS chunk_strategy,
          c."content" AS content,
          c."token_count" AS token_count,
          c."embedding_json" AS embedding_json,
          c."embedding_provider" AS embedding_provider,
          c."metadata" AS metadata,
          d."title" AS title,
          d."source_type" AS source_type,
          d."source_id" AS source_id,
          d."source_url" AS source_url,
          d."course_id" AS course_id,
          d."lesson_id" AS lesson_id,
          ${ftsRankExpr} AS fts_score
        FROM "rag_chunks" c
        INNER JOIN "rag_documents" d ON d."id" = c."document_id"
        WHERE ${ftsWhere}
        ORDER BY fts_score DESC
        LIMIT ${candidatePoolLimit}
      `)) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;

      const ftsRows = Array.isArray(ftsRes) ? ftsRes : ftsRes.rows || [];
      for (const r of ftsRows) {
        const cid = String(r.chunk_id);
        const ftsScore = Number(r.fts_score || 0);
        if (ftsScore > 0) {
          ftsScores.set(cid, ftsScore);
        }
        if (!rowMap.has(cid)) {
          rowMap.set(cid, {
            chunkId: cid,
            documentId: String(r.document_id),
            chunkIndex: Number(r.chunk_index || 0),
            chunkStrategy: (r.chunk_strategy === "fixed" ? "fixed" : "semantic") as ChunkStrategy,
            content: String(r.content || ""),
            tokenCount: Number(r.token_count || 0),
            embeddingJson: Array.isArray(r.embedding_json) ? (r.embedding_json as number[]) : [],
            embeddingProvider: String(r.embedding_provider || "lexical-hash"),
            metadata: (r.metadata as Record<string, unknown> | null) ?? null,
            title: String(r.title || ""),
            sourceType: String(r.source_type || ""),
            sourceId: String(r.source_id || ""),
            sourceUrl: r.source_url ? String(r.source_url) : null,
            courseId: r.course_id ? String(r.course_id) : null,
            lessonId: r.lesson_id ? String(r.lesson_id) : null,
          });
        }
      }
    } catch {
      // If search_vector isn't present in an unusual mock environment, stay vector-safe
    }
  }

  // 3. Build Ranked Candidate Lists + Reciprocal Rank Fusion (RRF)
  const vectorRankedIds = Array.from(vectorScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, candidatePoolLimit)
    .map(([id]) => id);

  const vectorRankMap = new Map<string, number>();
  vectorRankedIds.forEach((id, idx) => vectorRankMap.set(id, idx + 1));

  const ftsRankedIds = Array.from(ftsScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, candidatePoolLimit)
    .map(([id]) => id);

  const ftsRankMap = new Map<string, number>();
  ftsRankedIds.forEach((id, idx) => ftsRankMap.set(id, idx + 1));

  const candidateIds = Array.from(rowMap.keys());
  const scoredCandidates = candidateIds
    .map((id) => {
      const row = rowMap.get(id)!;
      const vectorScore = vectorScores.get(id) ?? 0;
      const ftsScore = ftsScores.get(id) ?? 0;
      const vRank = vectorRankMap.get(id);
      const fRank = ftsRankMap.get(id);

      let rrfScore = 0;
      if (typeof vRank === "number") {
        rrfScore += vectorWeight / (rrfK + vRank);
      }
      if (typeof fRank === "number") {
        rrfScore += ftsWeight / (rrfK + fRank);
      }

      const finalScore = mode === "hybrid" ? rrfScore : vectorScore;

      return {
        ...row,
        vectorScore: Number(vectorScore.toFixed(6)),
        ftsScore: Number(ftsScore.toFixed(6)),
        rrfScore: Number(rrfScore.toFixed(6)),
        score: Number(finalScore.toFixed(6)),
        source: row.sourceUrl || row.sourceId,
        embedding: row.embeddingJson,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.vectorScore - a.vectorScore;
    })
    .slice(0, candidatePoolLimit);

  // 4. Phase 1 Integration: Semantic Chunk Deduplication (> 0.92 cosine filter)
  const deduped = deduplicateContextChunks(scoredCandidates, dedupThreshold);

  const selected = deduped.uniqueChunks.slice(0, topK).map<RetrievedRAGChunk>((item, index) => ({
    citationIndex: index + 1,
    chunkId: item.chunkId,
    documentId: item.documentId,
    chunkIndex: item.chunkIndex,
    chunkStrategy: item.chunkStrategy,
    title: item.title,
    sourceType: item.sourceType,
    sourceId: item.sourceId,
    sourceUrl: item.sourceUrl,
    courseId: item.courseId,
    lessonId: item.lessonId,
    content: item.content,
    snippet: buildSnippet(item.content),
    tokenCount: item.tokenCount,
    vectorScore: item.vectorScore,
    ftsScore: item.ftsScore,
    rrfScore: item.rrfScore,
    score: item.score,
    embedding: item.embeddingJson,
    metadata: item.metadata,
  }));

  const citations = selected.map((c) => ({
    citationIndex: c.citationIndex,
    label: `[${c.citationIndex}]`,
    title: c.title,
    sourceType: c.sourceType,
    sourceId: c.sourceId,
    sourceUrl: c.sourceUrl,
    score: c.score,
  }));

  const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));

  return {
    query: trimmedQuery,
    mode,
    chunks: selected,
    citations,
    dedupedCount: deduped.dedupedCount,
    vectorBackend,
    ftsBackend: mode === "hybrid" ? "postgres_tsvector_gin" : "none",
    embeddingProvider: queryEmbed.provider,
    candidateCount: scoredCandidates.length,
    latencyMs,
  };
}

export async function retrieveNaive(
  query: string,
  options?: Omit<RAGSearchOptions, "mode">
): Promise<RAGSearchResult> {
  return retrieveRAG(query, { ...options, mode: "naive" });
}

export async function retrieveHybrid(
  query: string,
  options?: Omit<RAGSearchOptions, "mode">
): Promise<RAGSearchResult> {
  return retrieveRAG(query, { ...options, mode: "hybrid" });
}
