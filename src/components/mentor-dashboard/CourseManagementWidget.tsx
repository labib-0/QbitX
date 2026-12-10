"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Plus, ExternalLink, RefreshCw, AlertCircle, CheckCircle2, Clock } from "lucide-react";

interface CourseItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  difficulty: string;
  instructorName: string | null;
  durationHours: number | null;
  isPublished: boolean;
  status?: string;
}

export function CourseManagementWidget() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Web & AI Engineering");
  const [difficulty, setDifficulty] = useState<"beginner" | "intermediate" | "advanced">("intermediate");

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/content/courses");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load courses");
      setCourses(json.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not load curriculum catalog");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadCourses();
    });
    return () => {
      active = false;
    };
  }, [loadCourses]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/content/builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_course",
          title: title.trim(),
          category,
          difficulty,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to create draft course");
      if (json.data?.course) {
        setCourses((prev) => [json.data.course, ...prev]);
      }
      setTitle("");
      setShowCreate(false);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to create course");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-sky-500" />
            <span>Curriculum &amp; Course Authoring</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Manage published tracks, open Course Builder Studio, or draft new modules directly into PostgreSQL
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Course Draft</span>
          </button>
          <button
            type="button"
            onClick={loadCourses}
            className="p-2 rounded-xl bg-muted/60 hover:bg-muted border border-border"
            aria-label="Refresh courses"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateCourse} className="p-5 rounded-3xl bg-card border border-border grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Course Title (e.g. Distributed Graph Systems)"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium sm:col-span-2"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            className="px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
          />
          <div className="flex gap-2">
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as "beginner" | "intermediate" | "advanced")}
              className="flex-1 px-3 py-2.5 rounded-xl bg-background border border-border text-xs font-bold"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
            >
              {creating ? "..." : "Create"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No courses found. Create a new draft course to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courses.map((course) => (
            <div key={course.id} className="p-5 rounded-3xl bg-card border border-border flex flex-col justify-between gap-4 shadow-sm">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-muted text-muted-foreground">
                    {course.category} • {course.difficulty}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      course.isPublished
                        ? "bg-emerald-500/15 text-emerald-600"
                        : "bg-amber-500/15 text-amber-600"
                    }`}
                  >
                    {course.isPublished ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {course.isPublished ? "Published" : "Draft"}
                  </span>
                </div>
                <h3 className="text-sm font-extrabold">{course.title}</h3>
                <p className="text-xs text-muted-foreground">
                  Instructor: <strong>{course.instructorName || "Senior Faculty"}</strong> • {course.durationHours || 10}h
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border">
                <Link
                  href={`/student/workspace?courseId=${course.id}`}
                  className="text-xs font-bold text-muted-foreground hover:text-foreground"
                >
                  Preview Learner View
                </Link>
                <Link
                  href={`/mentor/builder/${course.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-400 text-xs font-extrabold"
                >
                  <span>Open Studio</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
