"use client";

import React from "react";
import Link from "next/link";
import {
  Compass,
  ShieldCheck,
  RefreshCw,
  GraduationCap,
  AlertCircle,
  ArrowDownRight,
} from "lucide-react";
import { useStudentDashboard } from "./StudentDashboardContext";

export type { StudentJourneySnapshot } from "./StudentDashboardContext";

interface JourneyHeroCardProps {
  onSelectTab?: (tab: string) => void;
}

export function JourneyHeroCard({ onSelectTab }: JourneyHeroCardProps) {
  const { journey, displayedAcademicBridge, isColdStart, refreshJourney } = useStudentDashboard();

  if (journey.loading && !journey.data) {
    return (
      <div className="h-[196px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse border border-slate-200/70 dark:border-slate-800" />
    );
  }

  if (journey.error && !journey.data) {
    return (
      <section
        aria-label="Your Continuous Career Journey"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Career Readiness temporarily unavailable
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{journey.error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshJourney()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-medium shrink-0 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </section>
    );
  }

  if (!journey.data) return null;

  const { targetRole, readinessScore, skillGaps, verifiedSkillsSummary, diagnosticSummary } =
    journey.data;
  const clampedScore = Math.min(100, Math.max(0, Number(readinessScore || 0)));
  const verifiedTotal =
    verifiedSkillsSummary.mentorEndorsed +
    verifiedSkillsSummary.projectVerified +
    verifiedSkillsSummary.quizVerified;
  const mappedCoursesCount = displayedAcademicBridge.length;

  // Radial SVG ring geometry
  const size = 96;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section
      aria-label="Your Continuous Career Journey"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-6 items-center">
        {/* Left: Role Clarity, Provenance Chips & Priority Skill Gaps */}
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              <Compass className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Your Continuous Journey</span>
            </span>

            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium tabular-nums">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{verifiedTotal} Verified Skills</span>
            </span>

            {mappedCoursesCount > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection("academic-bridge")}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                <GraduationCap className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>{mappedCoursesCount} CS Courses Mapped</span>
              </button>
            )}
          </div>

          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] leading-tight text-slate-900 dark:text-slate-50">
              Target Role:{" "}
              <span className="text-sky-700 dark:text-sky-400">{targetRole.title}</span>
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              {isColdStart || !diagnosticSummary.completed
                ? "Complete your 2-minute baseline diagnostic to map your target role, CS prerequisites, and personalized skill trajectory."
                : targetRole.description}
            </p>
          </div>

          {/* Compact Interactive Priority Skill Gap Chips */}
          {skillGaps.length > 0 && (
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  Top Skill Gaps to Close
                </span>
                {onSelectTab && (
                  <button
                    type="button"
                    onClick={() => onSelectTab("Career Center")}
                    className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded"
                  >
                    Full skill matrix
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {skillGaps.map((gapItem) => {
                  const hasGap = gapItem.gap > 0;
                  return (
                    <button
                      key={gapItem.skillName}
                      type="button"
                      onClick={() => scrollToSection("verified-skills")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                        hasGap
                          ? "bg-amber-50/75 dark:bg-amber-500/10 hover:bg-amber-50 dark:hover:bg-amber-500/20 border-amber-200/80 dark:border-amber-500/30"
                          : "bg-emerald-50/75 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 border-emerald-200/80 dark:border-emerald-500/30"
                      }`}
                      title={`Jump to ${gapItem.skillName} in Verified Skill Engine`}
                    >
                      <span className="truncate max-w-[190px]">{gapItem.skillName}</span>
                      <span
                        className={`tabular-nums ${
                          hasGap
                            ? "text-slate-500 dark:text-slate-400"
                            : "text-emerald-700 dark:text-emerald-300 font-semibold"
                        }`}
                      >
                        {gapItem.currentScore}/{gapItem.targetScore}
                      </span>
                      {hasGap && (
                        <span className="inline-flex items-center text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                          <ArrowDownRight className="h-3 w-3" />-{gapItem.gap}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Precision Radial Readiness Gauge + Tier 2 Action */}
        <div className="flex lg:flex-col items-center justify-between lg:justify-center gap-4 lg:gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6 shrink-0">
          <div className="flex items-center lg:flex-col gap-3 lg:gap-1.5">
            <div className="relative w-24 h-24 shrink-0">
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  strokeWidth={strokeWidth}
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className={`transition-[stroke-dashoffset] duration-700 ease-out ${
                    clampedScore >= 80
                      ? "stroke-emerald-600 dark:stroke-emerald-400"
                      : clampedScore > 0
                      ? "stroke-sky-600 dark:stroke-sky-400"
                      : "stroke-slate-300 dark:stroke-slate-700"
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  data-testid="journey-readiness-score"
                  className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums leading-none"
                >
                  {clampedScore}%
                </span>
              </div>
            </div>
            <div className="text-left lg:text-center">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Industry Readiness
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {clampedScore === 0
                  ? "Baseline not set"
                  : clampedScore >= 80
                  ? "Interview ready"
                  : "On track"}
              </div>
            </div>
          </div>

          <Link
            href="/onboarding"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-slate-300 text-xs font-medium shadow-[0_1px_1px_rgba(15,23,42,0.03)] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>
              {isColdStart || clampedScore === 0
                ? "Take Readiness Diagnostic"
                : "Re-run Diagnostic"}
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
