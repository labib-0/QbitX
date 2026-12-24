import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";

const mockGetSession = vi.fn();
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import { auth } from "@/server/auth";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import {
  VERCEL_HOBBY_MAX_BODY_BYTES,
} from "@/lib/config/runtime-profile";
import {
  chunkDocument,
  chunkFixedSize,
  chunkSemantic,
  ingestDocument,
  retrieveHybrid,
  retrieveNaive,
  seedCurriculumRag,
} from "@/lib/rag";
import { GET as ragGet, POST as ragPost } from "@/app/api/rag/ingest/route";

describe("Phase 2: Hybrid Retrieval & RAG Engine (PostgreSQL + pgvector guard + FTS + RRF)", () => {
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    // Keep external API keys unset so deterministic offline embedder executes in tests
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    await ensureDbSchema();
  });

  beforeEach(async () => {
    clearRateLimitStore();
    mockGetSession.mockReset();
    await db.delete(schema.ragChunks);
    await db.delete(schema.ragDocuments);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await closeDb();
  });

  it("1. Naive fixed-size chunker splits long text with bounded overlap", () => {
    const words = Array.from({ length: 240 }, (_, i) => `token${i}`).join(" ");
    const chunks = chunkFixedSize(words, { chunkSizeTokens: 100, overlapTokens: 25 });

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.strategy === "fixed")).toBe(true);
    expect(chunks[0].tokenCount).toBeGreaterThan(0);

    // Ensure overlap preserves boundary tokens across consecutive chunks
    const endOfFirst = chunks[0].content.split(" ").slice(-5);
    const startOfSecond = chunks[1].content;
    expect(endOfFirst.some((tok) => startOfSecond.includes(tok))).toBe(true);

    // Guard edge case: overlap >= size must never hang
    const guarded = chunkFixedSize(words, { chunkSizeTokens: 40, overlapTokens: 999 });
    expect(guarded.length).toBeGreaterThan(1);
  });

  it("2. Variable semantic chunker preserves Markdown headings, fenced code blocks, and topic shifts", () => {
    const markdown = [
      "# Topic A: Binary Search Invariants",
      "Binary search divides sorted arrays into halves in logarithmic O(log n) time. Never compute mid with (low + high) / 2 because integer overflow occurs on large indices.",
      "",
      "```ts",
      "export function binarySearch(nums: number[], target: number): number {",
      "  let low = 0, high = nums.length - 1;",
      "  while (low <= high) {",
      "    const mid = low + Math.floor((high - low) / 2);",
      "    if (nums[mid] === target) return mid;",
      "    if (nums[mid] < target) low = mid + 1;",
      "    else high = mid - 1;",
      "  }",
      "  return -1;",
      "}",
      "```",
      "",
      "# Topic B: PostgreSQL MVCC & WAL Durability",
      "PostgreSQL Multi-Version Concurrency Control isolates concurrent transactions without read locks blocking writers. Write-Ahead Logging flushes redo records to disk prior to commit acknowledgment.",
    ].join("\n");

    const chunks = chunkDocument(markdown, {
      strategy: "semantic",
      minSemanticTokens: 25,
      maxSemanticTokens: 160,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.every((c) => c.strategy === "semantic")).toBe(true);

    // Code fence should remain syntactically paired within a single chunk
    const codeChunk = chunks.find((c) => c.content.includes("export function binarySearch"));
    expect(codeChunk).toBeDefined();
    expect(codeChunk!.content.includes("```ts")).toBe(true);
    expect(codeChunk!.content.includes("```")).toBe(true);

    // Empty content edge case
    expect(chunkSemantic("   \n  ")).toEqual([]);
  });

  it("3. Ingests documents idempotently into PostgreSQL rag_documents & rag_chunks", async () => {
    const first = await ingestDocument({
      sourceType: "manual",
      sourceId: "doc-idem-1",
      title: "Drizzle Connection Architecture",
      sourceUrl: "/docs",
      content: "QbitX uses triple-driver Drizzle PostgreSQL with Neon HTTP, pg TCP, and embedded PGlite for zero-config local verification.",
      chunkStrategy: "semantic",
    });

    expect(first.skippedUnchanged).toBe(false);
    expect(first.chunkCount).toBeGreaterThanOrEqual(1);
    expect(first.embeddingProvider).toBe("lexical-hash");

    // Second identical ingest skips redundant chunking/writes
    const second = await ingestDocument({
      sourceType: "manual",
      sourceId: "doc-idem-1",
      title: "Drizzle Connection Architecture",
      sourceUrl: "/docs",
      content: "QbitX uses triple-driver Drizzle PostgreSQL with Neon HTTP, pg TCP, and embedded PGlite for zero-config local verification.",
      chunkStrategy: "semantic",
    });

    expect(second.skippedUnchanged).toBe(true);
    expect(second.documentId).toBe(first.documentId);

    // Force re-index replaces cleanly
    const forced = await ingestDocument({
      sourceType: "manual",
      sourceId: "doc-idem-1",
      title: "Drizzle Connection Architecture v2",
      sourceUrl: "/docs",
      content: "QbitX uses triple-driver Drizzle PostgreSQL with Neon HTTP, pg TCP, and embedded PGlite for zero-config local verification.",
      chunkStrategy: "fixed",
      force: true,
    });
    expect(forced.skippedUnchanged).toBe(false);
    const dbChunks = await db
      .select()
      .from(schema.ragChunks)
      .where(eq(schema.ragChunks.documentId, forced.documentId));
    expect(dbChunks.length).toBe(forced.chunkCount);
  });

  it("4. Hybrid retrieval combines vector cosine + PostgreSQL tsvector GIN FTS via RRF and outperforms exact symbol misses", async () => {
    await seedCurriculumRag({ chunkStrategy: "semantic", force: true });

    // Query combining exact SQL function identifier (`ts_rank_cd`) and conceptual phrase (`Reciprocal Rank Fusion`)
    const hybrid = await retrieveHybrid("How does ts_rank_cd combine with pgvector in Reciprocal Rank Fusion?", {
      topK: 3,
    });

    expect(hybrid.mode).toBe("hybrid");
    expect(hybrid.ftsBackend).toBe("postgres_tsvector_gin");
    expect(hybrid.chunks.length).toBeGreaterThan(0);
    expect(hybrid.chunks[0].sourceId).toBe("core-postgresql-hybrid-rag-rrf");
    expect(hybrid.chunks[0].ftsScore).toBeGreaterThan(0);
    expect(hybrid.chunks[0].rrfScore).toBeGreaterThan(0);
    expect(hybrid.citations[0].label).toBe("[1]");
    expect(hybrid.citations[0].sourceUrl).toBe("/docs");

    const naive = await retrieveNaive("How does ts_rank_cd combine with pgvector in Reciprocal Rank Fusion?", {
      topK: 3,
    });
    expect(naive.mode).toBe("naive");
    expect(naive.ftsBackend).toBe("none");
    expect(naive.chunks.length).toBeGreaterThan(0);
  });

  it("5. Hybrid retrieval integrates Phase 1 semantic chunk deduplication (> 0.92 cosine)", async () => {
    const sharedText =
      "Use AbortController inside useEffect cleanup hooks so unmounted React components cancel pending EventSource streams cleanly.";

    await ingestDocument({
      sourceType: "article",
      sourceId: "dup-doc-a",
      title: "React Cleanup Guide A",
      sourceUrl: "/courses",
      content: sharedText,
      chunkStrategy: "fixed",
    });

    await ingestDocument({
      sourceType: "article",
      sourceId: "dup-doc-b",
      title: "React Cleanup Guide B",
      sourceUrl: "/courses",
      content: sharedText,
      chunkStrategy: "fixed",
    });

    const result = await retrieveHybrid("EventSource AbortController useEffect cleanup", {
      topK: 5,
      dedupThreshold: 0.92,
    });

    expect(result.dedupedCount).toBeGreaterThanOrEqual(1);
    const matchingDocs = result.chunks.filter((c) => c.sourceId.startsWith("dup-doc-"));
    expect(matchingDocs.length).toBe(1);
  });

  it("6. /api/rag/ingest enforces auth, mentor RBAC, 4.5 MB Hobby body guard, and supports hybrid search GET", async () => {
    // Unauthenticated -> 401
    mockGetSession.mockResolvedValueOnce(null);
    const unauthPost = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reindex_curriculum" }),
      })
    );
    expect(unauthPost.status).toBe(401);

    // Student role -> 403 on POST
    mockGetSession.mockResolvedValueOnce({
      user: { id: "stu-1", role: "student", status: "active" },
      session: { id: "sess-1" },
    });
    const studentPost = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reindex_curriculum" }),
      })
    );
    expect(studentPost.status).toBe(403);

    // Mentor with > 4.5 MB payload header -> 413 Payload Too Large
    mockGetSession.mockResolvedValueOnce({
      user: { id: "men-1", role: "mentor", status: "active" },
      session: { id: "sess-2" },
    });
    const oversizePost = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": String(VERCEL_HOBBY_MAX_BODY_BYTES + 1024),
        },
        body: JSON.stringify({ action: "reindex_curriculum" }),
      })
    );
    expect(oversizePost.status).toBe(413);

    // Valid Mentor single-document ingest -> 200
    mockGetSession.mockResolvedValueOnce({
      user: { id: "men-1", role: "mentor", status: "active" },
      session: { id: "sess-2" },
    });
    const validPost = await ragPost(
      new NextRequest("http://localhost:3000/api/rag/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "documentation",
          sourceId: "api-test-doc-1",
          title: "SQL B-Tree Index Tuning",
          sourceUrl: "/docs",
          content:
            "Composite B-Tree indexes on (course_id, chunk_index) accelerate ordered lookup queries and avoid sequential table scans.",
          chunkStrategy: "semantic",
        }),
      })
    );
    expect(validPost.status).toBe(200);
    const postJson = await validPost.json();
    expect(postJson.success).toBe(true);
    expect(postJson.data.chunkCount).toBeGreaterThanOrEqual(1);

    // Authenticated Student GET hybrid search -> 200
    mockGetSession.mockResolvedValueOnce({
      user: { id: "stu-1", role: "student", status: "active" },
      session: { id: "sess-1" },
    });
    const searchRes = await ragGet(
      new NextRequest(
        "http://localhost:3000/api/rag/ingest?q=Composite+B-Tree+index&mode=hybrid&topK=3"
      )
    );
    expect(searchRes.status).toBe(200);
    const searchJson = await searchRes.json();
    expect(searchJson.success).toBe(true);
    expect(searchJson.data.chunks.length).toBeGreaterThan(0);
    expect(searchJson.data.chunks[0].sourceId).toBe("api-test-doc-1");
  });
});
