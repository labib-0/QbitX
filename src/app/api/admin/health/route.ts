import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, sql } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";
import { getStorageMode, isS3StorageConfigured } from "@/server/storage";
import { getBillingMode } from "@/server/billing";
import { getRateLimitBackend } from "@/server/http/rate-limit";
import { getRealtimeSubscriberCount } from "@/server/realtime/broker";
import { isProviderConfigured } from "@/lib/ai";

function detectActiveAIProvider() {
  if (isProviderConfigured("gemini")) {
    return { mode: "live", provider: "Google Gemini", configured: true };
  }
  if (isProviderConfigured("openai")) {
    return { mode: "live", provider: "OpenAI (gpt-4o-mini)", configured: true };
  }
  if (isProviderConfigured("claude")) {
    return { mode: "live", provider: "Anthropic Claude", configured: true };
  }
  if (isProviderConfigured("deepseek")) {
    return { mode: "live", provider: "DeepSeek", configured: true };
  }
  if (isProviderConfigured("kimi")) {
    return { mode: "live", provider: "Kimi / Moonshot", configured: true };
  }
  if (isProviderConfigured("ollama")) {
    return { mode: "live", provider: "Local Ollama", configured: true };
  }
  return { mode: "demo", provider: "DemoAIProvider (Built-in Pedagogical Fallback)", configured: false };
}

export async function GET() {
  try {
    await requireAdmin();

    const start = performance.now();
    await db.execute(sql`SELECT 1`);
    const dbLatencyMs = Math.max(1, Math.round(performance.now() - start));

    let migrationCount = 0;
    try {
      const migRes = (await db.execute(sql`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`)) as
        | { rows?: Array<{ count?: number | string }> }
        | Array<{ count?: number | string }>;
      const rows = Array.isArray(migRes) ? migRes : migRes.rows;
      migrationCount = Number(rows?.[0]?.count ?? 0);
    } catch {
      migrationCount = 0;
    }

    const [{ totalRules }] = await db
      .select({ totalRules: sql<number>`count(*)::int` })
      .from(schema.automationRules);
    const [{ failedJobs }] = await db
      .select({ failedJobs: sql<number>`count(*)::int` })
      .from(schema.automationJobs)
      .where(sql`${schema.automationJobs.status} = 'failed'`);
    const [{ totalJobs }] = await db
      .select({ totalJobs: sql<number>`count(*)::int` })
      .from(schema.automationJobs);
    const [{ totalUsers }] = await db
      .select({ totalUsers: sql<number>`count(*)::int` })
      .from(schema.users);

    let lastCronRun: typeof schema.cronRuns.$inferSelect | null = null;
    try {
      const latestRuns = await db
        .select()
        .from(schema.cronRuns)
        .orderBy(desc(schema.cronRuns.startedAt))
        .limit(1);
      lastCronRun = latestRuns[0] || null;
    } catch {
      lastCronRun = null;
    }

    const aiStatus = detectActiveAIProvider();
    const isNeonProd = !!(
      process.env.DATABASE_URL &&
      !process.env.DATABASE_URL.includes("sample-pooler") &&
      process.env.ALLOW_PGLITE_TEST !== "true"
    );

    const memoryUsageMb = Math.round(process.memoryUsage().rss / (1024 * 1024));

    return NextResponse.json({
      success: true,
      data: {
        status: dbLatencyMs < 500 && failedJobs === 0 ? "healthy" : "degraded",
        checkedAt: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        memoryUsageMb,
        nodeVersion: process.version,
        database: {
          connected: true,
          latencyMs: dbLatencyMs,
          driver: isNeonProd ? "Neon Serverless PostgreSQL" : "Embedded PGlite (Local PostgreSQL)",
          appliedMigrations: migrationCount,
          usersCount: totalUsers,
        },
        aiEngine: aiStatus,
        automationQueue: {
          status: failedJobs > 0 ? "attention" : "healthy",
          rulesCount: totalRules,
          jobsCount: totalJobs,
          failedJobsCount: failedJobs,
        },
        infrastructure: {
          storageMode: getStorageMode(),
          bucketConfigured: isS3StorageConfigured(),
          billingMode: getBillingMode(),
          rateLimitBackend: getRateLimitBackend(),
          realtimeTransport: "Server-Sent Events (SSE)",
          activeRealtimeSubscribers: getRealtimeSubscriberCount(),
        },
        cron: {
          lastRun: lastCronRun
            ? {
                id: lastCronRun.id,
                jobName: lastCronRun.jobName,
                triggerSource: lastCronRun.triggerSource,
                status: lastCronRun.status,
                processedJobs: lastCronRun.processedJobs,
                interventionsCreated: lastCronRun.interventionsCreated,
                remindersSent: lastCronRun.remindersSent,
                tokensPruned: lastCronRun.tokensPruned,
                summary: lastCronRun.summary,
                startedAt: lastCronRun.startedAt.toISOString(),
                finishedAt: lastCronRun.finishedAt.toISOString(),
              }
            : null,
        },
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/admin/health");
  }
}
