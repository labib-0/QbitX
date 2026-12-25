"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/context/authContext";
import {
  Users,
  BookOpen,
  Activity,
  CreditCard,
  ArrowRight,
  FileSpreadsheet,
  Presentation,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

interface AdminStats {
  totalStudents: number;
  totalMentors: number;
  totalCourses: number;
  totalEnrollments: number;
  totalSubmissions: number;
  pendingReviews: number;
  recentActivity: Array<{
    id: string;
    actionType: string;
    action: string;
    actorName?: string;
    actorRole?: string;
    details?: unknown;
    createdAt: string;
  }>;
}

interface BillingMetrics {
  mrrFormatted: string;
  activePaidSeats: number;
  billingMode: string;
  planDistribution: Array<{ slug: string; name: string; count: number; priceCents: number }>;
}

interface HealthSummary {
  status: "healthy" | "degraded";
  database?: {
    connected: boolean;
    latencyMs: number;
    driver: string;
    appliedMigrations: number;
  };
  aiEngine?: {
    mode: string;
    configured: boolean;
  };
}

function formatAuditDetails(details: unknown, fallbackAction?: string): string {
  if (!details) return fallbackAction || "Platform event recorded";
  if (typeof details === "string") return details;
  if (typeof details === "object" && details !== null) {
    const d = details as Record<string, unknown>;
    if (d.score !== undefined && d.studentName) {
      return `Graded capstone for ${String(d.studentName)} with score ${String(d.score)}/100.`;
    }
    if (d.location) return `Location: ${String(d.location)}`;
    if (d.domain) return `Domain: ${String(d.domain)} (${String(d.status || "active")})`;
    if (d.message) return String(d.message);
    try {
      return JSON.stringify(details);
    } catch {
      return fallbackAction || "Platform event recorded";
    }
  }
  return String(details);
}

export function PlatformOverviewWidget() {
  const { user } = useAuth();
  const name = user?.name || "System Admin";

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [billingMetrics, setBillingMetrics] = useState<BillingMetrics | null>(null);
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [statsRes, billRes, healthRes] = await Promise.all([
        fetch("/api/admin/stats", { cache: "no-store" }),
        fetch("/api/admin/billing", { cache: "no-store" }),
        fetch("/api/admin/health", { cache: "no-store" }),
      ]);

      if (statsRes.ok) {
        const json = await statsRes.json();
        if (json.success && json.data) setStats(json.data);
      } else {
        setError("Unable to load live platform stats.");
      }

      if (billRes.ok) {
        const bJson = await billRes.json();
        if (bJson.success && bJson.data) setBillingMetrics(bJson.data);
      }

      if (healthRes.ok) {
        const hJson = await healthRes.json();
        if (hJson.success && hJson.data) setHealth(hJson.data);
      }
    } catch {
      setError("Network error while loading platform overview.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void fetchOverview();
    });
    return () => {
      active = false;
    };
  }, [fetchOverview]);

  const totalStudents = stats?.totalStudents ?? 0;
  const totalMentors = stats?.totalMentors ?? 0;
  const totalUsers = totalStudents + totalMentors;
  const totalCourses = stats?.totalCourses ?? 0;
  const pendingReviews = stats?.pendingReviews ?? 0;
  const recentLogs = stats?.recentActivity ?? [];
  const dbLatency = health?.database?.latencyMs;
  const isHealthy = health?.status === "healthy" && health?.database?.connected;

  const kpiCards = [
    {
      label: "Total Users",
      value: isLoading ? "—" : totalUsers.toLocaleString(),
      sub: `${totalStudents} students · ${totalMentors} mentors`,
      icon: Users,
    },
    {
      label: "Active Courses",
      value: isLoading ? "—" : totalCourses.toLocaleString(),
      sub: `${stats?.totalEnrollments ?? 0} enrollments · ${pendingReviews} reviews pending`,
      icon: BookOpen,
    },
    {
      label: "Database Latency",
      value: isLoading ? "—" : typeof dbLatency === "number" ? `${dbLatency} ms` : "—",
      sub: health?.database
        ? `${health.database.driver.replace("Neon Serverless PostgreSQL", "Neon PG")} · ${health.database.appliedMigrations} migrations`
        : "PostgreSQL telemetry",
      icon: Activity,
      badge: health ? (isHealthy ? "Healthy" : "Degraded") : undefined,
    },
    {
      label: "Monthly Recurring Revenue",
      value: isLoading ? "—" : billingMetrics?.mrrFormatted || "$0.00",
      sub: `${billingMetrics?.activePaidSeats ?? 0} paid seats · ${billingMetrics?.billingMode || "demo"}`,
      icon: CreditCard,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header Card (Single Tier 1 CTA above fold) */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
            Admin Console
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
            Platform Operations,{" "}
            <span className="text-sky-700 dark:text-sky-400">{name}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Live oversight across{" "}
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {totalStudents}
            </span>{" "}
            students,{" "}
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {totalMentors}
            </span>{" "}
            mentors, and{" "}
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {totalCourses}
            </span>{" "}
            active curriculum tracks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/admin/health"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium shadow-xs transition-colors"
          >
            <Activity className="h-4 w-4" />
            <span>System Health</span>
          </Link>

          <Link
            href="/admin/docs"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-sm font-medium transition-colors"
          >
            <Presentation className="h-4 w-4 text-slate-500" />
            <span>Docs Controls</span>
          </Link>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-500/30 font-medium"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* System & Platform KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                {card.badge ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      card.badge === "Healthy"
                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                    }`}
                  >
                    {card.badge}
                  </span>
                ) : (
                  <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                  </div>
                )}
              </div>
              <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
                {card.value}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {card.sub}
              </p>
            </div>
          );
        })}
      </div>

      {/* Operations Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* Left: Real-Time Audit Stream Table */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] min-w-0">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Real-Time Platform Audit Stream</span>
            </h2>
            <Link
              href="/admin/audit"
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline shrink-0"
            >
              <span>View full log</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : recentLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No recent audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-2.5">Event</th>
                    <th className="px-4 py-2.5">Actor</th>
                    <th className="px-4 py-2.5 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {recentLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-5 py-3 min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {log.actionType || log.action || "SYSTEM"}
                        </span>
                        <p className="text-[13px] text-slate-700 dark:text-slate-300 line-clamp-1">
                          {formatAuditDetails(log.details, log.action)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {log.actorName || "Admin"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 text-right tabular-nums whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Plan Tier Distribution & Live Governance Controls */}
        <div className="space-y-5 xl:sticky xl:top-20 min-w-0">
          {/* Plan Tier Distribution */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Plan Tier Distribution</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 capitalize">
                {billingMetrics?.billingMode || "demo"}
              </span>
            </div>

            {billingMetrics && billingMetrics.planDistribution.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {billingMetrics.planDistribution.map((d) => (
                  <div
                    key={d.slug}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-sm"
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {d.name}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {d.count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 p-3.5">
                No active subscription tiers recorded yet.
              </p>
            )}
          </section>

          {/* Governance Quick Links */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Governance &amp; AI Controls
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Jump directly into approvals, broadcasts, or live AI telemetry.
              </p>
            </div>

            <div className="space-y-2">
              <Link
                href="/admin/mentors"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-between transition-colors"
              >
                <span>Review Mentor Applications</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link
                href="/admin/broadcasts"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-between transition-colors"
              >
                <span>Global Announcements</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link
                href="/docs"
                className="w-full h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>Live AI Systems</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-200 dark:bg-violet-100 dark:text-violet-700 text-[10px] font-semibold">
                    AI
                  </span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 opacity-75" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
