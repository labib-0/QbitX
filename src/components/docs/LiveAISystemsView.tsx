"use client";

import { useState } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  Cpu,
  Database,
  Download,
  GitBranch,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  Workflow,
  Zap,
} from "lucide-react";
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

interface LiveAISystemsViewProps {
  data: LiveSystemStatusPayload | null;
  loading?: boolean;
  onRefresh?: () => void;
  searchQuery?: string;
}

const STATUS_BADGE_MAP: Record<LiveSubsystemStatusKind, { label: string; classes: string }> = {
  active: {
    label: "Active",
    classes: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  },
  fallback: {
    label: "Fallback",
    classes: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  },
  "local-only": {
    label: "Local-Only",
    classes: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30",
  },
  unconfigured: {
    label: "Unconfigured",
    classes: "bg-muted text-muted-foreground border-border",
  },
};

export function LiveAISystemsView({
  data,
  loading = false,
  onRefresh,
  searchQuery = "",
}: LiveAISystemsViewProps) {
  const [explorerTab, setExplorerTab] = useState<"langgraph" | "mcp" | "workflows" | "aidlc">(
    "langgraph"
  );
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"json" | "csv" | null>(null);

  const handleExportTelemetry = async (format: "json" | "csv") => {
    setExportingFormat(format);
    setExportNote(null);
    try {
      const res = await fetch(`/api/docs/export?format=${format}`);
      if (res.status === 401) {
        setExportNote("Sign in as any QbitX user to download aggregated telemetry exports.");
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
      <div className="p-8 rounded-3xl bg-card border border-border flex flex-col items-center justify-center gap-3 text-center">
        <RefreshCw className={`h-6 w-6 text-sky-500 ${loading ? "animate-spin" : ""}`} />
        <p className="text-sm font-medium text-foreground">
          {loading ? "Probing live QbitX AI subsystems..." : "Live system telemetry unavailable."}
        </p>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="px-4 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold"
          >
            Retry Live Probe
          </button>
        )}
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredSubsystems = data.subsystems.filter((sub) => {
    if (!q) return true;
    return (
      sub.name.toLowerCase().includes(q) ||
      sub.category.toLowerCase().includes(q) ||
      sub.status.toLowerCase().includes(q) ||
      sub.detail.toLowerCase().includes(q)
    );
  });

  const tok = data.tokenOptimization;
  const splitTotal = Math.max(
    1,
    tok.routingSplit.cheap + tok.routingSplit.flagship + tok.routingSplit.local
  );
  const naiveEval = data.evaluations.comparison.naive;
  const hybridEval = data.evaluations.comparison.hybrid;

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <section className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sky-500 text-xs font-bold font-mono uppercase tracking-wider">
              <Activity className="h-4 w-4" />
              <span>Real-Time Server Telemetry</span>
            </div>
            <h2 className="text-2xl font-bold text-foreground font-heading">
              Live AI Systems, Optimization &amp; Evaluation Matrix
            </h2>
            <p className="text-xs text-muted-foreground">
              Runtime Profile:{" "}
              <span className="font-mono font-bold text-foreground">{data.runtimeProfile.mode}</span>{" "}
              · Node {data.runtimeProfile.nodeVersion} · Next.js {data.runtimeProfile.nextVersion} ·{" "}
              <span suppressHydrationWarning>
                Checked {new Date(data.checkedAt).toLocaleTimeString()}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleExportTelemetry("csv")}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-bold transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-emerald-500" />
              <span>{exportingFormat === "csv" ? "Exporting..." : "Export CSV"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportTelemetry("json")}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-bold transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-sky-500" />
              <span>{exportingFormat === "json" ? "Exporting..." : "Export JSON"}</span>
            </button>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-bold transition-colors"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-sky-500 ${loading ? "animate-spin" : ""}`} />
                <span>Refresh Live Probes</span>
              </button>
            )}
          </div>
        </div>

        {exportNote && (
          <div className="px-3.5 py-2 rounded-xl bg-muted/50 border border-border text-xs text-muted-foreground">
            {exportNote}
          </div>
        )}

        <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-start gap-2.5 text-xs text-foreground">
          <ShieldCheck className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Inference Model Policy:</span>{" "}
            <span className="text-muted-foreground">{data.evaluations.fineTuningStatus}</span>
          </div>
        </div>
      </section>

      {/* 1. Subsystem Verification Matrix */}
      <section className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h3 className="text-lg font-bold text-foreground font-heading flex items-center gap-2">
              <Cpu className="h-5 w-5 text-emerald-500" />
              <span>Subsystem Verification Matrix</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Honest server-side probes reflecting real database, API key, and localhost orchestrator state.
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            {filteredSubsystems.length} modules
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredSubsystems.map((sub) => {
            const badge = STATUS_BADGE_MAP[sub.status];
            return (
              <div
                key={sub.id}
                className="p-4 rounded-2xl border border-border/80 bg-muted/20 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">{sub.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{sub.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Token Optimization & Cost Panel */}
      <section className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-4">
          <div>
            <h3 className="text-lg font-bold text-foreground font-heading flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              <span>Token Optimization &amp; Telemetry Pipeline</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Aggregated strictly from PostgreSQL <code className="font-mono">ai_usage_logs</code> (live inferences only; {tok.demoCallsExcludedCount} DemoAI call(s) excluded).
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-foreground">
            {tok.rollingMemorySessionsCount} Rolling Memory Session(s)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/70">
            <div className="text-[11px] text-muted-foreground">Live LLM Calls</div>
            <div className="text-xl font-extrabold font-mono text-foreground mt-1">
              {tok.totalLiveCalls}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/70">
            <div className="text-[11px] text-muted-foreground">Gemini Cached Tokens</div>
            <div className="text-xl font-extrabold font-mono text-emerald-500 mt-1">
              {tok.cachedTokensSaved}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/70">
            <div className="text-[11px] text-muted-foreground">Deduped Chunks Saved</div>
            <div className="text-xl font-extrabold font-mono text-sky-500 mt-1">
              {tok.dedupedChunksSaved}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/70">
            <div className="text-[11px] text-muted-foreground">Avg Latency</div>
            <div className="text-xl font-extrabold font-mono text-foreground mt-1">
              {tok.avgLatencyMs}ms
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/70">
            <div className="text-[11px] text-muted-foreground">Total I/O Tokens</div>
            <div className="text-lg font-extrabold font-mono text-foreground mt-1">
              {tok.totalInputTokens + tok.totalOutputTokens}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-muted/30 border border-border/70">
            <div className="text-[11px] text-muted-foreground">Est. Cloud Cost</div>
            <div className="text-xl font-extrabold font-mono text-foreground mt-1">
              ${tok.totalEstimatedCostUsd.toFixed(4)}
            </div>
          </div>
        </div>

        {/* Routing Split Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-foreground">
              Complexity Routing Split (Cheap vs. Flagship vs. Local Ollama)
            </span>
            <span className="font-mono text-muted-foreground">
              Cheap: {tok.routingSplit.cheap} · Flagship: {tok.routingSplit.flagship} · Local:{" "}
              {tok.routingSplit.local}
            </span>
          </div>
          <div className="h-3 rounded-full bg-muted overflow-hidden flex">
            <div
              className="bg-emerald-500 h-full transition-all"
              style={{
                width: `${tok.totalLiveCalls > 0 ? Math.round((tok.routingSplit.cheap / splitTotal) * 100) : 0}%`,
              }}
              title="Cheap-Model Routing"
            />
            <div
              className="bg-sky-500 h-full transition-all"
              style={{
                width: `${tok.totalLiveCalls > 0 ? Math.round((tok.routingSplit.flagship / splitTotal) * 100) : 0}%`,
              }}
              title="Flagship Model"
            />
            <div
              className="bg-indigo-500 h-full transition-all"
              style={{
                width: `${tok.totalLiveCalls > 0 ? Math.round((tok.routingSplit.local / splitTotal) * 100) : 0}%`,
              }}
              title="Local Ollama"
            />
          </div>
          {tok.totalLiveCalls === 0 && (
            <p className="text-xs text-muted-foreground">
              No live cloud or local Ollama API calls have been logged yet. Set a provider key or{" "}
              <code className="font-mono">OLLAMA_BASE_URL</code> and chat with QbitX AI Tutor to
              populate live token telemetry.
            </p>
          )}
        </div>

        {/* Recharts Visualization: Live Routing Split & Descriptive Telemetry Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-muted/20 border border-border/70 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-sky-500" />
                <span>LLM Routing Split &amp; Token Savings</span>
              </h4>
              <span className="text-[11px] font-mono text-muted-foreground">
                ai_usage_logs (n={data.statistics?.usageLatencyMs.n ?? tok.totalLiveCalls})
              </span>
            </div>

            {tok.totalLiveCalls === 0 ? (
              <div className="h-[220px] flex items-center justify-center rounded-xl border border-dashed border-border/70 text-xs text-muted-foreground px-4 text-center">
                Waiting for live LLM telemetry rows in PostgreSQL ai_usage_logs.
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
                      { label: "Cheap Route", count: tok.routingSplit.cheap, fill: "#10b981" },
                      { label: "Flagship", count: tok.routingSplit.flagship, fill: "#0ea5e9" },
                      { label: "Local Ollama", count: tok.routingSplit.local, fill: "#6366f1" },
                    ]}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="count" name="Calls" radius={[6, 6, 0, 0]}>
                      <Cell fill="#10b981" />
                      <Cell fill="#0ea5e9" />
                      <Cell fill="#6366f1" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Descriptive Latency & Token Statistics */}
          <div className="p-4 rounded-2xl bg-muted/20 border border-border/70 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                <span>Descriptive Latency &amp; RAG Lift Stats (SQL/TS)</span>
              </h4>
              <span className="text-[11px] font-mono text-muted-foreground">
                Pure Math (Zero ML)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
              <div className="p-2.5 rounded-xl bg-card border border-border/70">
                <div className="text-[10px] text-muted-foreground">Sample Size (n)</div>
                <div className="font-bold text-foreground mt-0.5">
                  {data.statistics?.usageLatencyMs.n ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-card border border-border/70">
                <div className="text-[10px] text-muted-foreground">Mean Latency</div>
                <div className="font-bold text-foreground mt-0.5">
                  {data.statistics ? `${data.statistics.usageLatencyMs.mean}ms` : "0ms"}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-card border border-border/70">
                <div className="text-[10px] text-muted-foreground">Median (p50)</div>
                <div className="font-bold text-sky-500 mt-0.5">
                  {data.statistics ? `${data.statistics.usageLatencyMs.p50}ms` : "0ms"}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-card border border-border/70">
                <div className="text-[10px] text-muted-foreground">p95 / StdDev</div>
                <div className="font-bold text-amber-500 mt-0.5">
                  {data.statistics
                    ? `${data.statistics.usageLatencyMs.p95} / ${data.statistics.usageLatencyMs.sampleStdDev}`
                    : "0 / 0"}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-card border border-border/70 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                Hybrid vs. Naive RAG Relative Lift:
              </span>
              {data.statistics?.ragLift &&
              (data.statistics.ragLift.recallAt3LiftPct !== null ||
                data.statistics.ragLift.mrrLiftPct !== null) ? (
                <span className="font-bold text-emerald-500">
                  Recall@3:{" "}
                  {data.statistics.ragLift.recallAt3LiftPct !== null
                    ? `${data.statistics.ragLift.recallAt3LiftPct >= 0 ? "+" : ""}${data.statistics.ragLift.recallAt3LiftPct}%`
                    : "N/A"}{" "}
                  · MRR:{" "}
                  {data.statistics.ragLift.mrrLiftPct !== null
                    ? `${data.statistics.ragLift.mrrLiftPct >= 0 ? "+" : ""}${data.statistics.ragLift.mrrLiftPct}%`
                    : "N/A"}
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Run both Naive &amp; Hybrid evals to compute lift
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. RAG & Evaluation Benchmarks Panel */}
      <section className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-4">
          <div>
            <h3 className="text-lg font-bold text-foreground font-heading flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-500" />
              <span>RAG &amp; Evaluation Benchmarks (Naive vs. Hybrid RRF)</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Powered directly by <code className="font-mono">ai_eval_runs</code> against{" "}
              <code className="font-mono">{data.evaluations.datasetPath}</code>
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            {data.evaluations.totalRunsRecorded} recorded run(s)
          </span>
        </div>

        {!naiveEval && !hybridEval ? (
          <div className="p-5 rounded-2xl bg-muted/30 border border-border/70 text-xs text-muted-foreground space-y-1.5">
            <p className="font-bold text-foreground">No evaluation benchmark runs persisted yet.</p>
            <p>
              Execute <code className="font-mono px-1.5 py-0.5 rounded bg-muted">npm run eval</code>{" "}
              (or{" "}
              <code className="font-mono px-1.5 py-0.5 rounded bg-muted">npm run eval:retrieval</code>
              ) locally to compute real Recall@3, Recall@5, MRR, and LLM-as-a-Judge scores.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-muted/20 border border-border/70 space-y-2">
              <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-purple-500" />
                <span>Naive RAG vs. Hybrid RAG (Recall@3, Recall@5, MRR)</span>
              </div>
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer
                  width="100%"
                  height={220}
                  initialDimension={{ width: 620, height: 220 }}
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
                    margin={{ top: 10, right: 16, left: -10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="naive" name="Naive RAG" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="hybrid" name="Hybrid RRF" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2.5 px-3">Retrieval Mode</th>
                    <th className="py-2.5 px-3">Recall@3</th>
                    <th className="py-2.5 px-3">Recall@5</th>
                    <th className="py-2.5 px-3">MRR</th>
                    <th className="py-2.5 px-3">Passed</th>
                    <th className="py-2.5 px-3">Latency</th>
                    <th className="py-2.5 px-3">Faithfulness</th>
                    <th className="py-2.5 px-3">Tech Accuracy</th>
                    <th className="py-2.5 px-3">Clarity</th>
                    <th className="py-2.5 px-3">Judge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 font-mono">
                  {[naiveEval, hybridEval]
                    .filter((row): row is EvalRunSnapshot => Boolean(row))
                    .map((row) => (
                      <tr key={row.id} className="hover:bg-muted/20">
                        <td className="py-3 px-3 font-bold uppercase text-foreground">
                          {row.retrievalMode}
                        </td>
                        <td className="py-3 px-3">{row.recallAt3.toFixed(4)}</td>
                        <td className="py-3 px-3">{row.recallAt5.toFixed(4)}</td>
                        <td className="py-3 px-3 font-bold text-emerald-500">
                          {row.mrr.toFixed(4)}
                        </td>
                        <td className="py-3 px-3">
                          {row.casesPassed}/{row.casesTotal}
                        </td>
                        <td className="py-3 px-3">{row.avgLatencyMs}ms</td>
                        <td className="py-3 px-3">
                          {row.avgFaithfulness !== null ? row.avgFaithfulness.toFixed(2) : "N/A"}
                        </td>
                        <td className="py-3 px-3">
                          {row.avgTechnicalCorrectness !== null
                            ? row.avgTechnicalCorrectness.toFixed(2)
                            : "N/A"}
                        </td>
                        <td className="py-3 px-3">
                          {row.avgPedagogicalClarity !== null
                            ? row.avgPedagogicalClarity.toFixed(2)
                            : "N/A"}
                        </td>
                        <td className="py-3 px-3 text-muted-foreground">{row.judgeProvider}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* 4. Interactive Architecture, LangGraph, MCP & AI-DLC Explorer */}
      <section className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-4">
          <h3 className="text-lg font-bold text-foreground font-heading flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-sky-500" />
            <span>Architecture, LangGraph &amp; MCP Explorer</span>
          </h3>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "langgraph", label: "LangGraph Topology", icon: Bot },
                { id: "mcp", label: "MCP Tools & Resources", icon: Terminal },
                { id: "workflows", label: "EventBus & Bridges", icon: Workflow },
                { id: "aidlc", label: "AI-DLC Workflow", icon: Layers },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setExplorerTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    explorerTab === item.id
                      ? "bg-sky-500 text-white"
                      : "bg-muted/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {explorerTab === "langgraph" && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-muted/30 border border-border/70 flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-lg bg-card border border-border font-bold">
                START
              </span>
              <span>-&gt;</span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-bold">
                supervisor (Zod Intent, maxHops={data.topology.langgraph.maxHops})
              </span>
              <span>-&gt;</span>
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                tutor | debugger | career_coach
              </span>
              <span>-&gt;</span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold">
                END
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Endpoint: <code className="font-mono">{data.topology.langgraph.endpoint}</code>{" "}
              (supports JSON &amp; SSE streaming with recursionLimit=
              {data.topology.langgraph.recursionLimit}). Every specialist delegates through Phase 1{" "}
              <code className="font-mono">aiRouter</code>.
            </p>
          </div>
        )}

        {explorerTab === "mcp" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-muted/20 border border-border space-y-2">
              <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Database className="h-4 w-4 text-sky-500" />
                <span>Registered Tools ({data.topology.mcp.tools.length})</span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {data.topology.mcp.tools.map((t) => (
                  <li key={t.name} className="p-2 rounded-xl bg-card border border-border/60">
                    <span className="font-mono font-bold text-foreground">{t.name}</span>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{t.description}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-muted/20 border border-border space-y-3">
              <div className="text-xs font-bold text-foreground">
                Resources ({data.topology.mcp.resources.length}) &amp; Transports
              </div>
              <ul className="space-y-1.5 text-xs">
                {data.topology.mcp.resources.map((r) => (
                  <li key={r.uri} className="p-2 rounded-xl bg-card border border-border/60 font-mono">
                    {r.uri}
                  </li>
                ))}
              </ul>
              <div className="text-[11px] text-muted-foreground space-y-1 pt-1">
                <div>
                  Streamable HTTP: <code className="font-mono">{data.topology.mcp.httpEndpoint}</code>
                </div>
                <div>
                  Local CLI: <code className="font-mono">{data.topology.mcp.stdioCommand}</code>
                </div>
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
                  className="p-3.5 rounded-2xl bg-muted/20 border border-border/70 space-y-1"
                >
                  <div className="font-mono text-xs font-bold text-sky-500">{rule.eventType}</div>
                  <p className="text-[11px] text-muted-foreground">{rule.description}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Inbound HMAC Webhook Receiver:{" "}
              <code className="font-mono">{data.topology.workflows.n8nWebhookEndpoint}</code>
            </p>
          </div>
        )}

        {explorerTab === "aidlc" && (
          <div className="p-4 rounded-2xl bg-muted/20 border border-border space-y-2 text-xs text-muted-foreground">
            <div>
              <strong className="text-foreground">Constitution:</strong>{" "}
              <code className="font-mono">{data.topology.aidlc.constitution}</code>
            </div>
            <div>
              <strong className="text-foreground">Spec-Kit Artifacts:</strong>{" "}
              <code className="font-mono">{data.topology.aidlc.specsDir}</code>
            </div>
            <div>
              <strong className="text-foreground">Branch Promotion:</strong>{" "}
              <code className="font-mono">{data.topology.aidlc.branches}</code>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
