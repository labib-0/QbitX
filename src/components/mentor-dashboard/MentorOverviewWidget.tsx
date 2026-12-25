"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/authContext";
import {
  Users,
  GitBranch,
  Calendar,
  Inbox,
  FileCheck,
  ArrowRight,
  Clock,
  Sparkles,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import {
  MilestoneReviewDrawer,
  type MilestoneReviewItem,
} from "./MilestoneReviewDrawer";

interface MentorStatsData {
  totalStudents: number;
  activeCourses: number;
  activeTeams: number;
  pendingAssignmentsCount: number;
  gradedCount: number;
  recentSubmissions: Array<{
    id: string;
    title: string;
    student: string;
    course: string;
    time: string;
    status: string;
  }>;
}

interface OfficeHourRow {
  id: string;
  title: string;
  topic: string;
  startTime: string;
  status: string;
}

interface MenteeRow {
  id: string;
  name: string;
  email: string;
  university?: string | null;
  averageProgressPercent?: number;
}

export function MentorOverviewWidget() {
  const { user } = useAuth();
  const name = user?.name || "Senior Mentor";

  const [stats, setStats] = useState<MentorStatsData | null>(null);
  const [milestones, setMilestones] = useState<MilestoneReviewItem[]>([]);
  const [officeHours, setOfficeHours] = useState<OfficeHourRow[]>([]);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [mentees, setMentees] = useState<MenteeRow[]>([]);
  const [selectedMilestone, setSelectedMilestone] = useState<MilestoneReviewItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [statsRes, msRes, calRes, reqRes, studentsRes] = await Promise.all([
        fetch("/api/mentor/stats", { cache: "no-store" }),
        fetch("/api/mentor/milestones?status=submitted", { cache: "no-store" }),
        fetch("/api/mentor/calendar", { cache: "no-store" }),
        fetch("/api/mentorship/request", { cache: "no-store" }),
        fetch("/api/mentor/students", { cache: "no-store" }),
      ]);

      if (statsRes.ok) {
        const json = await statsRes.json();
        if (json.success && json.data) setStats(json.data);
      }
      if (msRes.ok) {
        const json = await msRes.json();
        if (json.success && Array.isArray(json.data)) setMilestones(json.data);
      }
      if (calRes.ok) {
        const json = await calRes.json();
        if (json.success && Array.isArray(json.data)) setOfficeHours(json.data);
      }
      if (reqRes.ok) {
        const json = await reqRes.json();
        if (json.success && Array.isArray(json.data)) {
          const pending = json.data.filter(
            (r: { status?: string }) => r.status === "pending"
          ).length;
          setPendingRequestsCount(pending);
        }
      }
      if (studentsRes.ok) {
        const json = await studentsRes.json();
        if (json.success && Array.isArray(json.data)) setMentees(json.data.slice(0, 4));
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load mentor overview.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadOverview();
    });
    return () => {
      active = false;
    };
  }, [loadOverview]);

  const totalStudents = stats?.totalStudents ?? 0;
  const pendingSubmissions = stats?.recentSubmissions ?? [];
  const pendingAssignmentsCount = stats?.pendingAssignmentsCount ?? 0;
  const pendingMilestonesCount = milestones.length;
  const openSlots = officeHours.filter((slot) => slot.status === "available");

  const kpiCards = [
    {
      label: "Active Mentees",
      value: isLoading ? "—" : totalStudents.toLocaleString(),
      sub: `${stats?.activeCourses ?? 0} active courses`,
      icon: Users,
    },
    {
      label: "Pending Milestone Reviews",
      value: isLoading ? "—" : pendingMilestonesCount.toLocaleString(),
      sub: `${pendingAssignmentsCount} final submissions awaiting`,
      icon: GitBranch,
    },
    {
      label: "Open Office Hour Slots",
      value: isLoading ? "—" : openSlots.length.toLocaleString(),
      sub: `${officeHours.length} total scheduled`,
      icon: Calendar,
    },
    {
      label: "Mentorship Requests",
      value: isLoading ? "—" : pendingRequestsCount.toLocaleString(),
      sub: "pending student check-ins",
      icon: Inbox,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Card (Single Tier 1 Primary CTA above the fold) */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
            Mentor Workspace
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
            Welcome back, <span className="text-sky-700 dark:text-sky-400">{name}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {pendingMilestonesCount}
            </span>{" "}
            milestone {pendingMilestonesCount === 1 ? "review" : "reviews"} and{" "}
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {pendingAssignmentsCount}
            </span>{" "}
            capstone {pendingAssignmentsCount === 1 ? "submission" : "submissions"} awaiting evaluation across{" "}
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {totalStudents}
            </span>{" "}
            enrolled students.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/mentor/assignments?tab=milestones"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <FileCheck className="h-4 w-4" />
            <span>Open Review Queue</span>
          </Link>

          <Link
            href="/mentor/builder"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-sm font-medium transition-colors"
          >
            <span>Course Builder</span>
          </Link>
        </div>
      </section>

      {loadError && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-500/30 font-medium"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Top KPI Strip */}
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
                <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                </div>
              </div>
              <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
                {card.value}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* Left: Prioritized Pending Milestone & Capstone Reviews Queue */}
        <section
          aria-label="Pending Milestone and Portfolio Reviews"
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Pending Milestone &amp; Portfolio Reviews
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inspect PR deliverables, enter rubric feedback, and endorse verified skills.
              </p>
            </div>

            <Link
              href="/mentor/assignments"
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 hover:bg-sky-50/70 dark:hover:bg-sky-500/10 px-2.5 py-1.5 rounded-lg transition-colors"
            >
              <span>All evaluations</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-18 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : milestones.length === 0 && pendingSubmissions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-8 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                All caught up — zero reviews pending
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submitted project milestones and final capstones will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {milestones.slice(0, 5).map((ms) => (
                <div
                  key={ms.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium">
                        Milestone · Phase {ms.orderIndex}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(ms.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {ms.projectTitle} — {ms.milestoneTitle}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {ms.studentName} · {ms.studentEmail}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedMilestone(ms)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-slate-300 text-xs font-medium shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                  >
                    <span>Review Milestone</span>
                  </button>
                </div>
              ))}

              {pendingSubmissions.map((sub) => (
                <div
                  key={sub.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 text-[11px] font-medium">
                        Final Capstone
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {sub.time}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {sub.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {sub.student} · {sub.course}
                    </p>
                  </div>

                  <Link
                    href="/mentor/assignments"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-slate-300 text-xs font-medium shrink-0 transition-colors"
                  >
                    <span>Review Submission</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Mentee Progress & Office Hours Panel */}
        <div className="space-y-5 xl:sticky xl:top-20 min-w-0">
          {/* Office Hours Card */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Office Hours</span>
              </h2>
              <Link
                href="/mentor/calendar"
                className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
              >
                Manage
              </Link>
            </div>

            {officeHours.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 p-3.5">
                No office hour sessions scheduled yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {officeHours.slice(0, 3).map((slot) => (
                  <div key={slot.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {slot.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize border shrink-0 ${
                          slot.status === "available"
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {slot.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>{new Date(slot.startTime).toLocaleString()}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Mentee Roster Snapshot */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Mentee Progress</span>
              </h2>
              <Link
                href="/mentor/students"
                className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
              >
                Roster
              </Link>
            </div>

            {mentees.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 p-3.5">
                No active mentees enrolled yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {mentees.map((m) => (
                  <div key={m.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {m.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {m.university || m.email}
                      </p>
                    </div>
                    {typeof m.averageProgressPercent === "number" && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                        {m.averageProgressPercent}%
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Subtle Dark-Anchored Mentor AI Card */}
          <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 space-y-3 shadow-sm">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-sky-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>QbitX Mentor Copilot · AI</span>
            </div>
            <p className="text-sm text-slate-100 font-medium leading-snug">
              Draft rubric feedback, summarize student blockers, or generate quiz questions.
            </p>
            <Link
              href="/mentor/ai"
              className="w-full h-9 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Open AI Assistant</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </section>
        </div>
      </div>

      {/* Milestone Review Slide-Over Drawer */}
      <MilestoneReviewDrawer
        key={selectedMilestone?.id || "none"}
        milestone={selectedMilestone}
        onClose={() => setSelectedMilestone(null)}
        onDecisionSaved={loadOverview}
      />
    </div>
  );
}
