"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ArrowUpRight, Mail } from "lucide-react";
import type { LiveSystemMetrics, TeamMember } from "@/types/docs";
import { ycPitchDeckSections } from "@/lib/docsData";
import type { LiveSystemStatusPayload } from "./LiveAISystemsView";

interface PitchDeckViewProps {
  teamMembers?: TeamMember[];
  stats?: LiveSystemMetrics | null;
  systemStatus?: LiveSystemStatusPayload | null;
  onOpenLiveSystems?: () => void;
}

export function PitchDeckView({
  teamMembers = [],
  stats = null,
  systemStatus = null,
  onOpenLiveSystems,
}: PitchDeckViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [avatarErrors, setAvatarErrors] = useState<Record<string, boolean>>({});

  const totalSlides = ycPitchDeckSections.length;
  const current = ycPitchDeckSections[slideIndex] || ycPitchDeckSections[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setSlideIndex((i) => Math.min(totalSlides - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [totalSlides]);

  const liveValues = useMemo(() => {
    const ragSub = systemStatus?.subsystems.find((s) => s.id === "rag-hybrid");
    const dbSub = systemStatus?.subsystems.find((s) => s.id === "db-postgres");
    const hybridEval = systemStatus?.evaluations.comparison.hybrid;
    const docsCount = Number(ragSub?.metrics?.documents ?? 0);
    const chunksCount = Number(ragSub?.metrics?.chunks ?? 0);
    const latency = Number(dbSub?.metrics?.latencyMs ?? stats?.databaseLatencyMs ?? 0);

    return {
      students: stats ? String(stats.totalStudents) : "—",
      mentors: stats ? String(stats.totalMentors) : "—",
      courses: stats ? String(stats.totalCourses) : "—",
      submissions: stats ? String(stats.totalSubmissions) : "—",
      tables: String(stats?.tableCount ?? 74),
      migrations: String(stats?.migrationCount ?? 13),
      ragDocs: docsCount > 0 ? String(docsCount) : "—",
      ragChunks: chunksCount > 0 ? String(chunksCount) : "—",
      evalPassed: hybridEval ? `${hybridEval.casesPassed}/${hybridEval.casesTotal}` : "—",
      latency: latency > 0 ? `${latency}ms` : "—",
    };
  }, [stats, systemStatus]);

  const progressPct = ((slideIndex + 1) / totalSlides) * 100;

  const getInitials = (name: string) =>
    name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Slide Overview Strip */}
      <div className="flex items-center md:flex-wrap md:justify-center gap-1 overflow-x-auto md:overflow-visible pb-1 custom-scrollbar">
        {ycPitchDeckSections.map((slide, idx) => {
          const active = idx === slideIndex;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => setSlideIndex(idx)}
              className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                active
                  ? "bg-slate-900 text-white dark:bg-sky-600"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span className="font-mono text-[11px] opacity-70 mr-1 tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>
              {slide.label}
            </button>
          );
        })}
      </div>

      {/* Focused Single-Slide Canvas */}
      <article className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Progress Hairline */}
        <div className="h-[2px] w-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-sky-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-6 sm:p-10 lg:p-12 space-y-10 min-h-[460px] flex flex-col justify-between">
          <div className="space-y-8">
            {/* Top Metadata Row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-xs min-w-0">
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap shrink-0">
                  {String(slideIndex + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-slate-500 dark:text-slate-400 uppercase tracking-[0.06em]">
                  {current.label}
                </span>
              </div>

              <span className="px-2.5 py-1 rounded-full border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                {current.highlight}
              </span>
            </div>

            {/* Slide Headline */}
            <div className="space-y-3 max-w-3xl">
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.15] text-slate-950 dark:text-white">
                {current.title}
              </h2>
              <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
                {current.subtitle}
              </p>
            </div>

            {/* Key Points: Clean Two-Column Hairline Grid */}
            {current.id === "team" && teamMembers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {teamMembers.map((member) => {
                  const hasErr = avatarErrors[member.id];
                  return (
                    <div
                      key={member.id}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-3"
                    >
                      <div className="relative h-12 w-12 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 text-white flex items-center justify-center text-xs font-semibold font-mono">
                        <span>{getInitials(member.name)}</span>
                        {member.avatarUrl && !hasErr && (
                          <Image
                            src={member.avatarUrl}
                            alt={member.name}
                            fill
                            unoptimized
                            className="object-cover"
                            onError={() =>
                              setAvatarErrors((prev) => ({ ...prev, [member.id]: true }))
                            }
                          />
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {member.name}
                        </h3>
                        <p className="text-xs text-sky-700 dark:text-sky-400 font-medium">
                          {member.role}
                        </p>
                        {member.affiliation && (
                          <p className="text-xs text-slate-500 truncate">{member.affiliation}</p>
                        )}
                      </div>
                      <a
                        href={`mailto:${member.email}`}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span className="truncate">{member.email}</span>
                      </a>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5 pt-2 border-t border-slate-100 dark:border-slate-800">
                {current.bullets.map((bullet, bIdx) => (
                  <div key={bIdx} className="flex items-start gap-3">
                    <span className="font-mono text-xs text-sky-600 dark:text-sky-400 mt-1 tabular-nums shrink-0">
                      0{bIdx + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {bullet}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Slide-Specific Compact Action Strip */}
            {current.id === "product-demo" && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/ai-mentor"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-medium transition-colors"
                >
                  <span>Open AI Mentor Workspace</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/courses"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
                >
                  <span>Browse Course Catalog</span>
                </Link>
              </div>
            )}

            {current.id === "ai-architecture" && onOpenLiveSystems && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenLiveSystems}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 transition-colors"
                >
                  <span>Inspect live telemetry &amp; Naive vs. Hybrid evals</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Metrics Row (Borderless hairline-divided numbers) */}
          {current.metrics && current.metrics.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 border-t border-slate-200/80 dark:border-slate-800 pt-6">
              {current.metrics.map((m) => {
                const displayValue = m.liveKey ? liveValues[m.liveKey] : m.value;
                return (
                  <div
                    key={m.label}
                    className="py-3 sm:py-0 sm:px-5 first:sm:pl-0 last:sm:pr-0 space-y-1"
                  >
                    <div className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white font-mono tabular-nums">
                      {displayValue}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{m.label}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Slide Controls */}
        <div className="px-6 sm:px-10 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500 hidden sm:block">
            Use <kbd className="font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">←</kbd> and{" "}
            <kbd className="font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">→</kbd> keys to navigate slides
          </p>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={slideIndex === 0}
              onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={slideIndex === totalSlides - 1}
              onClick={() => setSlideIndex((i) => Math.min(totalSlides - 1, i + 1))}
              className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-40 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Next</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
