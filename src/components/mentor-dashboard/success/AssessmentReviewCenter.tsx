"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, RefreshCw, AlertCircle, CheckCircle2, Clock } from "lucide-react";

interface AssessmentSubmissionItem {
  id: string;
  projectId: string;
  projectTitle?: string;
  studentName?: string;
  status: string;
}

interface CohortStudentQuizSummary {
  id: string;
  name: string;
  track: string;
  avgQuizScore: number | null;
}

export function AssessmentReviewCenter() {
  const [submissions, setSubmissions] = useState<AssessmentSubmissionItem[]>([]);
  const [pendingMilestonesCount, setPendingMilestonesCount] = useState(0);
  const [students, setStudents] = useState<CohortStudentQuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [subRes, stuRes, msRes] = await Promise.all([
        fetch("/api/mentor/submissions"),
        fetch("/api/mentor/students"),
        fetch("/api/mentor/milestones?status=submitted"),
      ]);
      const subJson = await subRes.json();
      const stuJson = await stuRes.json();
      const msJson = await msRes.json().catch(() => ({ success: false }));
      if (!subRes.ok || !subJson.success) throw new Error(subJson.error || "Failed to load submissions");
      setSubmissions(subJson.data || []);
      setStudents(stuJson.data || []);
      if (msJson.success && Array.isArray(msJson.data)) {
        setPendingMilestonesCount(msJson.data.length);
      }
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to load assessment center");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-sky-500" />
            <span>Assessments &amp; Quiz Mastery Center</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Inspect cohort assessment outcomes alongside project submission evaluations
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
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
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
            <h3 className="text-sm font-extrabold">Student Quiz Averages</h3>
            {students.length === 0 ? (
              <p className="text-xs text-muted-foreground">No assessment attempts recorded yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {students.map((st) => (
                  <div key={st.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-extrabold">{st.name}</div>
                      <div className="text-muted-foreground text-[11px]">{st.track}</div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full font-extrabold ${
                        (st.avgQuizScore || 0) >= 80
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {st.avgQuizScore !== null ? `${st.avgQuizScore}%` : "Pending Quiz"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">
                Recent Project Submissions ({submissions.length})
              </h3>
              <div className="flex items-center gap-3">
                <Link
                  href="/mentor/assignments?tab=milestones"
                  className="text-xs font-bold text-purple-500 hover:underline"
                >
                  Milestones ({pendingMilestonesCount}) →
                </Link>
                <Link href="/mentor/assignments" className="text-xs font-bold text-sky-500 hover:underline">
                  Open Grader →
                </Link>
              </div>
            </div>
            {submissions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No project submissions queued right now.</p>
            ) : (
              <div className="divide-y divide-border">
                {submissions.slice(0, 6).map((sub) => (
                  <div key={sub.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{sub.projectTitle || sub.projectId}</div>
                      <div className="text-[11px] text-muted-foreground">By {sub.studentName || "Student"}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                        sub.status === "reviewed"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {sub.status === "reviewed" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {sub.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
