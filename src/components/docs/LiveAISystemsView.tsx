"use client";

import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LifecycleDescriptiveAnalytics } from "@/lib/evals/stats";

export type LiveSubsystemStatusKind = "active" | "fallback" | "local-only" | "unconfigured";

export interface EvalRunSnapshot {
  id: string;
  runLabel: string;
  datasetVersion: string;
  retrievalMode: string;
  judgeProvider: string;
  judgeModel: string;
  recallAt3: number;
  recallAt5: number;
  mrr: number;
  avgFaithfulness: number | null;
  avgTechnicalCorrectness: number | null;
  avgPedagogicalClarity: number | null;
  avgLatencyMs: number;
  casesTotal: number;
  casesPassed: number;
  createdAt: string;
}

export interface LiveSystemStatusPayload {
  success: boolean;
  checkedAt: string;
  runtimeProfile: {
    mode: "vercel-hobby" | "localhost-showcase";
    isVercel: boolean;
    vercelEnv: string | null;
    nodeVersion: string;
    nextVersion: string;
    limits: {
      maxRequestBodyBytes: number;
      maxDurationSeconds: number;
      maxBundleMb: number;
      cronSchedule: string;
    };
  };
  subsystems: Array<{
    id: string;
    name: string;
    category: string;
    status: LiveSubsystemStatusKind;
    detail: string;
    metrics?: Record<string, string | number | boolean>;
  }>;
  tokenOptimization: {
    totalLiveCalls: number;
    demoCallsExcludedCount: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    cachedTokensSaved: number;
    cacheHitsCount: number;
    dedupedChunksSaved: number;
    avgLatencyMs: number;
    totalEstimatedCostUsd: number;
    rollingMemorySessionsCount: number;
    aiConversationsCount?: number;
    routingSplit: {
      cheap: number;
      flagship: number;
      local: number;
    };
    byProvider: Array<{
      provider: string;
      calls: number;
      avgLatencyMs: number;
      costUsd: number;
    }>;
  };
  evaluations: {
    fineTuningStatus: string;
    datasetPath: string;
    totalRunsRecorded: number;
    comparison: {
      naive: EvalRunSnapshot | null;
      hybrid: EvalRunSnapshot | null;
    };
    recentRuns: EvalRunSnapshot[];
  };
  statistics?: LifecycleDescriptiveAnalytics;
  topology: {
    langgraph: {
      nodes: string[];
      maxHops: number;
      recursionLimit: number;
      endpoint: string;
    };
    mcp: {
      httpEndpoint: string;
      stdioCommand: string;
      tools: Array<{ name: string; description: string }>;
      resources: Array<{ uri: string; name: string }>;
    };
    workflows: {
      triggers: Array<{ id: string; eventType: string; description: string }>;
      n8nWebhookEndpoint: string;
    };
    aidlc: {
      constitution: string;
      specsDir: string;
      branches: string;
    };
  };
}

interface LiveAISystemsViewProps {
  data: LiveSystemStatusPayload | null;
  loading?: boolean;
  onRefresh?: () => void;
}

const STATUS_DOT: Record<LiveSubsystemStatusKind, { label: string; dot: string }> = {
  active: { label: "Active", dot: "bg-emerald-500" },
  fallback: { label: "Fallback", dot: "bg-amber-500" },
  "local-only": { label: "Local-only", dot: "bg-slate-400" },
  unconfigured: { label: "Unconfigured", dot: "bg-slate-300 dark:bg-slate-600" },
};

const CATEGORY_LABEL: Record<string, string> = {
  database: "Data",
  rag: "RAG",
  llm: "LLM",
  agents: "Agents",
  mcp: "Protocol",
  workflows: "Workflows",
  orchestrator: "Bridges",
};

export function LiveAISystemsView({
  data,
  loading = false,
  onRefresh,
}: LiveAISystemsViewProps) {
  const [explorerTab, setExplorerTab] = useState<
    "langgraph" | "dual_ai" | "mcp" | "workflows" | "aidlc"
  >("langgraph");
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"json" | "csv" | null>(null);

  const handleExportTelemetry = async (format: "json" | "csv") => {
    setExportingFormat(format);
    setExportNote(null);
    try {
      const res = await fetch(`/api/docs/export?format=${format}`);
      if (res.status === 401) {
        setExportNote("Sign in to download aggregated telemetry exports.");
        return;
      }
      if (!res.ok) {
        setExportNote(`Export failed (HTTP ${res.status}).`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `qbitx-ai-telemetry-summary.${format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportNote(`Downloaded qbitx-ai-telemetry-summary.${format}`);
    } catch {
      setExportNote("Unable to reach telemetry export endpoint.");
    } finally {
      setExportingFormat(null);
    }
  };

  if (!data) {
    return (
      <div className="max-w-6xl mx-auto py-16 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col items-center justify-center gap-3 text-center">
        <RefreshCw className={`h-5 w-5 text-slate-500 ${loading ? "animate-spin" : ""}`} />
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {loading ? "Probing live subsystems..." : "Live system telemetry unavailable."}
        </p>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            Retry probe
          </button>
        )}
      </div>
    );
  }

  const tok = data.tokenOptimization;
  const naiveEval = data.evaluations.comparison.naive;
  const hybridEval = data.evaluations.comparison.hybrid;
  const dbSub = data.subsystems.find((s) => s.id === "db-postgres");
  const ragSub = data.subsystems.find((s) => s.id === "rag-hybrid");

  const dbLatency = Number(dbSub?.metrics?.latencyMs ?? 0);
  const pgvectorOn = Boolean(dbSub?.metrics?.pgvectorEnabled);
  const ragDocs = Number(ragSub?.metrics?.documents ?? 0);
  const ragChunks = Number(ragSub?.metrics?.chunks ?? 0);

  return (
    <div className="max-w-6xl mx-auto space-y-10">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-medium text-sky-700 dark:text-sky-400">
            Observability · Node {data.runtimeProfile.nodeVersion} · Next.js {data.runtimeProfile.nextVersion}
          </p>
          <h2 className="text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
            Live AI Systems
          </h2>
          <p className="text-xs text-slate-500 font-mono" suppressHydrationWarning>
            Last probed {new Date(data.checkedAt).toLocaleTimeString()} · zero simulated metrics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportTelemetry("csv")}
            disabled={exportingFormat !== null}
            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>{exportingFormat === "csv" ? "Exporting..." : "Export CSV"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportTelemetry("json")}
            disabled={exportingFormat !== null}
            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>{exportingFormat === "json" ? "Exporting..." : "Export JSON"}</span>
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-sky-600 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {exportNote && (
        <p className="text-xs text-slate-600 dark:text-slate-400 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2">
          {exportNote}
        </p>
      )}

      {/* 1. Minimal KPI Metric Strip (Borderless grid divided by hairlines) */}
      <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 dark:divide-slate-800 border-y border-slate-200/80 dark:border-slate-800 py-5">
        <div className="py-2 md:py-0 md:px-5 first:md:pl-0 space-y-1">
          <div className="text-xs text-slate-500">Runtime Mode</div>
          <div className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
            {data.runtimeProfile.mode === "vercel-hobby" ? "Vercel Hobby" : "Localhost"}
          </div>
          <div className="text-xs font-mono text-slate-500">max {data.runtimeProfile.limits.maxDurationSeconds}s</div>
        </div>

        <div className="py-2 md:py-0 md:px-5 space-y-1">
          <div className="text-xs text-slate-500">RAG Knowledge Base</div>
          <div className="text-lg font-semibold font-mono text-slate-950 dark:text-white tabular-nums">
            {ragDocs} docs
          </div>
          <div className="text-xs font-mono text-slate-500 tabular-nums">{ragChunks} chunks</div>
        </div>

        <div className="py-2 md:py-0 md:px-5 space-y-1">
          <div className="text-xs text-slate-500">DB Latency</div>
          <div className="text-lg font-semibold font-mono text-slate-950 dark:text-white tabular-nums">
            {dbLatency > 0 ? `${dbLatency}ms` : "—"}
          </div>
          <div className="text-xs text-slate-500">
            {pgvectorOn ? "pgvector HNSW" : "JSONB cosine"}
          </div>
        </div>

        <div className="py-2 md:py-0 md:px-5 space-y-1">
          <div className="text-xs text-slate-500">Live Eval Runs</div>
          <div className="text-lg font-semibold font-mono text-slate-950 dark:text-white tabular-nums">
            {hybridEval ? `${hybridEval.casesPassed}/${hybridEval.casesTotal}` : "—"}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {data.evaluations.totalRunsRecorded} recorded
          </div>
        </div>

        <div className="py-2 md:py-0 md:px-5 last:md:pr-0 space-y-1">
          <div className="text-xs text-slate-500">Live AI Calls</div>
          <div className="text-lg font-semibold font-mono text-slate-950 dark:text-white tabular-nums">
            {tok.totalLiveCalls}
          </div>
          <div className="text-xs font-mono text-slate-500 tabular-nums">
            p50 {data.statistics ? `${data.statistics.usageLatencyMs.p50}ms` : "0ms"}
          </div>
        </div>
      </div>

      {/* 2. Subsystem Verification Matrix (Hairline Table) */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
              Subsystem Verification Matrix
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live server-side probes across database, LLM providers, agents, MCP, and workflow bridges.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {data.subsystems.length} modules
          </span>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 font-medium">
                <th className="py-2.5 px-4">Subsystem</th>
                <th className="py-2.5 px-4">Domain</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Runtime Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.subsystems.map((sub) => {
                const st = STATUS_DOT[sub.status];
                return (
                  <tr key={sub.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {sub.name}
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {CATEGORY_LABEL[sub.category] || sub.category}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 leading-relaxed min-w-[260px]">
                      {sub.detail}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. RAG & Evaluation Benchmarks */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
              RAG &amp; Evaluation Benchmarks
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Naive vs. Hybrid RRF persisted in <code className="font-mono">ai_eval_runs</code> · {data.evaluations.fineTuningStatus}
            </p>
          </div>
          {data.statistics?.ragLift &&
            (data.statistics.ragLift.recallAt3LiftPct !== null ||
              data.statistics.ragLift.mrrLiftPct !== null) && (
              <span className="font-mono text-xs font-medium text-sky-700 dark:text-sky-400 tabular-nums">
                Recall@3 lift{" "}
                {data.statistics.ragLift.recallAt3LiftPct !== null
                  ? `${data.statistics.ragLift.recallAt3LiftPct >= 0 ? "+" : ""}${data.statistics.ragLift.recallAt3LiftPct}%`
                  : "N/A"}{" "}
                · MRR lift{" "}
                {data.statistics.ragLift.mrrLiftPct !== null
                  ? `${data.statistics.ragLift.mrrLiftPct >= 0 ? "+" : ""}${data.statistics.ragLift.mrrLiftPct}%`
                  : "N/A"}
              </span>
            )}
        </div>

        {!naiveEval && !hybridEval ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-xs text-slate-500">
            No evaluation runs recorded yet. Run <code className="font-mono">npm run eval</code> to populate live Recall@3, Recall@5, MRR, and LLM-as-a-Judge scores.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Naive RAG vs. Hybrid RRF
              </div>
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer
                  width="100%"
                  height={220}
                  initialDimension={{ width: 520, height: 220 }}
                >
                  <BarChart
                    data={[
                      {
                        metric: "Recall@3",
                        naive: naiveEval?.recallAt3 ?? 0,
                        hybrid: hybridEval?.recallAt3 ?? 0,
                      },
                      {
                        metric: "Recall@5",
                        naive: naiveEval?.recallAt5 ?? 0,
                        hybrid: hybridEval?.recallAt5 ?? 0,
                      },
                      {
                        metric: "MRR",
                        naive: naiveEval?.mrr ?? 0,
                        hybrid: hybridEval?.mrr ?? 0,
                      },
                    ]}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="metric" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#e2e8f0",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#0f172a",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="naive" name="Naive RAG" fill="#0f172a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="hybrid" name="Hybrid RRF" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 font-medium">
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">R@3</th>
                    <th className="py-2.5 px-3">R@5</th>
                    <th className="py-2.5 px-3">MRR</th>
                    <th className="py-2.5 px-3">Faithful</th>
                    <th className="py-2.5 px-3">Tech</th>
                    <th className="py-2.5 px-3">Clarity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[naiveEval, hybridEval]
                    .filter((row): row is EvalRunSnapshot => Boolean(row))
                    .map((row) => (
                      <tr key={row.id}>
                        <td className="py-3 px-3 font-sans font-medium text-slate-900 dark:text-white capitalize">
                          {row.retrievalMode}
                        </td>
                        <td className="py-3 px-3">{row.recallAt3.toFixed(3)}</td>
                        <td className="py-3 px-3">{row.recallAt5.toFixed(3)}</td>
                        <td className="py-3 px-3 font-semibold text-sky-700 dark:text-sky-400">
                          {row.mrr.toFixed(3)}
                        </td>
                        <td className="py-3 px-3">
                          {row.avgFaithfulness !== null ? row.avgFaithfulness.toFixed(2) : "—"}
                        </td>
                        <td className="py-3 px-3">
                          {row.avgTechnicalCorrectness !== null
                            ? row.avgTechnicalCorrectness.toFixed(2)
                            : "—"}
                        </td>
                        <td className="py-3 px-3">
                          {row.avgPedagogicalClarity !== null
                            ? row.avgPedagogicalClarity.toFixed(2)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <div className="px-3 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                Dataset: <code className="font-mono">{data.evaluations.datasetPath}</code>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4. Token Optimization & Routing Telemetry */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
              Token Optimization &amp; Routing Telemetry
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregated strictly from <code className="font-mono">ai_usage_logs</code> ({tok.demoCallsExcludedCount} DemoAI call(s) excluded).
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {tok.rollingMemorySessionsCount} memory session{tok.rollingMemorySessionsCount === 1 ? "" : "s"}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Complexity Routing Split
              </span>
              <span className="font-mono text-slate-500 tabular-nums">
                n={data.statistics?.usageLatencyMs.n ?? tok.totalLiveCalls}
              </span>
            </div>

            {tok.totalLiveCalls === 0 ? (
              <div className="h-[220px] flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 px-4 text-center">
                No live LLM calls recorded yet.
              </div>
            ) : (
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer
                  width="100%"
                  height={220}
                  initialDimension={{ width: 420, height: 220 }}
                >
                  <BarChart
                    data={[
                      { label: "Cheap", count: tok.routingSplit.cheap },
                      { label: "Flagship", count: tok.routingSplit.flagship },
                      { label: "Local Ollama", count: tok.routingSplit.local },
                    ]}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#e2e8f0",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#0f172a",
                      }}
                    />
                    <Bar dataKey="count" name="Calls" radius={[4, 4, 0, 0]}>
                      <Cell fill="#0284c7" />
                      <Cell fill="#0f172a" />
                      <Cell fill="#64748b" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {[
              { label: "Mean latency", value: `${data.statistics?.usageLatencyMs.mean ?? tok.avgLatencyMs}ms` },
              { label: "Median latency (p50)", value: `${data.statistics?.usageLatencyMs.p50 ?? 0}ms` },
              { label: "p95 / sample std dev", value: `${data.statistics?.usageLatencyMs.p95 ?? 0}ms / ${data.statistics?.usageLatencyMs.sampleStdDev ?? 0}ms` },
              { label: "Input + output tokens", value: (tok.totalInputTokens + tok.totalOutputTokens).toLocaleString() },
              { label: "Gemini cached tokens saved", value: tok.cachedTokensSaved.toLocaleString() },
              { label: "Deduped chunks saved", value: String(tok.dedupedChunksSaved) },
              { label: "Estimated cloud cost", value: `$${tok.totalEstimatedCostUsd.toFixed(4)}` },
            ].map((row) => (
              <div key={row.label} className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-600 dark:text-slate-400">{row.label}</span>
                <span className="font-mono font-medium text-slate-950 dark:text-white tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Architecture & Protocol Explorer */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white pb-3">
            Architecture &amp; Protocol Explorer
          </h3>

          <div className="flex items-center gap-4 overflow-x-auto">
            {(
              [
                { id: "langgraph", label: "LangGraph Topology" },
                { id: "dual_ai", label: "Dual AI & Memory" },
                { id: "mcp", label: "MCP Server" },
                { id: "workflows", label: "EventBus & Bridges" },
                { id: "aidlc", label: "AI-DLC" },
              ] as const
            ).map((tab) => {
              const active = explorerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setExplorerTab(tab.id)}
                  className={`relative pb-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "text-sky-700 dark:text-sky-400"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-sky-600 dark:bg-sky-400"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-5 text-xs space-y-3">
          {explorerTab === "langgraph" && (
            <>
              <div className="flex flex-wrap items-center gap-2 font-mono text-slate-800 dark:text-slate-200">
                <span className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  START
                </span>
                <span className="text-slate-400">→</span>
                <span className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  supervisor (maxHops={data.topology.langgraph.maxHops})
                </span>
                <span className="text-slate-400">→</span>
                <span className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  tutor | debugger | career_coach
                </span>
                <span className="text-slate-400">→</span>
                <span className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  END
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Endpoint: <code className="font-mono">{data.topology.langgraph.endpoint}</code> · recursionLimit={data.topology.langgraph.recursionLimit}. Supports JSON and SSE streaming.
              </p>
            </>
          )}

          {explorerTab === "dual_ai" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 p-3.5 space-y-1">
                <div className="font-medium text-slate-900 dark:text-white">Global Quick Chat</div>
                <p className="text-slate-600 dark:text-slate-400">Mounted globally with zero-401 public preview and 1-click expand to /ai-mentor.</p>
              </div>
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 p-3.5 space-y-1">
                <div className="font-medium text-slate-900 dark:text-white">Full-Page /ai-mentor</div>
                <p className="text-slate-600 dark:text-slate-400">
                  {tok.aiConversationsCount ?? 0} persisted conversation thread(s) sharing Standard and Multi-Agent modes.
                </p>
              </div>
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 p-3.5 space-y-1">
                <div className="font-medium text-slate-900 dark:text-white">Learner Memory</div>
                <p className="text-slate-600 dark:text-slate-400">
                  {tok.rollingMemorySessionsCount} rolling session summary record(s) in ai_session_memories.
                </p>
              </div>
            </div>
          )}

          {explorerTab === "mcp" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="font-medium text-slate-900 dark:text-white">
                  Tools ({data.topology.mcp.tools.length})
                </div>
                <ul className="space-y-1.5">
                  {data.topology.mcp.tools.map((t) => (
                    <li
                      key={t.name}
                      className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-3 py-2"
                    >
                      <span className="font-mono font-medium text-slate-900 dark:text-white">{t.name}</span>
                      <p className="text-slate-500 mt-0.5">{t.description}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <div className="font-medium text-slate-900 dark:text-white">
                  Resources ({data.topology.mcp.resources.length}) &amp; Transports
                </div>
                <ul className="space-y-1.5 font-mono">
                  {data.topology.mcp.resources.map((r) => (
                    <li
                      key={r.uri}
                      className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-3 py-2 text-slate-800 dark:text-slate-200"
                    >
                      {r.uri}
                    </li>
                  ))}
                </ul>
                <div className="text-slate-600 dark:text-slate-400 font-mono space-y-1 pt-1">
                  <div>HTTP: {data.topology.mcp.httpEndpoint}</div>
                  <div>stdio: {data.topology.mcp.stdioCommand}</div>
                </div>
              </div>
            </div>
          )}

          {explorerTab === "workflows" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.topology.workflows.triggers.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-3 py-2.5 space-y-0.5"
                  >
                    <div className="font-mono font-medium text-sky-700 dark:text-sky-400">
                      {rule.eventType}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{rule.description}</p>
                  </div>
                ))}
              </div>
              <p className="text-slate-500 font-mono">
                HMAC inbound receiver: {data.topology.workflows.n8nWebhookEndpoint}
              </p>
            </div>
          )}

          {explorerTab === "aidlc" && (
            <div className="space-y-1.5 text-slate-600 dark:text-slate-400 font-mono">
              <div>Constitution: {data.topology.aidlc.constitution}</div>
              <div>Specs: {data.topology.aidlc.specsDir}</div>
              <div>Branches: {data.topology.aidlc.branches}</div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
