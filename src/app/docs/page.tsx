"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Sparkles } from "lucide-react";
import { PitchDeckView } from "@/components/docs/PitchDeckView";
import { TechnicalDocsView } from "@/components/docs/TechnicalDocsView";
import { ApiDirectoryView } from "@/components/docs/ApiDirectoryView";
import {
  LiveAISystemsView,
  type LiveSystemStatusPayload,
} from "@/components/docs/LiveAISystemsView";
import { DocsAccessRestrictedView } from "@/components/docs/DocsAccessRestrictedView";
import { AdminDocsControlBar } from "@/components/docs/AdminDocsControlBar";
import { DocsAccessStatus, LiveSystemMetrics, TeamMember } from "@/types/docs";

type DocsTabId = "deck" | "tech" | "api" | "systems";

export default function DocsPage() {
  const [activeTab, setActiveTab] = useState<DocsTabId>("deck");
  const [status, setStatus] = useState<DocsAccessStatus | null>(null);
  const [stats, setStats] = useState<LiveSystemMetrics | null>(null);
  const [systemStatus, setSystemStatus] = useState<LiveSystemStatusPayload | null>(null);
  const [loadingSystemStatus, setLoadingSystemStatus] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadAll = async (isInitial = false) => {
    if (!isInitial) setLoadingSystemStatus(true);
    try {
      const [statusRes, statsRes, systemRes] = await Promise.all([
        fetch("/api/docs/status", { cache: "no-store" }),
        fetch("/api/docs/stats", { cache: "no-store" }),
        fetch("/api/system/status", { cache: "no-store" }).catch(() => null),
      ]);

      let isAdminViewer = false;
      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as DocsAccessStatus;
        setStatus(statusData);
        isAdminViewer = Boolean(statusData.isAdmin);
      }

      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        const metrics = statsJson.data ?? statsJson.metrics;
        if (metrics) setStats(metrics as LiveSystemMetrics);
      }

      if (systemRes && systemRes.ok) {
        const sysJson = (await systemRes.json()) as LiveSystemStatusPayload;
        if (sysJson.success) setSystemStatus(sysJson);
      }

      // STRICT: never call /api/admin/docs/settings for public visitors (prevents 401 console errors)
      if (isAdminViewer) {
        const settingsRes = await fetch("/api/admin/docs/settings", {
          cache: "no-store",
        }).catch(() => null);
        if (settingsRes && settingsRes.ok) {
          const setJson = await settingsRes.json();
          const team = setJson.data?.teamMembers ?? setJson.settings?.teamMembers;
          if (Array.isArray(team)) setTeamMembers(team as TeamMember[]);
        }
      }
    } catch {
      // Leave clean empty/fallback states without throwing unhandled errors
    } finally {
      if (isInitial) setIsLoading(false);
      setLoadingSystemStatus(false);
    }
  };

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAll(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      void navigator.clipboard?.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-5 w-5 rounded-full border-2 border-slate-900 dark:border-sky-500 border-t-transparent animate-spin" />
          <p className="text-xs font-mono text-slate-500">Loading QbitX docs...</p>
        </div>
      </div>
    );
  }

  if (status && !status.accessible && !status.isAdmin) {
    return (
      <DocsAccessRestrictedView
        status={status}
        onRefresh={() => void loadAll(false)}
      />
    );
  }

  const runtimeLabel =
    systemStatus?.runtimeProfile.mode === "vercel-hobby" ? "Production" : "Localhost";

  const tabs: Array<{ id: DocsTabId; label: string }> = [
    { id: "deck", label: "Pitch Deck" },
    { id: "tech", label: "Technical Whitepaper" },
    { id: "api", label: "API Reference" },
    { id: "systems", label: "Live AI Systems" },
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Slim Admin Controls Strip (strictly when isAdmin === true) */}
      {status?.isAdmin && (
        <AdminDocsControlBar status={status} onStatusUpdated={() => void loadAll(false)} />
      )}

      {/* Minimal Sticky Top Bar (h-14) */}
      <header className="h-14 sticky top-0 z-30 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">
          {/* Left: Brand + /docs breadcrumb + runtime pill */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-sm tracking-tight text-slate-950 dark:text-white"
            >
              <span className="h-6 w-6 rounded-md bg-slate-950 dark:bg-sky-600 text-white font-mono text-xs font-semibold flex items-center justify-center">
                Q
              </span>
              <span>QbitX</span>
            </Link>
            <span className="font-mono text-xs text-slate-400">/ docs</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {runtimeLabel}
            </span>
          </div>

          {/* Center: Minimalist Underline Tabs (Desktop) */}
          <nav
            aria-label="Documentation sections"
            className="hidden md:flex items-center h-full gap-6"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative h-full px-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "text-sky-700 dark:text-sky-400"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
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
          </nav>

          {/* Right: Hairline Links */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              aria-label="Copy docs link"
              title="Copy link"
              className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400 transition-colors"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            <Link
              href="/ai-mentor"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span className="hidden sm:inline">AI Mentor</span>
              <span className="sm:hidden">AI</span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">Open App</span>
              <span className="sm:hidden">App</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Scrollable Underline Tabs */}
      <div className="md:hidden border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto">
        <div className="flex items-center gap-5 px-4 h-11 min-w-max">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative h-full text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "text-sky-700 dark:text-sky-400"
                    : "text-slate-600 dark:text-slate-400"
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

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
        {activeTab === "deck" && (
          <PitchDeckView
            teamMembers={teamMembers}
            stats={stats}
            systemStatus={systemStatus}
            onOpenLiveSystems={() => setActiveTab("systems")}
          />
        )}

        {activeTab === "tech" && (
          <TechnicalDocsView
            systemStatus={systemStatus}
            onOpenLiveSystems={() => setActiveTab("systems")}
          />
        )}

        {activeTab === "api" && <ApiDirectoryView />}

        {activeTab === "systems" && (
          <LiveAISystemsView
            data={systemStatus}
            loading={loadingSystemStatus}
            onRefresh={() => void loadAll(false)}
          />
        )}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 py-6 pb-20 sm:pb-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 sm:pr-36 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} QbitX · Live Documentation &amp; Telemetry</span>
          <span className="font-mono text-xs">
            Next.js 16.2 · React 19 · gemini-3.5-flash-lite · Neon pgvector
          </span>
        </div>
      </footer>
    </div>
  );
}
