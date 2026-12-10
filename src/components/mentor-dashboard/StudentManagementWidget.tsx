"use client";

import { useCallback, useEffect, useState } from "react";
import { GraduationCap, Search, RefreshCw, AlertCircle } from "lucide-react";

interface StudentRosterRow {
  id: string;
  name: string;
  email: string;
  university: string;
  track: string;
  xp: number | null;
  level: number | null;
  enrolledCourses: number;
  avgProgress: number;
  avgQuizScore: number | null;
  riskStatus: "thriving" | "watch" | "at_risk";
}

export function StudentManagementWidget() {
  const [students, setStudents] = useState<StudentRosterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor/students");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load student roster");
      setStudents(json.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not load cohort students");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initStudents() {
      try {
        const res = await fetch("/api/mentor/students");
        const json = await res.json();
        if (!active) return;
        if (!res.ok || !json.success) throw new Error(json.error || "Failed to load student roster");
        setStudents(json.data || []);
      } catch (err: unknown) {
        if (active) {
          setError((err instanceof Error ? err.message : "") || "Could not load cohort students");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void initStudents();
    return () => {
      active = false;
    };
  }, []);

  const filtered = students.filter(
    (s) =>
      !search.trim() ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase()) ||
      s.university.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-sky-500" />
            <span>Cohort Students &amp; Progress Roster</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Live learner progress, quiz averages, XP levels, and early-warning risk flags across {students.length} enrolled students
          </p>
        </div>

        <button
          type="button"
          onClick={loadStudents}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student name, email, or university..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-card border border-border text-xs font-medium outline-none"
        />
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
            <div key={i} className="h-20 rounded-2xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No students match your search criteria.
        </div>
      ) : (
        <div className="rounded-3xl bg-card border border-border divide-y divide-border overflow-hidden">
          {filtered.map((s) => (
            <div key={s.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-muted/20">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold">{s.name}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      s.riskStatus === "thriving"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : s.riskStatus === "watch"
                        ? "bg-sky-500/15 text-sky-600"
                        : "bg-rose-500/15 text-rose-600"
                    }`}
                  >
                    {s.riskStatus.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {s.email} • {s.university} • <strong>{s.track}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 text-xs">
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Courses</div>
                  <div className="font-extrabold">{s.enrolledCourses}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Progress</div>
                  <div className="font-extrabold text-sky-500">{s.avgProgress}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Quiz Avg</div>
                  <div className="font-extrabold">{s.avgQuizScore !== null ? `${s.avgQuizScore}%` : "—"}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">XP / Lvl</div>
                  <div className="font-extrabold">{s.xp || 0} XP</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
