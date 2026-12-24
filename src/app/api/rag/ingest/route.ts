import { NextRequest, NextResponse } from "next/server";
import { desc, sql } from "drizzle-orm";
import { z } from "zod";
import { requireMentor, requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { checkPayloadSizeWithinLimit, getMaxRagPayloadBytes } from "@/lib/config/runtime-profile";
import {
  hasPgVectorEmbeddingColumn,
  ingestDocument,
  ingestDocuments,
  retrieveRAG,
  seedCurriculumRag,
} from "@/lib/rag";

export const maxDuration = 60;

const ragDocumentSchema = z.object({
  sourceType: z.enum(["course", "lesson", "article", "manual", "documentation"]),
  sourceId: z.string().min(1).max(160),
  courseId: z.string().min(1).max(160).nullable().optional(),
  lessonId: z.string().min(1).max(160).nullable().optional(),
  title: z.string().min(2).max(240),
  sourceUrl: z.string().max(400).nullable().optional(),
  content: z.string().min(10, "Document content is too short").max(1_000_000),
  chunkStrategy: z.enum(["fixed", "semantic"]).optional().default("semantic"),
  force: z.boolean().optional().default(false),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const ingestRequestSchema = z.union([
  z.object({
    action: z.literal("reindex_curriculum"),
    chunkStrategy: z.enum(["fixed", "semantic"]).optional().default("semantic"),
    force: z.boolean().optional().default(false),
  }),
  z.object({
    documents: z.array(ragDocumentSchema).min(1).max(50),
  }),
  ragDocumentSchema,
]);

export async function GET(request: NextRequest) {
  try {
    await ensureDbSchema();
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "rag:query",
      userId: user.id,
      maxRequests: 40,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get("q")?.trim();

    if (query) {
      const modeParam = searchParams.get("mode");
      const mode = modeParam === "naive" ? "naive" : "hybrid";
      const topK = Math.max(1, Math.min(20, Number(searchParams.get("topK") || 5)));
      const courseId = searchParams.get("courseId") || undefined;
      const lessonId = searchParams.get("lessonId") || undefined;
      const strategyParam = searchParams.get("strategy");
      const chunkStrategy =
        strategyParam === "fixed" || strategyParam === "semantic" ? strategyParam : undefined;

      const result = await retrieveRAG(query, {
        mode,
        topK,
        courseId,
        lessonId,
        chunkStrategy,
      });

      return attachRateLimitHeaders(
        NextResponse.json({ success: true, data: result }),
        state
      );
    }

    const [{ documentCount }] = await db
      .select({ documentCount: sql<number>`count(*)::int` })
      .from(schema.ragDocuments);
    const [{ chunkCount }] = await db
      .select({ chunkCount: sql<number>`count(*)::int` })
      .from(schema.ragChunks);

    const recentDocuments = await db
      .select({
        id: schema.ragDocuments.id,
        title: schema.ragDocuments.title,
        sourceType: schema.ragDocuments.sourceType,
        sourceId: schema.ragDocuments.sourceId,
        chunkStrategy: schema.ragDocuments.chunkStrategy,
        chunkCount: schema.ragDocuments.chunkCount,
        updatedAt: schema.ragDocuments.updatedAt,
      })
      .from(schema.ragDocuments)
      .orderBy(desc(schema.ragDocuments.updatedAt))
      .limit(20);

    const pgvectorEnabled = await hasPgVectorEmbeddingColumn();

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data: {
          documentCount,
          chunkCount,
          vectorBackend: pgvectorEnabled ? "pgvector_hnsw" : "jsonb_cosine",
          ftsBackend: "postgres_tsvector_gin",
          maxPayloadBytes: getMaxRagPayloadBytes(),
          recentDocuments,
        },
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "GET /api/rag/ingest");
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureDbSchema();
    const { user } = await requireMentor();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "rag:ingest",
      userId: user.id,
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const maxBytes = getMaxRagPayloadBytes();
    const headerLength = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(headerLength) && headerLength > 0) {
      const headerCheck = checkPayloadSizeWithinLimit(headerLength, maxBytes);
      if (!headerCheck.ok) {
        return attachRateLimitHeaders(
          NextResponse.json(
            {
              success: false,
              error: `Payload size (${headerCheck.bytes} bytes) exceeds Vercel Hobby ingestion limit (${headerCheck.maxBytes} bytes). Split into smaller batches.`,
              maxPayloadBytes: headerCheck.maxBytes,
            },
            { status: 413 }
          ),
          state
        );
      }
    }

    const rawBody = await request.text();
    const actualCheck = checkPayloadSizeWithinLimit(Buffer.byteLength(rawBody, "utf8"), maxBytes);
    if (!actualCheck.ok) {
      return attachRateLimitHeaders(
        NextResponse.json(
          {
            success: false,
            error: `Payload size (${actualCheck.bytes} bytes) exceeds Vercel Hobby ingestion limit (${actualCheck.maxBytes} bytes). Split into smaller batches.`,
            maxPayloadBytes: actualCheck.maxBytes,
          },
          { status: 413 }
        ),
        state
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch (err) {
      return badRequestResponse(err, "POST /api/rag/ingest");
    }

    const validated = ingestRequestSchema.parse(parsedBody);

    if ("action" in validated) {
      const summary = await seedCurriculumRag({
        chunkStrategy: validated.chunkStrategy,
        force: validated.force,
      });
      return attachRateLimitHeaders(
        NextResponse.json({
          success: true,
          mode: "reindex_curriculum",
          data: summary,
        }),
        state
      );
    }

    if ("documents" in validated) {
      const summary = await ingestDocuments(validated.documents);
      return attachRateLimitHeaders(
        NextResponse.json({
          success: true,
          mode: "batch",
          data: summary,
        }),
        state
      );
    }

    const result = await ingestDocument(validated);
    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        mode: "single",
        data: result,
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "POST /api/rag/ingest");
  }
}
