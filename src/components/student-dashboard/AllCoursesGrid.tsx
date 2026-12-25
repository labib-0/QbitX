"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  PlusCircle,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { useStudentDashboard } from "./StudentDashboardContext";
import { getAdaptiveCourseGridClass } from "./dashboard-view-helpers";

export function AllCoursesGrid() {
  const { courses, refreshCourses, markCourseEnrolled } = useStudentDashboard();
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("All");

  const allCourses = courses.data;

  const handleEnroll = async (courseId: string) => {
    try {
      setEnrollingId(courseId);
      setEnrollError(null);
      const res = await fetch("/api/content/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Enrollment failed");
      }
      markCourseEnrolled(courseId);
    } catch (err: unknown) {
      setEnrollError(err instanceof Error ? err.message : "Could not enroll right now.");
    } finally {
      setEnrollingId(null);
    }
  };

  if (courses.loading && allCourses.length === 0) {
    return (
      <section className="space-y-4">
        <div className="h-7 w-48 rounded-lg bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      </section>
    );
  }

  if (courses.error && allCourses.length === 0) {
    return (
      <section
        id="my-courses"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Courses & Tracks
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{courses.error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshCourses()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </section>
    );
  }

  const categoryCounts = new Map<string, number>();
  for (const c of allCourses) {
    categoryCounts.set(c.category, (categoryCounts.get(c.category) || 0) + 1);
  }
  const categories = ["All", ...Array.from(categoryCounts.keys())];
  const filteredCourses =
    activeCategory === "All"
      ? allCourses
      : allCourses.filter((c) => c.category === activeCategory);

  const gridClass = getAdaptiveCourseGridClass(filteredCourses.length);

  return (
    <section id="my-courses" aria-label="Your Courses and Tracks" className="space-y-4 scroll-mt-24">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base sm:text-[17px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50">
            Your Courses & Tracks
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
            {allCourses.length} {allCourses.length === 1 ? "course" : "courses"}
          </span>
        </div>

        <Link
          href="/courses"
          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 hover:bg-sky-50/70 dark:hover:bg-sky-500/10 px-2.5 py-1.5 rounded-lg transition-colors"
        >
          <span>View full catalog</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Editorial Segmented Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter courses by category"
        className="flex flex-wrap items-center gap-1.5"
      >
        {categories.map((cat) => {
          const count = cat === "All" ? allCourses.length : categoryCounts.get(cat) || 0;
          const isActive = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                isActive
                  ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {enrollError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {enrollError}
        </div>
      )}

      {/* Adaptive Zero-Orphan Course Grid */}
      {filteredCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            No courses available in this category yet
          </p>
          <p>
            Visit the{" "}
            <Link href="/courses" className="text-sky-700 dark:text-sky-400 font-medium hover:underline">
              Public Course Catalog
            </Link>{" "}
            to explore upcoming engineering tracks.
          </p>
        </div>
      ) : (
        <div className={`grid ${gridClass} gap-4 sm:gap-5`}>
          {filteredCourses.map((course) => {
            const thumbnail =
              course.thumbnailUrl ||
              "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=600";
            const progress = Math.min(100, Math.max(0, Number(course.progressPercent || 0)));
            const isCompleted = course.enrollmentStatus === "completed" || progress >= 100;
            const isInProgress = progress > 0 && !isCompleted;

            return (
              <article
                key={course.id}
                className="group rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm transition-all flex flex-col"
              >
                {/* Cover Thumbnail */}
                <div className="relative aspect-[16/8.5] w-full overflow-hidden bg-slate-900">
                  <Image
                    src={thumbnail}
                    alt={course.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1536px) 50vw, 33vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-sm text-white text-[11px] font-medium truncate">
                      {course.category}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-sm text-slate-100 text-[11px] font-medium capitalize shrink-0">
                      {course.difficulty}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                      {course.title}
                    </h3>
                    <p className="text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {course.description}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Instructor:{" "}
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {course.instructorName || "QbitX Faculty"}
                      </span>
                    </p>
                  </div>

                  {/* Truthful Progress Status */}
                  <div className="space-y-3">
                    {isInProgress && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-sky-700 dark:text-sky-400">
                            In Progress
                          </span>
                          <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                            {progress}% complete
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuenow={progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${course.title} progress`}
                          className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                        >
                          <div
                            className="h-full rounded-full bg-sky-600 dark:bg-sky-500"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {isCompleted && (
                      <div className="flex items-center">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Completed</span>
                        </span>
                      </div>
                    )}

                    {!isInProgress && !isCompleted && (
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>{course.isEnrolled ? "Enrolled · Not started" : "Not started"}</span>
                        {course.durationHours ? (
                          <span className="tabular-nums">{course.durationHours}h track</span>
                        ) : null}
                      </div>
                    )}

                    {/* Calm Footer Buttons (Tier 2 Secondary) */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <Link
                        href={`/student/workspace?courseId=${course.id}`}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                          isInProgress
                            ? "bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30"
                            : "bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <span>
                          {isInProgress
                            ? "Resume Course"
                            : isCompleted
                            ? "Review Course"
                            : "Start Course"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>

                      <div className="flex items-center gap-1">
                        {!course.isEnrolled && (
                          <button
                            type="button"
                            onClick={() => void handleEnroll(course.id)}
                            disabled={enrollingId === course.id}
                            title="Enroll in course"
                            aria-label={`Enroll in ${course.title}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                          >
                            {enrollingId === course.id ? (
                              <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-600" />
                            ) : (
                              <PlusCircle className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <Link
                          href={`/courses/${course.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Course Outline"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Outline</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
