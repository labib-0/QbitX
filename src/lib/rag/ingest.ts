import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { chunkDocument } from "./chunking";
import { embedTexts, resolveActiveEmbeddingProvider } from "./embeddings";
import type { RAGIngestDocumentInput, RAGIngestResult } from "./types";

export async function hasPgVectorEmbeddingColumn(): Promise<boolean> {
  try {
    const res = (await db.execute(sql`
      SELECT 1 AS ok
      FROM pg_attribute
      WHERE attrelid = to_regclass('public.rag_chunks')
        AND attname = 'embedding'
        AND NOT attisdropped
      LIMIT 1
    `)) as { rows?: Array<{ ok?: number }> } | Array<{ ok?: number }>;

    const rows = Array.isArray(res) ? res : res.rows || [];
    return rows.length > 0;
  } catch {
    return false;
  }
}

function formatPgVectorLiteral(vec: number[]): string {
  return `[${vec.map((v) => (Number.isFinite(v) ? v : 0)).join(",")}]`;
}

export async function ingestDocument(
  input: RAGIngestDocumentInput
): Promise<RAGIngestResult> {
  const chunkStrategy = input.chunkStrategy ?? "semantic";
  const embeddingProvider = resolveActiveEmbeddingProvider(
    input.preferredEmbeddingProvider
  );

  const normalizedContent = input.content.replace(/\r\n/g, "\n").trim();
  const contentHash = crypto
    .createHash("sha256")
    .update(`${normalizedContent}\n::strategy=${chunkStrategy}\n::provider=${embeddingProvider}`)
    .digest("hex");

  const existing = await db
    .select()
    .from(schema.ragDocuments)
    .where(
      and(
        eq(schema.ragDocuments.sourceType, input.sourceType),
        eq(schema.ragDocuments.sourceId, input.sourceId)
      )
    )
    .limit(1);

  if (existing.length > 0 && !input.force && existing[0].contentHash === contentHash) {
    return {
      documentId: existing[0].id,
      sourceType: existing[0].sourceType,
      sourceId: existing[0].sourceId,
      title: existing[0].title,
      chunkStrategy,
      chunkCount: existing[0].chunkCount,
      embeddingProvider,
      skippedUnchanged: true,
      pgvectorPopulated: await hasPgVectorEmbeddingColumn(),
    };
  }

  const chunks = chunkDocument(normalizedContent, {
    ...input.chunkingOptions,
    strategy: chunkStrategy,
  });

  if (chunks.length === 0) {
    throw new Error(`Cannot ingest empty content for '${input.title}'`);
  }

  const embedded = await embedTexts(
    chunks.map((c) => c.content),
    {
      taskType: "RETRIEVAL_DOCUMENT",
      preferredProvider: input.preferredEmbeddingProvider,
    }
  );

  const documentId =
    existing[0]?.id ||
    `ragd-${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date();

  const chunkRows = chunks.map((piece, idx) => ({
    id: `ragc-${documentId.slice(0, 12)}-${idx}-${crypto.randomBytes(3).toString("hex")}`,
    documentId,
    chunkIndex: piece.chunkIndex,
    content: piece.content,
    chunkStrategy: piece.strategy,
    tokenCount: piece.tokenCount,
    embeddingJson: embedded.vectors[idx] || [],
    embeddingDim: embedded.dim,
    embeddingProvider: embedded.provider,
    metadata: {
      ...(input.metadata || {}),
      ...(piece.heading ? { heading: piece.heading } : {}),
      ...(typeof piece.similarityToPrev === "number"
        ? { similarityToPrev: piece.similarityToPrev }
        : {}),
    },
    createdAt: now,
  }));

  await db.transaction(async (tx) => {
    if (existing.length > 0) {
      await tx
        .update(schema.ragDocuments)
        .set({
          courseId: input.courseId ?? null,
          lessonId: input.lessonId ?? null,
          title: input.title,
          sourceUrl: input.sourceUrl ?? null,
          contentHash,
          chunkStrategy,
          chunkCount: chunkRows.length,
          metadata: input.metadata ?? null,
          updatedAt: now,
        })
        .where(eq(schema.ragDocuments.id, documentId));

      await tx.delete(schema.ragChunks).where(eq(schema.ragChunks.documentId, documentId));
    } else {
      await tx.insert(schema.ragDocuments).values({
        id: documentId,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        courseId: input.courseId ?? null,
        lessonId: input.lessonId ?? null,
        title: input.title,
        sourceUrl: input.sourceUrl ?? null,
        contentHash,
        chunkStrategy,
        chunkCount: chunkRows.length,
        metadata: input.metadata ?? null,
        createdAt: now,
        updatedAt: now,
      });
    }

    await tx.insert(schema.ragChunks).values(chunkRows);
  });

  const pgvectorAvailable = await hasPgVectorEmbeddingColumn();
  if (pgvectorAvailable) {
    for (const row of chunkRows) {
      const vecLiteral = formatPgVectorLiteral(row.embeddingJson);
      await db.execute(sql`
        UPDATE "rag_chunks"
        SET "embedding" = ${vecLiteral}::vector
        WHERE "id" = ${row.id}
      `);
    }
  }

  return {
    documentId,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    title: input.title,
    chunkStrategy,
    chunkCount: chunkRows.length,
    embeddingProvider: embedded.provider,
    skippedUnchanged: false,
    pgvectorPopulated: pgvectorAvailable,
  };
}

export async function ingestDocuments(
  inputs: RAGIngestDocumentInput[]
): Promise<{
  results: RAGIngestResult[];
  ingestedCount: number;
  skippedCount: number;
  totalChunks: number;
}> {
  const results: RAGIngestResult[] = [];
  let ingestedCount = 0;
  let skippedCount = 0;
  let totalChunks = 0;

  for (const doc of inputs) {
    const res = await ingestDocument(doc);
    results.push(res);
    if (res.skippedUnchanged) skippedCount += 1;
    else ingestedCount += 1;
    totalChunks += res.chunkCount;
  }

  return { results, ingestedCount, skippedCount, totalChunks };
}

export function getCoreQbitXKnowledgeDocuments(): RAGIngestDocumentInput[] {
  return [
    {
      sourceType: "documentation",
      sourceId: "core-binary-search-bigo",
      title: "Algorithms: Binary Search & Avoiding Integer Overflow",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "algorithms", difficulty: "beginner" },
      content: [
        "# Binary Search on Sorted Arrays",
        "Binary Search locates a target value inside a sorted array by halving the search interval on every comparison, achieving O(log n) worst-case time complexity and O(1) iterative space complexity.",
        "",
        "## Avoiding Midpoint Overflow",
        "In 32-bit or strongly typed runtimes (C++, Java, Rust), writing `(low + high) / 2` risks signed integer overflow when `low + high > INT_MAX`. Always compute `const mid = low + Math.floor((high - low) / 2)` so subtraction bounds intermediate values safely.",
        "",
        "## Loop Invariants & Off-by-One Bugs",
        "With inclusive boundaries (`let low = 0, high = arr.length - 1`), continue while `low <= high` and update `low = mid + 1` or `high = mid - 1` so intervals strictly shrink on every step.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-postgresql-hybrid-rag-rrf",
      title: "PostgreSQL Hybrid RAG: pgvector HNSW, tsvector GIN & RRF",
      sourceUrl: "/docs",
      chunkStrategy: "semantic",
      metadata: { topic: "databases", difficulty: "intermediate" },
      content: [
        "# Hybrid Retrieval with PostgreSQL, pgvector & RRF",
        "Dense vector embeddings excel at semantic paraphrases and conceptual similarity, whereas PostgreSQL `tsvector` GIN full-text indexes excel at exact symbol names, error codes, SQL functions, and identifiers.",
        "",
        "## Reciprocal Rank Fusion (RRF)",
        "Reciprocal Rank Fusion combines vector rank and keyword FTS rank without fragile score calibration across incompatible scales: `RRF(d) = sum(w / (k + rank_i(d)))`, where `k = 60` dampens outlier spikes from any single retriever.",
        "",
        "## HNSW vs Exact Distance & Cosine Deduplication",
        "`pgvector` HNSW indexes (`USING hnsw (embedding vector_cosine_ops)`) provide sub-linear approximate nearest neighbor cosine lookup `<=>`, while post-retrieval cosine deduplication (`> 0.92`) eliminates redundant overlapping slices before prompt assembly.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-react-hooks-stale-closures",
      title: "React 19 State, useEffect Cleanup & Avoiding Stale Closures",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "frontend", difficulty: "intermediate" },
      content: [
        "# React Effects, Cleanup & Referential Stability",
        "Whenever a `useEffect` registers an `EventSource`, WebSocket, timer, or async fetch, always return a cleanup function that closes the connection or calls `AbortController.abort()` so unmounted components never leak listeners or update stale state.",
        "",
        "## Solving Stale Closures",
        "When an interval or event callback reads outdated state from an earlier render, either include the state variable in the dependency array or use functional state updates (`setCount((prev) => prev + 1)`) rather than capturing `count` directly.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-distributed-systems-idempotency",
      title: "Distributed Systems: Idempotency Keys & Drizzle Transactions",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "backend", difficulty: "advanced" },
      content: [
        "# Webhook Idempotency & Atomic Transactions",
        "Payment webhooks (such as Stripe `invoice.paid`) and asynchronous workflow events can be delivered more than once under retries or network partitions.",
        "",
        "## Persistent Deduplication Table",
        "Record each unique external `eventId` in a PostgreSQL table with a UNIQUE constraint inside the same `db.transaction()` that updates subscription entitlement state. Duplicate retries fail the unique constraint cleanly and return HTTP 200 without double-crediting accounts.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-nextjs-app-router-security",
      title: "Next.js 16 App Router Security, RBAC & Server Boundaries",
      sourceUrl: "/docs",
      chunkStrategy: "semantic",
      metadata: { topic: "security", difficulty: "intermediate" },
      content: [
        "# Next.js 16 Server Boundaries & RBAC Enforcement",
        "All Route Handlers under `/api/**` must validate session identity via `requireUser()`, role privileges via `requireRole()` / `requireMentor()` / `requireAdmin()`, and check resource ownership to prevent Insecure Direct Object Reference (IDOR).",
        "",
        "## Rate Limiting & Payload Guards",
        "Apply sliding-window rate limits with `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers on AI and ingestion routes, and enforce a 4.5 MB payload cap on serverless file/RAG ingestion endpoints.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-oop-encapsulation-polymorphism",
      title: "Object-Oriented Design: Encapsulation, Interfaces & Polymorphism",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "oop", difficulty: "beginner" },
      content: [
        "# Encapsulation, Abstraction & Runtime Polymorphism",
        "Encapsulation hides internal mutable object state behind controlled public methods and invariants so external callers cannot corrupt internal invariants.",
        "",
        "## Polymorphism via Interfaces (Strategy Pattern)",
        "Define a narrow interface such as `IAIProvider` or `StorageProvider`, allowing callers like `AIProviderFactory` or upload routes to swap `S3CompatibleStorageProvider` and `LocalStorageProvider` seamlessly without branching across concrete implementations.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-sql-normalization-3nf",
      title: "Relational Database Design: First, Second & Third Normal Form (3NF)",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "sql", difficulty: "intermediate" },
      content: [
        "# Database Normalization up to 3NF",
        "First Normal Form (1NF) requires atomic column values with no repeating attribute arrays; Second Normal Form (2NF) removes partial dependencies on a composite primary key; Third Normal Form (3NF) eliminates transitive dependencies so non-key attributes depend strictly on the key, the whole key, and nothing but the key.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-postgresql-transactions-indexing",
      title: "PostgreSQL Indexing (B-Tree, GIN) & ACID Transactions",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "databases", difficulty: "intermediate" },
      content: [
        "# Choosing Between B-Tree, GIN & HNSW Indexes",
        "B-Tree indexes speed up equality, range queries, and sorted `ORDER BY` predicates on scalar columns. GIN indexes accelerate inverted lookups across JSONB keys, array containment, and `tsvector` full-text search. Wrap dependent balance or enrollment updates inside `db.transaction()` for ACID atomicity and row consistency.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-typescript-strict-narrowing",
      title: "TypeScript 5 Strict Mode: Discriminated Unions & Type Narrowing",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "typescript", difficulty: "intermediate" },
      content: [
        "# Eliminating `any` with Narrowing & Zod Runtime Validation",
        "When parsing external API payloads or `unknown` error values, refine types safely using `instanceof`, `'field' in obj` checks, discriminated union `kind`/`status` tags, and Zod schemas rather than unsafe `as` casts that bypass strict compiler guarantees.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-dynamic-programming-graphs",
      title: "Algorithms: BFS/Dijkstra Shortest Paths & Dynamic Programming",
      sourceUrl: "/courses",
      chunkStrategy: "semantic",
      metadata: { topic: "algorithms", difficulty: "advanced" },
      content: [
        "# Graph Traversal & Optimal Substructure",
        "Use Breadth-First Search (BFS) for unweighted shortest path traversal in O(V + E) and Dijkstra's priority-queue relaxation for non-negative weighted graphs. Dynamic Programming combines optimal substructure with overlapping subproblems via memoization or bottom-up tabulation.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-debugging-async-closures-race-conditions",
      title: "Debugging Async Race Conditions, Promises & Unhandled Rejections",
      sourceUrl: "/student/workspace",
      chunkStrategy: "semantic",
      metadata: { topic: "debugging", difficulty: "intermediate" },
      content: [
        "# Tracing Async Bugs & Race Conditions",
        "When state updates overwrite each other under overlapping async calls, track request cancellation with `AbortController` or monotonic sequence guards. Always `await` promises inside `try/finally` blocks so database clients and stream handles close deterministically even when an exception occurs.",
      ].join("\n"),
    },
    {
      sourceType: "documentation",
      sourceId: "core-capstone-architecture-system-design",
      title: "Capstone Engineering & Career Portfolio Readiness",
      sourceUrl: "/mentors",
      chunkStrategy: "semantic",
      metadata: { topic: "career", difficulty: "intermediate" },
      content: [
        "# Building Recruiter-Ready Full-Stack Capstones & Interview Case Studies",
        "Strong engineering portfolios highlight verifiable production proof: database migrations, automated integration tests, observable latency/error budgets, clean architecture trade-offs, and mentor-endorsed milestone pull requests rather than toy clones.",
        "",
        "## Framing Architecture Decisions in Interviews",
        "Explain concrete system trade-offs—such as pairing PostgreSQL `tsvector` GIN full-text search with `pgvector` HNSW cosine similarity via RRF, isolating heavy async workers behind HTTP bridges, and documenting non-goals like pretrained inference without LoRA/QLoRA fine-tuning.",
      ].join("\n"),
    },
  ];
}

export async function seedCurriculumRag(options?: {
  chunkStrategy?: "fixed" | "semantic";
  force?: boolean;
}) {
  const strategy = options?.chunkStrategy ?? "semantic";
  const inputs: RAGIngestDocumentInput[] = [];

  const publishedCourses = await db
    .select({
      id: schema.courses.id,
      title: schema.courses.title,
      description: schema.courses.description,
      category: schema.courses.category,
      difficulty: schema.courses.difficulty,
    })
    .from(schema.courses)
    .where(eq(schema.courses.isPublished, true));

  const courseTitleMap = new Map(publishedCourses.map((c) => [c.id, c.title]));

  for (const course of publishedCourses) {
    const body = `${course.title} (${course.category}, ${course.difficulty})\n\n${course.description}`.trim();
    if (body.length >= 40) {
      inputs.push({
        sourceType: "course",
        sourceId: course.id,
        courseId: course.id,
        title: `Course: ${course.title}`,
        sourceUrl: `/courses/${course.id}`,
        content: body,
        chunkStrategy: strategy,
        force: options?.force,
        metadata: { category: course.category, difficulty: course.difficulty },
      });
    }
  }

  const publishedLessons = await db
    .select({
      id: schema.lessons.id,
      courseId: schema.lessons.courseId,
      title: schema.lessons.title,
      description: schema.lessons.description,
      contentMarkdown: schema.lessons.contentMarkdown,
      starterCode: schema.lessons.starterCode,
      lessonType: schema.lessons.lessonType,
    })
    .from(schema.lessons)
    .where(eq(schema.lessons.isPublished, true));

  for (const lesson of publishedLessons) {
    const courseName = courseTitleMap.get(lesson.courseId) || "QbitX Course";
    const parts = [
      `# ${lesson.title}`,
      `Course: ${courseName} (${lesson.lessonType})`,
      lesson.description || "",
      lesson.contentMarkdown || "",
      lesson.starterCode ? `\nStarter Code:\n\`\`\`ts\n${lesson.starterCode}\n\`\`\`` : "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .trim();

    if (parts.length >= 50) {
      inputs.push({
        sourceType: "lesson",
        sourceId: lesson.id,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        title: lesson.title,
        sourceUrl: `/student/workspace?courseId=${lesson.courseId}&lessonId=${lesson.id}`,
        content: parts,
        chunkStrategy: strategy,
        force: options?.force,
        metadata: { lessonType: lesson.lessonType, courseName },
      });
    }
  }

  for (const coreDoc of getCoreQbitXKnowledgeDocuments()) {
    inputs.push({
      ...coreDoc,
      chunkStrategy: strategy,
      force: options?.force,
    });
  }

  return ingestDocuments(inputs);
}
