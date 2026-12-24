import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import {
  EXTERNAL_PROBE_HARD_CAP_MS,
  getRuntimeProfile,
  isVercelRuntime,
  redactSensitiveText,
  withProbeTimeout,
} from "@/lib/config/runtime-profile";
import { getAllProvidersHealth, getAIUsageSummary } from "@/lib/ai";
import { hasPgVectorEmbeddingColumn } from "@/lib/rag";

export function registerQbitXMcpResources(server: McpServer): void {
  server.registerResource(
    "qbitx_architecture_status",
    "qbitx://architecture/status",
    {
      title: "QbitX Live Architecture & Runtime Status",
      description:
        "Real-time deployment profile (Vercel Hobby vs Localhost Showcase), database connectivity, LLM provider availability, and live usage summary.",
      mimeType: "application/json",
    },
    async (uri) => {
      const runtimeProfile = getRuntimeProfile();
      const [providers, usage, pgvectorEnabled] = await Promise.all([
        withProbeTimeout(
          getAllProvidersHealth({ skipOllamaProbe: isVercelRuntime() }),
          EXTERNAL_PROBE_HARD_CAP_MS,
          []
        ),
        getAIUsageSummary(),
        hasPgVectorEmbeddingColumn(),
      ]);

      const safeProviders = providers.map((p) => ({
        ...p,
        detail: redactSensitiveText(p.detail),
      }));

      let dbConnected = false;
      let dbLatencyMs = 0;
      let appliedMigrations = 0;
      let schemaTablesCount = 0;

      try {
        const startedAt = performance.now();
        await db.execute(sql`SELECT 1`);
        dbLatencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        dbConnected = true;

        try {
          const tblRes = (await db.execute(
            sql`SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public'`
          )) as { rows?: Array<{ count?: number | string }> } | Array<{ count?: number | string }>;
          const tblRows = Array.isArray(tblRes) ? tblRes : tblRes.rows || [];
          schemaTablesCount = Number(tblRows[0]?.count ?? 0);
        } catch {
          schemaTablesCount = 0;
        }

        try {
          const migRes = (await db.execute(
            sql`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`
          )) as { rows?: Array<{ count?: number | string }> } | Array<{ count?: number | string }>;
          const migRows = Array.isArray(migRes) ? migRes : migRes.rows || [];
          appliedMigrations = Number(migRows[0]?.count ?? 0);
        } catch {
          appliedMigrations = 0;
        }
      } catch {
        dbConnected = false;
      }

      const payload = {
        generatedAt: new Date().toISOString(),
        runtimeProfile,
        database: {
          connected: dbConnected,
          latencyMs: dbLatencyMs,
          appliedMigrations,
          schemaTablesCount,
          vectorBackend: pgvectorEnabled ? "pgvector_hnsw" : "jsonb_cosine",
          ftsBackend: "postgres_tsvector_gin",
        },
        providers: safeProviders,
        usage,
      };

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
  );

  server.registerResource(
    "qbitx_curriculum_index",
    "qbitx://curriculum/index",
    {
      title: "QbitX Curriculum & RAG Knowledge Index",
      description:
        "Live metadata for indexed curriculum courses, lessons, and RAG vector/FTS chunks stored in PostgreSQL.",
      mimeType: "application/json",
    },
    async (uri) => {
      const [{ documentCount }] = await db
        .select({ documentCount: sql<number>`count(*)::int` })
        .from(schema.ragDocuments);
      const [{ chunkCount }] = await db
        .select({ chunkCount: sql<number>`count(*)::int` })
        .from(schema.ragChunks);
      const [{ publishedCourses }] = await db
        .select({ publishedCourses: sql<number>`count(*)::int` })
        .from(schema.courses)
        .where(sql`${schema.courses.isPublished} = true`);
      const [{ publishedLessons }] = await db
        .select({ publishedLessons: sql<number>`count(*)::int` })
        .from(schema.lessons)
        .where(sql`${schema.lessons.isPublished} = true`);

      const documents = await db
        .select({
          id: schema.ragDocuments.id,
          sourceType: schema.ragDocuments.sourceType,
          sourceId: schema.ragDocuments.sourceId,
          title: schema.ragDocuments.title,
          sourceUrl: schema.ragDocuments.sourceUrl,
          chunkStrategy: schema.ragDocuments.chunkStrategy,
          chunkCount: schema.ragDocuments.chunkCount,
          updatedAt: schema.ragDocuments.updatedAt,
        })
        .from(schema.ragDocuments)
        .orderBy(desc(schema.ragDocuments.updatedAt))
        .limit(100);

      const payload = {
        generatedAt: new Date().toISOString(),
        totals: {
          ragDocuments: documentCount,
          ragChunks: chunkCount,
          publishedCourses,
          publishedLessons,
        },
        documents,
      };

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
  );
}
