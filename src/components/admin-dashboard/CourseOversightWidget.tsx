"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, Star, Archive, CheckCircle2, EyeOff, RefreshCw, AlertCircle } from "lucide-react";

interface CourseOversightRow {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  instructorName: string | null;
  isPublished: boolean;
  isFeatured: boolean;
  status: string;
  enrollmentsCount: number;
  lessonsCount: number;
}

export function CourseOversightWidget() {
  const [courses, setCourses] = useState<CourseOversightRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/courses", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load courses");
      setCourses(json.data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch courses");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initCourses() {
      try {
        const res = await fetch("/api/admin/courses", { cache: "no-store" });
        const json = await res.json();
        if (!active) return;
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to load courses");
        setCourses(json.data || []);
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : "Failed to fetch courses");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initCourses();
    return () => {
      active = false;
    };
  }, []);

  const handleAction = async (
    id: string,
    action: "publish" | "unpublish" | "feature" | "unfeature" | "archive"
  ) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch("/api/admin/courses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Course update failed");
      setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...json.data } : c)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update course status");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <span>Platform Course Oversight</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Publish, feature, unpublish, or archive courses across the live QbitX catalog.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCourses()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
              />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No courses exist yet in the curriculum catalog.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Course</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Lessons</th>
                  <th className="px-4 py-3">Enrolled</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {courses.map((course) => (
                  <tr
                    key={course.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-5 py-3.5 max-w-md">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          {course.category}
                        </span>
                        {course.isFeatured && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium">
                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                            <span>Featured</span>
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {course.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {course.instructorName || "Faculty"}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                          course.isPublished
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                            : course.status === "archived"
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                            : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                        }`}
                      >
                        {course.isPublished ? "Active" : course.status}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {course.lessonsCount}
                    </td>

                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {course.enrollmentsCount}
                    </td>

                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === course.id}
                          onClick={() =>
                            void handleAction(
                              course.id,
                              course.isPublished ? "unpublish" : "publish"
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            course.isPublished
                              ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                              : "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                          }`}
                        >
                          {course.isPublished ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>{course.isPublished ? "Unpublish" : "Publish"}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === course.id}
                          onClick={() =>
                            void handleAction(
                              course.id,
                              course.isFeatured ? "unfeature" : "feature"
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              course.isFeatured ? "fill-amber-500 text-amber-500" : "text-slate-400"
                            }`}
                          />
                          <span>{course.isFeatured ? "Unfeature" : "Feature"}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === course.id || course.status === "archived"}
                          onClick={() => void handleAction(course.id, "archive")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40 transition-colors"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Archive</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
