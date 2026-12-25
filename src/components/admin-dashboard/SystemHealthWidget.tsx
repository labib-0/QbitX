"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Database,
  Cpu,
  Workflow,
  RefreshCw,
  Play,
  AlertCircle,
  CheckCircle2,
  Server,
  Clock,
  ArrowUpRight,
} from "lucide-react";

interface HealthPayload {
  status: "healthy" | "degraded";
  checkedAt: string;
  uptimeSeconds: number;
  memoryUsageMb?: number;
  nodeVersion: string;
  database: {
    connected: boolean;
    latencyMs: number;
    driver: string;
    appliedMigrations: number;
    usersCount: number;
  };
  aiEngine: {
    mode: string;
    provider: string;
    configured: boolean;
  };
  automationQueue: {
    status: string;
    rulesCount: number;
    jobsCount: number;
    failedJobsCount: number;
  };
  infrastructure?: {
    storageMode: string;
    bucketConfigured: boolean;
    billingMode: string;
    rateLimitBackend: string;
    realtimeTransport: string;
    activeRealtimeSubscribers: number;
  };
  cron?: {
    lastRun: {
      id: string;
      jobName: string;
      triggerSource: string;
      status: string;
      processedJobs: number;
      interventionsCreated: number;
      remindersSent: number;
      tokensPruned: number;
      summary: string;
      startedAt: string;
      finishedAt: string;
    } | null;
  };
}

export function SystemHealthWidget() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningJobs, setRunningJobs] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/health", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load health telemetry");
      }
      setHealth(json.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Diagnostics unavailable");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadHealth();
    });
    return () => {
      active = false;
    };
  }, [loadHealth]);

  const handleRunAutomationJobs = async () => {
    setRunningJobs(true);
    setJobMessage(null);
    try {
      const res = await fetch("/api/automation/jobs", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to execute automation batch");
      }
      setJobMessage(
        `Batch scan completed: ${json.data?.executedCount ?? 0} automation tasks executed.`
      );
      await loadHealth();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to run automation batch");
    } finally {
      setRunningJobs(false);
    }
  };

  const handleRunMaintenanceNow = async () => {
    setRunningCron(true);
    setJobMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/cron/run", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to execute maintenance cycle");
      }
      setJobMessage(json.data?.summary || "Maintenance complete: scheduled tasks verified.");
      await loadHealth();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to run maintenance");
    } finally {
      setRunningCron(false);
    }
  };

  const overallHealthy = health?.status === "healthy";

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Activity className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <span>Live Infrastructure &amp; Runtime Diagnostics</span>
            </h1>
            {health && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  overallHealthy
                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                    : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                }`}
              >
                {overallHealthy ? "Healthy" : "Degraded"}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Real-time database latency, Drizzle migrations, AI orchestration mode, and queue status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/docs"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
          >
            <span>Live AI Systems</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
          </Link>

          <button
            type="button"
            disabled={runningJobs}
            onClick={() => void handleRunAutomationJobs()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-50 transition-colors"
          >
            <Play className="h-3.5 w-3.5 text-slate-500" />
            <span>{runningJobs ? "Running..." : "Run Automation Batch"}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadHealth()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-sky-600" : "text-slate-500"}`} />
            <span>Ping</span>
          </button>
        </div>
      </div>

      {jobMessage && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{jobMessage}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !health ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Database Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <Database className="h-4.5 w-4.5 text-slate-700 dark:text-slate-300" />
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border tabular-nums ${
                  health.database.connected
                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                    : "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30"
                }`}
              >
                {health.database.latencyMs} ms
              </span>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Relational Database
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {health.database.driver}
              </p>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 tabular-nums">
              <div className="flex justify-between">
                <span>Applied Migrations</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {health.database.appliedMigrations}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Registered Users</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {health.database.usersCount}
                </strong>
              </div>
            </div>
          </div>

          {/* AI Provider Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <Cpu className="h-4.5 w-4.5 text-slate-700 dark:text-slate-300" />
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
                  health.aiEngine.configured
                    ? "bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30"
                    : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                }`}
              >
                {health.aiEngine.mode} AI
              </span>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                AI Provider Orchestrator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {health.aiEngine.provider}
              </p>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 tabular-nums">
              <div className="flex justify-between">
                <span>External Keys</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {health.aiEngine.configured ? "Configured" : "Demo Fallback"}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Runtime</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {health.nodeVersion}
                </strong>
              </div>
            </div>
          </div>

          {/* Automation Queue Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <Workflow className="h-4.5 w-4.5 text-slate-700 dark:text-slate-300" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30 capitalize">
                {health.automationQueue.status}
              </span>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Automation &amp; Jobs
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                EventBus &amp; Persistent Queue
              </p>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 tabular-nums">
              <div className="flex justify-between">
                <span>Active Workflow Rules</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {health.automationQueue.rulesCount}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Executed / Failed</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {health.automationQueue.jobsCount} / {health.automationQueue.failedJobsCount}
                </strong>
              </div>
            </div>
          </div>

          {health.infrastructure && (
            <div className="md:col-span-3 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Server className="h-3.5 w-3.5" /> Storage Mode
                </span>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase">
                  {health.infrastructure.storageMode}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 block">
                  Billing Engine
                </span>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase">
                  {health.infrastructure.billingMode}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 block">
                  Rate Limit Store
                </span>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase">
                  {health.infrastructure.rateLimitBackend}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 block">
                  SSE Streams / Uptime
                </span>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {health.infrastructure.activeRealtimeSubscribers} streams · {health.uptimeSeconds}s
                  {health.memoryUsageMb ? ` · ${health.memoryUsageMb} MB` : ""}
                </p>
              </div>
            </div>
          )}

          {/* Maintenance & Cron Jobs Card */}
          <div className="md:col-span-3 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Maintenance &amp; Cron Jobs
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize bg-slate-100 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                  {health.cron?.lastRun ? health.cron.lastRun.status : "ready"}
                </span>
              </div>
              {health.cron?.lastRun ? (
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5 tabular-nums">
                  <p>{health.cron.lastRun.summary}</p>
                  <p>
                    Last run:{" "}
                    <strong className="font-medium text-slate-900 dark:text-slate-200">
                      {new Date(health.cron.lastRun.finishedAt).toLocaleString()}
                    </strong>{" "}
                    via <span className="uppercase font-medium">{health.cron.lastRun.triggerSource}</span> ·
                    Jobs: {health.cron.lastRun.processedJobs} · Interventions:{" "}
                    {health.cron.lastRun.interventionsCreated} · Reminders:{" "}
                    {health.cron.lastRun.remindersSent} · Pruned: {health.cron.lastRun.tokensPruned}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No cron maintenance cycle recorded yet. Scheduled via Vercel Cron or VPS crontab (`/api/cron/run`).
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={runningCron}
              onClick={() => void handleRunMaintenanceNow()}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium disabled:opacity-50 transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{runningCron ? "Running Maintenance..." : "Run Maintenance Now"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
