import { NextRequest, NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { getAIUsageSummary } from "@/lib/ai";
import { getLifecycleDescriptiveAnalytics } from "@/lib/evals";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

const MAX_EXPORT_BYTES = 2_000_000;

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Mitigate spreadsheet formula injection when opened in Excel/Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  try {
    await ensureDbSchema();
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "docs:export",
      userId: user.id,
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const rawFormat = (request.nextUrl.searchParams.get("format") || "json").trim().toLowerCase();
    if (rawFormat !== "json" && rawFormat !== "csv") {
      return badRequestResponse(
        new Error("Invalid format query parameter. Supported formats: json, csv"),
        "GET /api/docs/export"
      );
    }

    const [usageSummary, providerAggs, evalRows, statistics] = await Promise.all([
      getAIUsageSummary(),
      db
        .select({
          provider: schema.aiUsageLogs.provider,
          calls: sql<number>`count(*)::int`,
          inputTokens: sql<number>`coalesce(sum(${schema.aiUsageLogs.inputTokens}), 0)::int`,
          outputTokens: sql<number>`coalesce(sum(${schema.aiUsageLogs.outputTokens}), 0)::int`,
          cachedTokens: sql<number>`coalesce(sum(${schema.aiUsageLogs.cachedTokens}), 0)::int`,
          avgLatencyMs: sql<number>`coalesce(round(avg(${schema.aiUsageLogs.latencyMs})), 0)::int`,
          estimatedCostUsd: sql<number>`coalesce(sum(${schema.aiUsageLogs.estimatedCostUsd}), 0)::real`,
        })
        .from(schema.aiUsageLogs)
        .where(eq(schema.aiUsageLogs.isDemo, false))
        .groupBy(schema.aiUsageLogs.provider),
      db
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
        .limit(100),
      getLifecycleDescriptiveAnalytics(),
    ]);

    const normalizedEvalRows = evalRows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    }));

    const exportedAt = new Date().toISOString();

    if (rawFormat === "csv") {
      const headers = [
        "record_type",
        "name_or_label",
        "mode_or_provider",
        "sample_or_call_count",
        "recall_at_3",
        "recall_at_5",
        "mrr",
        "avg_or_mean_latency_ms",
        "p50_latency_ms",
        "p95_latency_ms",
        "sample_std_dev_ms",
        "input_tokens",
        "output_tokens",
        "cached_tokens",
        "estimated_cost_usd",
        "cases_passed",
        "cases_total",
        "created_at",
      ];

      const csvLines: string[] = [headers.join(",")];

      csvLines.push(
        [
          "usage_descriptive_stats",
          "all_live_llm_calls",
          "aggregated",
          statistics.usageLatencyMs.n,
          "",
          "",
          "",
          statistics.usageLatencyMs.mean,
          statistics.usageLatencyMs.p50,
          statistics.usageLatencyMs.p95,
          statistics.usageLatencyMs.sampleStdDev,
          usageSummary.totalInputTokens,
          usageSummary.totalOutputTokens,
          usageSummary.totalCachedTokens,
          usageSummary.totalEstimatedCostUsd,
          "",
          "",
          exportedAt,
        ]
          .map(escapeCsvCell)
          .join(",")
      );

      for (const p of providerAggs) {
        csvLines.push(
          [
            "usage_by_provider",
            p.provider,
            "live",
            p.calls,
            "",
            "",
            "",
            p.avgLatencyMs,
            "",
            "",
            "",
            p.inputTokens,
            p.outputTokens,
            p.cachedTokens,
            Number(Number(p.estimatedCostUsd || 0).toFixed(6)),
            "",
            "",
            exportedAt,
          ]
            .map(escapeCsvCell)
            .join(",")
        );
      }

      for (const r of normalizedEvalRows) {
        csvLines.push(
          [
            "eval_run",
            r.runLabel,
            r.retrievalMode,
            r.casesTotal,
            r.recallAt3,
            r.recallAt5,
            r.mrr,
            r.avgLatencyMs,
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            r.casesPassed,
            r.casesTotal,
            r.createdAt,
          ]
            .map(escapeCsvCell)
            .join(",")
        );
      }

      let csvBody = `${csvLines.join("\n")}\n`;
      if (Buffer.byteLength(csvBody, "utf8") > MAX_EXPORT_BYTES) {
        csvBody = csvBody.slice(0, MAX_EXPORT_BYTES);
      }

      return attachRateLimitHeaders(
        new NextResponse(csvBody, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="qbitx-ai-telemetry-summary.csv"',
            "Cache-Control": "no-store",
          },
        }),
        state
      );
    }

    const payload = {
      success: true,
      exportedAt,
      privacyScope: "aggregated_non_pii",
      usageSummary: {
        ...usageSummary,
        providerTotals: providerAggs.map((p) => ({
          ...p,
          estimatedCostUsd: Number(Number(p.estimatedCostUsd || 0).toFixed(6)),
        })),
      },
      evalRuns: normalizedEvalRows,
      statistics,
    };

    const jsonText = JSON.stringify(payload, null, 2);
    if (Buffer.byteLength(jsonText, "utf8") > MAX_EXPORT_BYTES) {
      // Trim historical eval runs if payload ever approaches Vercel size ceiling
      const compactPayload = {
        ...payload,
        evalRuns: normalizedEvalRows.slice(0, 20),
        truncated: true,
      };
      return attachRateLimitHeaders(
        new NextResponse(JSON.stringify(compactPayload, null, 2), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": 'attachment; filename="qbitx-ai-telemetry-summary.json"',
            "Cache-Control": "no-store",
          },
        }),
        state
      );
    }

    return attachRateLimitHeaders(
      new NextResponse(jsonText, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": 'attachment; filename="qbitx-ai-telemetry-summary.json"',
          "Cache-Control": "no-store",
        },
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "GET /api/docs/export");
  }
}
