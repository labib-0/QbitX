"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Users, BookOpen, CheckCircle2, RefreshCw, AlertCircle, TrendingUp } from "lucide-react";

interface MentorStatsPayload {
  stats?: {
    pendingReviewsCount?: number;
  };
}

interface CohortStudentAnalytics {
  id: string;
  name: string;
  avgProgress: number;
  avgQuizScore: number | null;
}

interface MentorTeamAnalytics {
  id: string;
  name?: string;
}

export function MentorAnalyticsWidget() {
  const [stats, setStats] = useState<MentorStatsPayload | null>(null);
  const [students, setStudents] = useState<CohortStudentAnalytics[]>([]);
  const [teams, setTeams] = useState<MentorTeamAnalytics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, stuRes, teamsRes] = await Promise.all([
        fetch("/api/mentor/stats"),
        fetch("/api/mentor/students"),
        fetch("/api/mentor/teams"),
      ]);
      const statsJson = await statsRes.json();
      const stuJson = await stuRes.json();
      const teamsJson = await teamsRes.json();

      if (!statsRes.ok || !statsJson.success) throw new Error(statsJson.error || "Failed to load mentor stats");
      setStats(statsJson.data || {});
      setStudents(stuJson.data || []);
      setTeams(teamsJson.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to fetch cohort analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initAnalytics() {
      try {
        const [statsRes, stuRes, teamsRes] = await Promise.all([
          fetch("/api/mentor/stats"),
          fetch("/api/mentor/students"),
          fetch("/api/mentor/teams"),
        ]);
        const statsJson = await statsRes.json();
        const stuJson = await stuRes.json();
        const teamsJson = await teamsRes.json();

        if (!active) return;
        if (!statsRes.ok || !statsJson.success) {
          throw new Error(statsJson.error || "Failed to load mentor stats");
        }
        setStats(statsJson.data || {});
        setStudents(stuJson.data || []);
        setTeams(teamsJson.data || []);
      } catch (err: unknown) {
        if (active) {
          setError((err instanceof Error ? err.message : "") || "Failed to fetch cohort analytics");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void initAnalytics();
    return () => {
      active = false;
    };
  }, []);

  const avgProgress =
    students.length > 0
      ? Math.round(students.reduce((sum, s) => sum + (s.avgProgress || 0), 0) / students.length)
      : 0;
  const quizStudents = students.filter((s) => s.avgQuizScore !== null);
  const avgQuiz =
    quizStudents.length > 0
      ? Math.round(quizStudents.reduce((sum, s) => sum + (s.avgQuizScore ?? 0), 0) / quizStudents.length)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-sky-500" />
            <span>Live Cohort Analytics &amp; Mastery Telemetry</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Aggregated PostgreSQL metrics across learners, assessments, submissions, and capstone teams
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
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
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-3xl bg-card border border-border space-y-2 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-bold">
                <span>Active Cohort Students</span>
                <Users className="h-4 w-4 text-sky-500" />
              </div>
              <div className="text-2xl font-extrabold">{students.length}</div>
              <div className="text-[11px] text-emerald-500 font-semibold">Live verified profiles</div>
            </div>

            <div className="p-5 rounded-3xl bg-card border border-border space-y-2 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-bold">
                <span>Avg Curriculum Progress</span>
                <TrendingUp className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-extrabold">{avgProgress}%</div>
              <div className="text-[11px] text-muted-foreground">Across enrolled tracks</div>
            </div>

            <div className="p-5 rounded-3xl bg-card border border-border space-y-2 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-bold">
                <span>Assessment Mastery Avg</span>
                <CheckCircle2 className="h-4 w-4 text-purple-500" />
              </div>
              <div className="text-2xl font-extrabold">{avgQuiz}%</div>
              <div className="text-[11px] text-muted-foreground">{quizStudents.length} assessed learners</div>
            </div>

            <div className="p-5 rounded-3xl bg-card border border-border space-y-2 shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-bold">
                <span>Pending Reviews / Teams</span>
                <BookOpen className="h-4 w-4 text-amber-500" />
              </div>
              <div className="text-2xl font-extrabold">
                {stats?.stats?.pendingReviewsCount ?? 0} / {teams.length}
              </div>
              <div className="text-[11px] text-muted-foreground">Submissions &amp; active squads</div>
            </div>
          </div>

          <div className="p-5 rounded-3xl bg-card border border-border space-y-4 shadow-sm">
            <h3 className="text-sm font-extrabold">Learner Mastery Breakdown</h3>
            {students.length === 0 ? (
              <p className="text-xs text-muted-foreground">No learner records found.</p>
            ) : (
              <div className="space-y-3">
                {students.map((stu) => (
                  <div key={stu.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{stu.name}</span>
                      <span className="text-muted-foreground">
                        {stu.avgProgress}% progress {stu.avgQuizScore !== null ? `• ${stu.avgQuizScore}% quiz avg` : ""}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          stu.avgProgress >= 75
                            ? "bg-emerald-500"
                            : stu.avgProgress >= 45
                            ? "bg-sky-500"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${Math.max(4, stu.avgProgress)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
