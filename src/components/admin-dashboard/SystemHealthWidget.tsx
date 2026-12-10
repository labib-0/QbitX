"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Database, Cpu, Workflow, RefreshCw, Play, AlertCircle, CheckCircle2, Server, Clock } from "lucide-react";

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
      const res = await fetch("/api/admin/health");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load health telemetry");
      setHealth(json.data);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Diagnostics unavailable");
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
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to execute automation batch");
      setJobMessage(`Batch scan completed: ${json.data?.executedCount ?? 0} automation tasks executed.`);
      await loadHealth();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to run automation batch");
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
      setJobMessage(json.data?.summary || "Scheduled maintenance completed cleanly.");
      await loadHealth();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to run maintenance");
    } finally {
      setRunningCron(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-500" />
            <span>Live Infrastructure &amp; Runtime Diagnostics</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Real-time database ping, Drizzle schema migrations, AI orchestration mode, and background queue telemetry
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={runningJobs}
            onClick={handleRunAutomationJobs}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{runningJobs ? "Running..." : "Run Automation Batch"}</span>
          </button>
          <button
            type="button"
            onClick={loadHealth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Ping</span>
          </button>
        </div>
      </div>

      {jobMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{jobMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !health ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Database Card */}
          <div className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-500">
                <Database className="h-5 w-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 uppercase">
                {health.database.latencyMs}ms ping
              </span>
            </div>
            <div>
              <h3 className="text-sm font-extrabold">Relational Database</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{health.database.driver}</p>
            </div>
            <div className="text-xs text-muted-foreground space-y-1 pt-2 border-t border-border">
              <div className="flex justify-between">
                <span>Applied Migrations</span>
                <strong className="text-foreground">{health.database.appliedMigrations}</strong>
              </div>
              <div className="flex justify-between">
                <span>Registered Users</span>
                <strong className="text-foreground">{health.database.usersCount}</strong>
              </div>
            </div>
          </div>

          {/* AI Provider Card */}
          <div className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-purple-500/10 text-purple-500">
                <Cpu className="h-5 w-5" />
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  health.aiEngine.configured
                    ? "bg-emerald-500/15 text-emerald-600"
                    : "bg-amber-500/15 text-amber-600"
                }`}
              >
                {health.aiEngine.mode} mode
              </span>
            </div>
            <div>
              <h3 className="text-sm font-extrabold">AI Provider Orchestrator</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{health.aiEngine.provider}</p>
            </div>
            <div className="text-xs text-muted-foreground space-y-1 pt-2 border-t border-border">
              <div className="flex justify-between">
                <span>External Keys</span>
                <strong className="text-foreground">{health.aiEngine.configured ? "Configured" : "Demo Fallback"}</strong>
              </div>
              <div className="flex justify-between">
                <span>Runtime</span>
                <strong className="text-foreground">{health.nodeVersion}</strong>
              </div>
            </div>
          </div>

          {/* Automation Queue Card */}
          <div className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-sky-500/10 text-sky-500">
                <Workflow className="h-5 w-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-500/15 text-sky-600 uppercase">
                {health.automationQueue.status}
              </span>
            </div>
            <div>
              <h3 className="text-sm font-extrabold">Automation &amp; Jobs</h3>
              <p className="text-xs text-muted-foreground mt-0.5">EventBus &amp; Persistent Queue</p>
            </div>
            <div className="text-xs text-muted-foreground space-y-1 pt-2 border-t border-border">
              <div className="flex justify-between">
                <span>Active Workflow Rules</span>
                <strong className="text-foreground">{health.automationQueue.rulesCount}</strong>
              </div>
              <div className="flex justify-between">
                <span>Executed Jobs / Failed</span>
                <strong className="text-foreground">
                  {health.automationQueue.jobsCount} / {health.automationQueue.failedJobsCount}
                </strong>
              </div>
            </div>
          </div>

          {health.infrastructure && (
            <div className="md:col-span-3 p-5 rounded-3xl bg-card border border-border grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs shadow-sm">
              <div className="space-y-1">
                <span className="text-muted-foreground flex items-center gap-1 font-semibold">
                  <Server className="h-3.5 w-3.5 text-sky-500" /> Storage Mode
                </span>
                <p className="font-extrabold text-foreground uppercase">{health.infrastructure.storageMode}</p>
              </div>
              <div className="space-y-1">
                <span className="text-muted-foreground font-semibold block">Billing Engine</span>
                <p className="font-extrabold text-foreground uppercase">{health.infrastructure.billingMode}</p>
              </div>
              <div className="space-y-1">
                <span className="text-muted-foreground font-semibold block">Rate Limit Store</span>
                <p className="font-extrabold text-foreground uppercase">{health.infrastructure.rateLimitBackend}</p>
              </div>
              <div className="space-y-1">
                <span className="text-muted-foreground font-semibold block">SSE Live / Uptime</span>
                <p className="font-extrabold text-foreground">
                  {health.infrastructure.activeRealtimeSubscribers} streams • {health.uptimeSeconds}s
                  {health.memoryUsageMb ? ` • ${health.memoryUsageMb}MB` : ""}
                </p>
              </div>
            </div>
          )}

          {/* Maintenance & Cron Jobs Card */}
          <div className="md:col-span-3 p-5 rounded-3xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-sky-500" />
                <h3 className="text-sm font-extrabold">Maintenance &amp; Cron Jobs</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-sky-500/10 text-sky-600">
                  {health.cron?.lastRun ? health.cron.lastRun.status : "ready"}
                </span>
              </div>
              {health.cron?.lastRun ? (
                <div className="text-xs text-muted-foreground space-y-0.5">
                  <p>{health.cron.lastRun.summary}</p>
                  <p>
                    Last run: <strong className="text-foreground">{new Date(health.cron.lastRun.finishedAt).toLocaleString()}</strong>{" "}
                    via <span className="uppercase font-semibold">{health.cron.lastRun.triggerSource}</span> ·
                    Jobs: {health.cron.lastRun.processedJobs} · Interventions: {health.cron.lastRun.interventionsCreated} · Reminders: {health.cron.lastRun.remindersSent} · Pruned: {health.cron.lastRun.tokensPruned}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No cron maintenance cycle recorded yet. Triggers scheduled via Vercel Cron or VPS crontab (/api/cron/run).
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={runningCron}
              onClick={handleRunMaintenanceNow}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold disabled:opacity-50"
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
