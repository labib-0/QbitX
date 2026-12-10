"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Compass,
  Sparkles,
  ArrowRight,
  Target,
  ShieldCheck,
  GraduationCap,
  CheckCircle2,
  BookOpen,
} from "lucide-react";

interface SkillGapItem {
  skillName: string;
  category: string;
  currentScore: number;
  targetScore: number;
  gap: number;
  verificationStatus: string;
  courseId?: string | null;
  courseTitle?: string | null;
  projectId?: string | null;
  projectTitle?: string | null;
  actionHref: string;
}

interface AcademicBridgeItem {
  subject: string;
  completed: boolean;
  industryBridge: string;
}

export interface StudentJourneySnapshot {
  targetRole: {
    slug: string;
    title: string;
    description: string;
    trackSlug: string;
  };
  readinessScore: number;
  diagnosticSummary: {
    completed: boolean;
    score: number | null;
    academicSubjectsCount: number;
    weeklyHours: string;
  };
  skillGaps: SkillGapItem[];
  academicBridge: AcademicBridgeItem[];
  nextBestStep: {
    stepKey: string;
    title: string;
    description: string;
    ctaLabel: string;
    actionType: "route" | "tab";
    target: string;
  };
  verifiedSkillsSummary: {
    total: number;
    mentorEndorsed: number;
    projectVerified: number;
    quizVerified: number;
    selfAssessed: number;
  };
  verifiedPortfolioCount: number;
  activeTeamsCount: number;
}

interface JourneyHeroCardProps {
  onSelectTab: (tab: string) => void;
}

export function JourneyHeroCard({ onSelectTab }: JourneyHeroCardProps) {
  const [journey, setJourney] = useState<StudentJourneySnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/student/journey")
      .then((res) => res.json())
      .then((json) => {
        if (active && json.success && json.data) {
          setJourney(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="h-56 rounded-3xl bg-muted/40 animate-pulse border border-border" />
    );
  }

  if (!journey) return null;

  const { targetRole, readinessScore, nextBestStep, skillGaps, academicBridge, verifiedSkillsSummary } =
    journey;

  return (
    <section
      aria-label="Your Continuous Career Journey"
      className="rounded-3xl border border-sky-500/20 bg-gradient-to-br from-card via-card to-sky-500/[0.06] p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Top Row: Role & Industry Readiness Gauge */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[11px] font-extrabold uppercase tracking-wider">
              <Compass className="h-3.5 w-3.5" />
              <span>Your Continuous Journey</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {verifiedSkillsSummary.mentorEndorsed +
                  verifiedSkillsSummary.projectVerified +
                  verifiedSkillsSummary.quizVerified}{" "}
                Verified Skills
              </span>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight font-heading">
            Target Role: <span className="text-sky-500">{targetRole.title}</span>
          </h1>
          <p className="text-xs text-muted-foreground max-w-2xl">{targetRole.description}</p>
        </div>

        <div className="flex items-center gap-4 bg-background/70 border border-border rounded-2xl px-4 py-3 shrink-0">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
              Industry Readiness
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                data-testid="journey-readiness-score"
                className="text-2xl sm:text-3xl font-black text-sky-500 font-heading"
              >
                {readinessScore}%
              </span>
              <span className="text-[11px] font-semibold text-muted-foreground">Ready</span>
            </div>
            <div className="w-28 h-1.5 rounded-full bg-muted overflow-hidden mt-1">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${readinessScore}%` }}
              />
            </div>
          </div>
          <Link
            href="/onboarding"
            className="text-[11px] font-bold px-3 py-1.5 rounded-xl border border-border hover:bg-muted transition-colors"
          >
            Re-run Diagnostic
          </Link>
        </div>
      </div>

      {/* Middle Row: Next Best Step + Top Skill Gaps */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        {/* Next Best Step Spotlight */}
        <div className="xl:col-span-2 rounded-2xl border border-sky-500/30 bg-sky-500/[0.07] p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Recommended Next Best Step</span>
            </div>
            <h2 className="text-sm font-extrabold text-foreground">{nextBestStep.title}</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">{nextBestStep.description}</p>
          </div>

          {nextBestStep.actionType === "route" ? (
            <Link
              href={nextBestStep.target}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold transition-colors"
            >
              <span>{nextBestStep.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab(nextBestStep.target)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold transition-colors"
            >
              <span>{nextBestStep.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Top 3 Skill Gaps to Close */}
        <div className="xl:col-span-3 rounded-2xl border border-border bg-background/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              <Target className="h-3.5 w-3.5 text-amber-500" />
              <span>Top Skill Gaps to Close</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab("Career Center")}
              className="text-[11px] font-bold text-sky-500 hover:underline"
            >
              Full Skill Matrix
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {skillGaps.map((gapItem) => (
              <div
                key={gapItem.skillName}
                className="rounded-xl border border-border bg-card p-3 flex flex-col justify-between space-y-2"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-xs font-extrabold leading-tight line-clamp-2">
                      {gapItem.skillName}
                    </span>
                    <span className="text-[11px] font-black text-amber-600 dark:text-amber-400 shrink-0">
                      {gapItem.currentScore}/{gapItem.targetScore}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((gapItem.currentScore / Math.max(1, gapItem.targetScore)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  {gapItem.courseTitle && (
                    <div className="text-[10px] text-muted-foreground line-clamp-1 flex items-center gap-1 pt-0.5">
                      <BookOpen className="h-3 w-3 text-sky-500 shrink-0" />
                      <span>{gapItem.courseTitle}</span>
                    </div>
                  )}
                </div>

                <Link
                  href={gapItem.actionHref}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <span>{gapItem.gap > 0 ? `Close +${gapItem.gap}% Gap` : "Practice Mastery"}</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Strip: Academic-to-Industry Bridge Preview */}
      {academicBridge.length > 0 && (
        <div className="pt-2 border-t border-border/60 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground font-semibold">
            <GraduationCap className="h-4 w-4 text-purple-500 shrink-0" />
            <span>Academic CS Bridge:</span>
            <span className="text-foreground font-bold">{academicBridge[0].subject}</span>
            <span className="hidden sm:inline">-&gt; {academicBridge[0].industryBridge}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {academicBridge.filter((a) => a.completed).length}/{academicBridge.length} CS Core Mapped
            </span>
          </span>
        </div>
      )}
    </section>
  );
}
