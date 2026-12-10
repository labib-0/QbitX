"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Layers } from "lucide-react";

interface ModuleTrackRecentCourse {
  courseId: string;
  courseTitle: string;
  progressPercent?: number;
}

interface ModuleTrackEntry {
  id: string;
  title: string;
}

export function ModuleTrackBar() {
  const [recentCourse, setRecentCourse] = useState<ModuleTrackRecentCourse | null>(null);
  const [modules, setModules] = useState<ModuleTrackEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/student/dashboard")
      .then((res) => res.json())
      .then(async (json) => {
        if (!active || !json.success || !json.data?.recentCourse) return;
        const course = json.data.recentCourse;
        setRecentCourse(course);

        try {
          const cRes = await fetch(`/api/content/courses/${encodeURIComponent(course.courseId)}`);
          const cJson = await cRes.json();
          if (active && cJson.success && Array.isArray(cJson.data?.modules)) {
            setModules(cJson.data.modules);
          }
        } catch {
          // ignore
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
    return <div className="h-24 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  if (!recentCourse) {
    return (
      <div className="p-4 rounded-3xl bg-card border border-border flex items-center justify-between text-xs text-muted-foreground">
        <span>Enroll in a course to track your module progression timeline.</span>
        <Link href="/student/courses" className="font-extrabold text-sky-500 hover:underline">
          Browse Catalog →
        </Link>
      </div>
    );
  }

  const pct = Number(recentCourse.progressPercent || 0);

  return (
    <div className="p-5 rounded-3xl bg-card border border-border space-y-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-sky-500" />
          <span className="text-xs font-extrabold">{recentCourse.courseTitle}</span>
        </div>
        <Link
          href={`/student/workspace?courseId=${recentCourse.courseId}`}
          className="text-xs font-extrabold text-sky-500 hover:underline"
        >
          {pct}% Complete • Resume →
        </Link>
      </div>

      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all" style={{ width: `${pct}%` }} />
      </div>

      {modules.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          {modules.slice(0, 3).map((m, idx) => {
            const threshold = ((idx + 1) / Math.max(1, modules.length)) * 100;
            const done = pct >= threshold;
            return (
              <div key={m.id} className="flex items-center gap-2 text-[11px] p-2 rounded-xl bg-muted/40 border border-border">
                {done ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                )}
                <span className="truncate font-semibold">{m.title}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
