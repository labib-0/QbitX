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
      const res = await fetch("/api/admin/courses");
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
        const res = await fetch("/api/admin/courses");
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
      setCourses((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...json.data } : c))
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update course status");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-red-500" />
            <span>Platform Course Oversight</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Publish, feature, unpublish, or archive courses across the live QbitX catalog
          </p>
        </div>

        <button
          type="button"
          onClick={loadCourses}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No courses exist yet in the curriculum catalog.
        </div>
      ) : (
        <div className="space-y-3">
          {courses.map((course) => (
            <div
              key={course.id}
              className="p-5 rounded-3xl bg-card border border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-muted text-muted-foreground uppercase">
                    {course.category}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      course.isPublished
                        ? "bg-emerald-500/15 text-emerald-600"
                        : course.status === "archived"
                        ? "bg-zinc-500/15 text-zinc-500"
                        : "bg-amber-500/15 text-amber-600"
                    }`}
                  >
                    {course.isPublished ? "published" : course.status}
                  </span>
                  {course.isFeatured && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-600 inline-flex items-center gap-1">
                      <Star className="h-3 w-3 fill-amber-500 text-amber-500" /> Featured
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-extrabold text-foreground truncate">{course.title}</h3>
                <p className="text-xs text-muted-foreground">
                  Instructor: <strong className="text-foreground">{course.instructorName || "Faculty"}</strong> •{" "}
                  {course.lessonsCount} lessons • {course.enrollmentsCount} enrolled students
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === course.id}
                  onClick={() => handleAction(course.id, course.isPublished ? "unpublish" : "publish")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    course.isPublished
                      ? "bg-muted/50 border-border hover:bg-muted"
                      : "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                  }`}
                >
                  {course.isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {course.isPublished ? "Unpublish" : "Publish"}
                </button>

                <button
                  type="button"
                  disabled={busyId === course.id}
                  onClick={() => handleAction(course.id, course.isFeatured ? "unfeature" : "feature")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-border bg-card hover:bg-muted"
                >
                  <Star className={`h-3.5 w-3.5 ${course.isFeatured ? "fill-amber-500 text-amber-500" : ""}`} />
                  {course.isFeatured ? "Unfeature" : "Feature"}
                </button>

                <button
                  type="button"
                  disabled={busyId === course.id || course.status === "archived"}
                  onClick={() => handleAction(course.id, "archive")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 disabled:opacity-40"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
