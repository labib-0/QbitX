"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Clock, Trophy, BookOpen, RefreshCw, AlertCircle, Activity } from "lucide-react";

interface AnalyticsStats {
  completedLessonsCount?: number;
  averageProgressPercent?: number;
  xp?: number;
  level?: number;
}

interface AnalyticsCourseItem {
  courseId: string;
  courseTitle: string;
  progressPercent?: number;
}

interface AnalyticsEventItem {
  id: string;
  eventType: string;
  createdAt: string;
}

interface AnalyticsDashboardData {
  stats?: AnalyticsStats;
  activeCourses?: AnalyticsCourseItem[];
}

export function AnalyticsWidget() {
  const [dashboard, setDashboard] = useState<AnalyticsDashboardData | null>(null);
  const [events, setEvents] = useState<AnalyticsEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, evtRes] = await Promise.all([
        fetch("/api/student/dashboard"),
        fetch("/api/workspace/events"),
      ]);
      const dashJson = await dashRes.json();
      const evtJson = await evtRes.json();

      if (!dashRes.ok || !dashJson.success) throw new Error(dashJson.error || "Failed to load analytics");
      setDashboard(dashJson.data);
      if (evtRes.ok && evtJson.success) {
        setEvents(evtJson.data?.recentEvents || []);
      }
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not load learning analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAnalytics();
    });
    return () => {
      active = false;
    };
  }, [loadAnalytics]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
        <div className="h-48 rounded-3xl bg-muted/40 animate-pulse border border-border" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const stats = dashboard?.stats || {};
  const courses = dashboard?.activeCourses || [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-extrabold flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-sky-500" />
            <span>Personal Mastery &amp; Progress Telemetry</span>
          </h3>
          <p className="text-[11px] text-muted-foreground">Live PostgreSQL metrics from courses, lessons, and coding labs</p>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          className="p-1.5 rounded-xl bg-muted/60 hover:bg-muted border border-border"
          aria-label="Refresh analytics"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-3xl bg-card border border-border space-y-1">
          <div className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-sky-500" />
            <span>Lessons Completed</span>
          </div>
          <div className="text-2xl font-extrabold">{stats.completedLessonsCount ?? 0}</div>
          <div className="text-[11px] text-emerald-500 font-semibold">
            {stats.averageProgressPercent ?? 0}% avg course mastery
          </div>
        </div>

        <div className="p-4 rounded-3xl bg-card border border-border space-y-1">
          <div className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            <span>Experience Points</span>
          </div>
          <div className="text-2xl font-extrabold">{stats.xp ?? 0} XP</div>
          <div className="text-[11px] text-muted-foreground font-semibold">Level {stats.level ?? 1}</div>
        </div>

        <div className="p-4 rounded-3xl bg-card border border-border space-y-1">
          <div className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-purple-500" />
            <span>Tracked Events</span>
          </div>
          <div className="text-2xl font-extrabold">{events.length}</div>
          <div className="text-[11px] text-muted-foreground font-semibold">Recent workspace logs</div>
        </div>
      </div>

      {/* Per-Course Mastery Bars */}
      <div className="p-5 rounded-3xl bg-card border border-border space-y-3">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">Course Completion Breakdown</h4>
        {courses.length === 0 ? (
          <p className="text-xs text-muted-foreground">No active courses yet.</p>
        ) : (
          <div className="space-y-3">
            {courses.map((c) => (
              <div key={c.courseId} className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="truncate">{c.courseTitle}</span>
                  <span className="text-sky-500">{c.progressPercent || 0}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                    style={{ width: `${Math.max(4, c.progressPercent || 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {events.length > 0 && (
        <div className="p-4 rounded-3xl bg-card border border-border space-y-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-emerald-500" />
            <span>Recent Learning Telemetry</span>
          </h4>
          <div className="divide-y divide-border text-xs">
            {events.slice(0, 5).map((ev) => (
              <div key={ev.id} className="py-2 flex items-center justify-between">
                <span className="font-bold">{ev.eventType}</span>
                <span className="text-[11px] text-muted-foreground">
                  {new Date(ev.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
