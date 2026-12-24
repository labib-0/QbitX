import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { retrieveRAG } from "@/lib/rag";

function toJsonToolResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function registerQbitXMcpTools(server: McpServer): void {
  server.registerTool(
    "search_curriculum_rag",
    {
      title: "Search QbitX Curriculum (Hybrid RAG)",
      description:
        "Runs QbitX Hybrid RAG retrieval (pgvector cosine + PostgreSQL tsvector GIN FTS via Reciprocal Rank Fusion) or naive vector search with source citations.",
      inputSchema: {
        query: z.string().min(1).describe("Search question or technical keyword query"),
        mode: z
          .enum(["hybrid", "naive"])
          .optional()
          .default("hybrid")
          .describe("Retrieval strategy: hybrid (RRF) or naive (vector-only)"),
        topK: z
          .number()
          .int()
          .min(1)
          .max(20)
          .optional()
          .default(5)
          .describe("Maximum number of deduplicated chunks to return"),
        courseId: z.string().optional().describe("Optional QbitX course ID filter"),
      },
    },
    async ({ query, mode, topK, courseId }) => {
      const result = await retrieveRAG(query, {
        mode: mode ?? "hybrid",
        topK: topK ?? 5,
        courseId: courseId || undefined,
      });

      return toJsonToolResult({
        query: result.query,
        mode: result.mode,
        vectorBackend: result.vectorBackend,
        ftsBackend: result.ftsBackend,
        embeddingProvider: result.embeddingProvider,
        dedupedCount: result.dedupedCount,
        latencyMs: result.latencyMs,
        citations: result.citations,
        chunks: result.chunks.map((c) => ({
          citation: `[${c.citationIndex}]`,
          title: c.title,
          sourceType: c.sourceType,
          sourceId: c.sourceId,
          sourceUrl: c.sourceUrl,
          score: c.score,
          vectorScore: c.vectorScore,
          ftsScore: c.ftsScore,
          rrfScore: c.rrfScore,
          snippet: c.snippet,
        })),
      });
    }
  );

  server.registerTool(
    "get_lesson_context",
    {
      title: "Get QbitX Course & Lesson Context",
      description:
        "Queries live PostgreSQL course, module, and lesson curriculum metadata via Drizzle ORM.",
      inputSchema: {
        lessonId: z.string().optional().describe("Specific lesson ID to inspect"),
        courseId: z.string().optional().describe("Specific course ID to list lessons for"),
        limit: z.number().int().min(1).max(20).optional().default(5),
      },
    },
    async ({ lessonId, courseId, limit }) => {
      if (lessonId) {
        const rows = await db
          .select({
            id: schema.lessons.id,
            title: schema.lessons.title,
            description: schema.lessons.description,
            lessonType: schema.lessons.lessonType,
            durationMinutes: schema.lessons.durationMinutes,
            contentMarkdown: schema.lessons.contentMarkdown,
            starterCode: schema.lessons.starterCode,
            testCases: schema.lessons.testCases,
            isPublished: schema.lessons.isPublished,
            courseId: schema.courses.id,
            courseTitle: schema.courses.title,
            courseCategory: schema.courses.category,
            courseDifficulty: schema.courses.difficulty,
            moduleTitle: schema.modules.title,
          })
          .from(schema.lessons)
          .innerJoin(schema.courses, eq(schema.lessons.courseId, schema.courses.id))
          .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
          .where(eq(schema.lessons.id, lessonId))
          .limit(1);

        if (rows.length === 0) {
          return toJsonToolResult({ found: false, lessonId, lesson: null });
        }

        const lesson = rows[0];
        return toJsonToolResult({
          found: true,
          lesson: {
            ...lesson,
            testCasesCount: Array.isArray(lesson.testCases) ? lesson.testCases.length : 0,
            contentMarkdown: lesson.contentMarkdown?.slice(0, 4000) || null,
          },
        });
      }

      if (courseId) {
        const courses = await db
          .select({
            id: schema.courses.id,
            title: schema.courses.title,
            description: schema.courses.description,
            category: schema.courses.category,
            difficulty: schema.courses.difficulty,
            durationHours: schema.courses.durationHours,
            isPublished: schema.courses.isPublished,
          })
          .from(schema.courses)
          .where(eq(schema.courses.id, courseId))
          .limit(1);

        const lessons = await db
          .select({
            id: schema.lessons.id,
            moduleId: schema.lessons.moduleId,
            title: schema.lessons.title,
            lessonType: schema.lessons.lessonType,
            durationMinutes: schema.lessons.durationMinutes,
            orderIndex: schema.lessons.orderIndex,
          })
          .from(schema.lessons)
          .where(and(eq(schema.lessons.courseId, courseId), eq(schema.lessons.isPublished, true)))
          .limit(limit ?? 5);

        return toJsonToolResult({
          found: courses.length > 0,
          course: courses[0] || null,
          lessons,
        });
      }

      const publishedCourses = await db
        .select({
          id: schema.courses.id,
          slug: schema.courses.slug,
          title: schema.courses.title,
          category: schema.courses.category,
          difficulty: schema.courses.difficulty,
          durationHours: schema.courses.durationHours,
        })
        .from(schema.courses)
        .where(eq(schema.courses.isPublished, true))
        .limit(limit ?? 5);

      return toJsonToolResult({
        coursesCount: publishedCourses.length,
        courses: publishedCourses,
      });
    }
  );

  server.registerTool(
    "list_workflow_events",
    {
      title: "List QbitX Workflow & Automation Events",
      description:
        "Queries persisted workflow automation jobs, execution logs, and audit events from PostgreSQL.",
      inputSchema: {
        limit: z.number().int().min(1).max(50).optional().default(15),
        eventType: z.string().optional().describe("Optional filter by eventType"),
        status: z.string().optional().describe("Optional filter by log/job status"),
      },
    },
    async ({ limit, eventType, status }) => {
      const cap = limit ?? 15;

      const logConditions = [];
      if (eventType) logConditions.push(eq(schema.automationLogs.eventType, eventType));
      if (status) logConditions.push(eq(schema.automationLogs.status, status));

      const logsQuery = db
        .select({
          id: schema.automationLogs.id,
          jobId: schema.automationLogs.jobId,
          eventType: schema.automationLogs.eventType,
          action: schema.automationLogs.action,
          status: schema.automationLogs.status,
          details: schema.automationLogs.details,
          createdAt: schema.automationLogs.createdAt,
        })
        .from(schema.automationLogs);

      const logs =
        logConditions.length > 0
          ? await logsQuery
              .where(and(...logConditions))
              .orderBy(desc(schema.automationLogs.createdAt))
              .limit(cap)
          : await logsQuery.orderBy(desc(schema.automationLogs.createdAt)).limit(cap);

      const jobConditions = [];
      if (eventType) jobConditions.push(eq(schema.automationJobs.eventType, eventType));
      if (status) jobConditions.push(eq(schema.automationJobs.status, status));

      const jobsQuery = db
        .select({
          id: schema.automationJobs.id,
          ruleName: schema.automationJobs.ruleName,
          eventType: schema.automationJobs.eventType,
          status: schema.automationJobs.status,
          attempts: schema.automationJobs.attempts,
          resultSummary: schema.automationJobs.resultSummary,
          createdAt: schema.automationJobs.createdAt,
        })
        .from(schema.automationJobs);

      const jobs =
        jobConditions.length > 0
          ? await jobsQuery
              .where(and(...jobConditions))
              .orderBy(desc(schema.automationJobs.createdAt))
              .limit(cap)
          : await jobsQuery.orderBy(desc(schema.automationJobs.createdAt)).limit(cap);

      let workflowAuditLogs: Array<Record<string, unknown>> = [];
      try {
        const hasAuditTbl = (await db.execute(
          sql`SELECT to_regclass('public.workflow_audit_logs') AS tbl`
        )) as { rows?: Array<{ tbl?: string | null }> } | Array<{ tbl?: string | null }>;
        const tblRows = Array.isArray(hasAuditTbl) ? hasAuditTbl : hasAuditTbl.rows || [];
        if (tblRows[0]?.tbl) {
          const walRes = (await db.execute(
            sql`SELECT id, event_id, event_type, rule_name, status, duration_ms, created_at FROM "workflow_audit_logs" ORDER BY created_at DESC LIMIT ${cap}`
          )) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
          workflowAuditLogs = Array.isArray(walRes) ? walRes : walRes.rows || [];
        }
      } catch {
        workflowAuditLogs = [];
      }

      return toJsonToolResult({
        totalLogs: logs.length,
        totalJobs: jobs.length,
        automationLogs: logs,
        automationJobs: jobs,
        workflowAuditLogs,
      });
    }
  );

  server.registerTool(
    "get_eval_summary",
    {
      title: "Get QbitX AI Evaluation Summary",
      description:
        "Queries latest RAG & generation evaluation metrics from ai_eval_runs in PostgreSQL via Drizzle ORM.",
      inputSchema: {
        limit: z.number().int().min(1).max(20).optional().default(5),
      },
    },
    async ({ limit }) => {
      try {
        const runs = await db
          .select({
            id: schema.aiEvalRuns.id,
            runLabel: schema.aiEvalRuns.runLabel,
            datasetVersion: schema.aiEvalRuns.datasetVersion,
            retrievalMode: schema.aiEvalRuns.retrievalMode,
            judgeProvider: schema.aiEvalRuns.judgeProvider,
            judgeModel: schema.aiEvalRuns.judgeModel,
            recallAt3: schema.aiEvalRuns.recallAt3,
            recallAt5: schema.aiEvalRuns.recallAt5,
            mrr: schema.aiEvalRuns.mrr,
            avgFaithfulness: schema.aiEvalRuns.avgFaithfulness,
            avgTechnicalCorrectness: schema.aiEvalRuns.avgTechnicalCorrectness,
            avgPedagogicalClarity: schema.aiEvalRuns.avgPedagogicalClarity,
            avgLatencyMs: schema.aiEvalRuns.avgLatencyMs,
            casesTotal: schema.aiEvalRuns.casesTotal,
            casesPassed: schema.aiEvalRuns.casesPassed,
            createdAt: schema.aiEvalRuns.createdAt,
          })
          .from(schema.aiEvalRuns)
          .orderBy(desc(schema.aiEvalRuns.createdAt))
          .limit(limit ?? 5);

        if (runs.length === 0) {
          return toJsonToolResult({
            status: "not_yet_run",
            tableInitialized: true,
            totalRuns: 0,
            latest: null,
            runs: [],
            note: "ai_eval_runs is initialized cleanly; execute `npm run eval` or `npm run eval:retrieval` to record benchmark metrics.",
          });
        }

        return toJsonToolResult({
          status: "available",
          tableInitialized: true,
          totalRuns: runs.length,
          latest: runs[0],
          runs,
        });
      } catch {
        return toJsonToolResult({
          status: "not_yet_run",
          tableInitialized: false,
          totalRuns: 0,
          latest: null,
          runs: [],
        });
      }
    }
  );
}
