"use client";

import Link from "next/link";
import { GraduationCap, CheckCircle2, ArrowRight, Sparkles } from "lucide-react";
import { useStudentDashboard } from "./StudentDashboardContext";

export function AcademicEngine() {
  const { dashboard, journey, displayedAcademicBridge } = useStudentDashboard();

  const profile = dashboard.data?.profile || null;
  const targetRoleTitle = journey.data?.targetRole?.title || "Full-Stack Software Engineer";

  if (dashboard.loading && journey.loading && !dashboard.data && !journey.data) {
    return (
      <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse border border-slate-200/70 dark:border-slate-800" />
    );
  }

  return (
    <section
      id="academic-bridge"
      aria-label="Academic-to-Industry Bridge"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] scroll-mt-24"
    >
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-base sm:text-[17px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Academic-to-Industry Bridge</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {profile?.university || "Bangladesh CS/SWE Cohort"} ·{" "}
            {profile?.department || "Computer Science & Engineering"}
            {profile?.academicYear ? ` · ${profile.academicYear}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {profile?.gpa && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold tabular-nums">
              CGPA {profile.gpa}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium tabular-nums">
            {displayedAcademicBridge.length}{" "}
            {displayedAcademicBridge.length === 1 ? "CS Course" : "CS Courses"} Mapped
          </span>
        </div>
      </div>

      {displayedAcademicBridge.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-400">
          <span>
            Map your completed university CS coursework directly to {targetRoleTitle} industry
            skills.
          </span>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium shrink-0 transition-colors"
          >
            <span>Map CS Coursework</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {displayedAcademicBridge.map((item) => (
            <div
              key={item.subject}
              className={`rounded-xl border p-4 flex flex-col gap-2 transition-colors ${
                item.completed
                  ? "border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-800/30 hover:border-slate-300 dark:hover:border-slate-700"
                  : "border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/20"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {item.subject}
                </h3>
                {item.completed ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium shrink-0">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Completed</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium shrink-0">
                    <Sparkles className="h-3 w-3" />
                    <span>Core Focus</span>
                  </span>
                )}
              </div>

              <div className="flex items-start gap-2 text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
                <ArrowRight className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                <span>{item.industryBridge}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
