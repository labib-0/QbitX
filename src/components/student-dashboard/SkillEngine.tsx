"use client";

import { useState } from "react";
import Link from "next/link";
import { Target, ShieldCheck, Award, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useStudentDashboard } from "./StudentDashboardContext";

function getVerificationBadge(status?: string | null) {
  switch (status) {
    case "mentor_endorsed":
      return {
        label: "Mentor-Endorsed",
        className:
          "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30",
        Icon: Award,
      };
    case "project_verified":
      return {
        label: "Project-Verified",
        className:
          "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30",
        Icon: ShieldCheck,
      };
    case "quiz_verified":
      return {
        label: "Eval-Verified",
        className:
          "bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30",
        Icon: CheckCircle2,
      };
    default:
      return {
        label: "Self-Assessed",
        className:
          "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
        Icon: Target,
      };
  }
}

export function SkillEngine() {
  const { skills, journey, refreshSkills } = useStudentDashboard();
  const [viewMode, setViewMode] = useState<"matrix" | "chart">("matrix");

  const targetRoleTitle = journey.data?.targetRole?.title || "your target role";
  const skillList = skills.data;

  if (skills.loading && skillList.length === 0) {
    return (
      <div className="h-52 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse border border-slate-200/70 dark:border-slate-800" />
    );
  }

  return (
    <section
      id="verified-skills"
      aria-label="Verified Skill Engine"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] scroll-mt-24"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base sm:text-[17px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>Verified Skill Engine</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Evidence-backed competency across your {targetRoleTitle} rubric
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
            {skillList.length} tracked {skillList.length === 1 ? "skill" : "skills"}
          </span>

          {skillList.length > 0 && (
            <div
              role="tablist"
              aria-label="Skill display mode"
              className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/70 dark:border-slate-700"
            >
              {(["matrix", "chart"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === mode}
                  onClick={() => setViewMode(mode)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                    viewMode === mode
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {skills.error && skillList.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{skills.error}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshSkills()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-white dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      ) : skillList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-5 space-y-3 text-sm text-slate-600 dark:text-slate-400">
          <p>
            Complete your first lesson or quiz to earn verified skill badges and populate your
            competency matrix.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/onboarding"
              className="inline-flex items-center px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
            >
              Take Career Diagnostic
            </Link>
            <Link
              href="/courses"
              className="inline-flex items-center px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              Browse Courses
            </Link>
          </div>
        </div>
      ) : viewMode === "chart" ? (
        <div className="h-64 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={skillList.map((s) => ({
                name: s.skillName.length > 18 ? `${s.skillName.slice(0, 17)}…` : s.skillName,
                current: s.score,
                target: s.targetScore ?? 90,
              }))}
              margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="current" name="Current Score" fill="#0284c7" radius={[6, 6, 0, 0]} />
              <Bar dataKey="target" name="Target Benchmark" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {skillList.map((sk) => {
            const badge = getVerificationBadge(sk.verificationStatus);
            const BadgeIcon = badge.Icon;
            const target = Math.min(100, Math.max(1, Number(sk.targetScore ?? 90)));
            const score = Math.min(100, Math.max(0, Number(sk.score || 0)));
            const meetsTarget = score >= target;

            return (
              <div
                key={sk.id}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-800/60 p-4 space-y-2.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate">
                      {sk.skillName}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}
                    >
                      <BadgeIcon className="h-3 w-3 shrink-0" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                      {score}%
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      target {target}%
                    </span>
                  </div>
                </div>

                {/* Progress Bar with Target Benchmark Tick */}
                <div
                  role="progressbar"
                  aria-valuenow={score}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${sk.skillName} score ${score}% against target ${target}%`}
                  className="relative h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-visible"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      meetsTarget
                        ? "bg-emerald-600 dark:bg-emerald-500"
                        : "bg-sky-600 dark:bg-sky-500"
                    }`}
                    style={{ width: `${score}%` }}
                  />
                  <span
                    aria-hidden="true"
                    title={`Target benchmark: ${target}%`}
                    style={{ left: `${target}%` }}
                    className="absolute -top-[3px] w-0.5 h-3.5 rounded-full bg-slate-900/65 dark:bg-slate-200/80 -translate-x-1/2"
                  />
                </div>

                {sk.evidenceSummary && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                    {sk.evidenceSummary}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
