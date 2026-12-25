"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  PlayCircle,
  BookOpen,
  AlertCircle,
  RefreshCw,
  PlusCircle,
  Sparkles,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { useStudentDashboard } from "./StudentDashboardContext";

export function RunningCourseCard() {
  const { dashboard, spotlight, courses, setSpotlightOverride, refreshDashboard } =
    useStudentDashboard();

  const course = spotlight.course;
  const [nextLessonInfo, setNextLessonInfo] = useState<{
    courseId: string;
    lessonId: string | null;
    lessonTitle: string | null;
  }>({ courseId: "", lessonId: null, lessonTitle: null });

  useEffect(() => {
    if (!course?.courseId) return;
    let active = true;
    const targetId = course.courseId;

    fetch(`/api/content/courses/${encodeURIComponent(targetId)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json.success || !Array.isArray(json.data?.modules)) return;
        let foundId: string | null = null;
        let foundTitle: string | null = null;
        for (const mod of json.data.modules) {
          if (Array.isArray(mod.lessons) && mod.lessons.length > 0) {
            foundId = mod.lessons[0].id;
            foundTitle = mod.lessons[0].title || null;
            break;
          }
        }
        setNextLessonInfo({ courseId: targetId, lessonId: foundId, lessonTitle: foundTitle });
      })
      .catch(() => {
        if (active) setNextLessonInfo({ courseId: targetId, lessonId: null, lessonTitle: null });
      });

    return () => {
      active = false;
    };
  }, [course?.courseId]);

  if (dashboard.loading && !dashboard.data) {
    return (
      <div className="h-[230px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse border border-slate-200/70 dark:border-slate-800" />
    );
  }

  if (dashboard.error && !dashboard.data) {
    return (
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Unable to load active course
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">{dashboard.error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshDashboard()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  // Cold-Start Onboarding Spotlight (0 active enrollments)
  if (!course) {
    const starterCourse = courses.data[0] || null;
    return (
      <section
        aria-label="Start Your First Track"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-sky-700 dark:text-sky-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Start Your First Track</span>
            </span>
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
              {starterCourse ? starterCourse.title : "Begin your engineering roadmap"}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {starterCourse
                ? starterCourse.description
                : "Enroll in a guided QbitX track to unlock interactive lessons, AI code reviews, and verified skill progress."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {starterCourse ? (
              <Link
                href={`/student/workspace?courseId=${starterCourse.id}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Start First Lesson</span>
              </Link>
            ) : (
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium shadow-xs transition-colors"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Browse Guided Courses</span>
              </Link>
            )}

            <Link
              href="/courses"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-sm font-medium transition-colors"
            >
              <span>Course Outline</span>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const resolvedLessonId =
    nextLessonInfo.courseId === course.courseId ? nextLessonInfo.lessonId : null;
  const resolvedLessonTitle =
    nextLessonInfo.courseId === course.courseId ? nextLessonInfo.lessonTitle : null;

  const workspaceHref = resolvedLessonId
    ? `/student/workspace?courseId=${course.courseId}&lessonId=${resolvedLessonId}`
    : `/student/workspace?courseId=${course.courseId}`;

  const progress = Math.min(100, Math.max(0, Number(course.progressPercent || 0)));
  const isCompleted = progress >= 100 || course.status === "completed";
  const thumbnail =
    course.thumbnailUrl ||
    "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=800";

  const reasonLabel = isCompleted
    ? "Completed Track"
    : spotlight.reason === "top-gap"
      ? "Recommended to Close Top Gap"
      : "Last Active";

  return (
    <section
      aria-label="Continue Learning"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left Thumbnail */}
        <div className="relative h-48 md:h-auto md:min-h-[220px] bg-slate-900 overflow-hidden">
          <Image
            src={thumbnail}
            alt={course.courseTitle}
            fill
            sizes="(max-width: 768px) 100vw, 260px"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
          <div className="absolute bottom-3 left-3">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-sm text-white text-[11px] font-medium">
              {course.category}
            </span>
          </div>
        </div>

        {/* Right Content */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${isCompleted
                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                  : "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30"
                  }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>{reasonLabel}</span>
              </span>
              <span className="capitalize">{course.difficulty}</span>
              {course.instructorName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {course.instructorName}
                    </span>
                  </span>
                </>
              )}
            </div>

            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50 tracking-[-0.01em] leading-snug">
                {course.courseTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-1">
                {resolvedLessonTitle
                  ? `Up next: ${resolvedLessonTitle}`
                  : isCompleted
                    ? "All lessons completed — review concepts or access your certificate."
                    : "Continue right where you left off inside the AI-assisted workspace."}
              </p>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                Course Progress
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {progress}% complete
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${course.courseTitle} completion progress`}
              className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${isCompleted ? "bg-emerald-600 dark:bg-emerald-500" : "bg-sky-600 dark:bg-sky-500"
                  }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Action Row: Single Tier 1 Primary CTA + Tier 2 Secondary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={workspaceHref}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                <PlayCircle className="h-4 w-4" />
                <span>{isCompleted ? "Review Course" : "Resume in Workspace"}</span>
              </Link>

              <Link
                href={`/courses/${course.courseId}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-slate-300 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                <BookOpen className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                <span>Course Outline</span>
              </Link>
            </div>
          </div>

          {/* Unobtrusive Switcher for Additional In-Progress Courses */}
          {spotlight.alternatives.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Also in progress:
              </span>
              {spotlight.alternatives.slice(0, 2).map((alt) => (
                <button
                  key={alt.courseId}
                  type="button"
                  onClick={() => setSpotlightOverride(alt.courseId)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                >
                  <span className="truncate max-w-[210px]">{alt.courseTitle}</span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    ({alt.progressPercent}%)
                  </span>
                  <ArrowRight className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
