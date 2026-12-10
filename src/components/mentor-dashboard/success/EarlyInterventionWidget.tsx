"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Send, CheckCircle2, RefreshCw, AlertCircle } from "lucide-react";

interface FlaggedStudent {
  studentId: string;
  studentName: string;
  email: string;
  avgProgress: number;
  riskLevel: "low" | "medium" | "high";
  detectedReason: string;
}

interface InterventionItem {
  id: string;
  studentId: string;
  studentName: string;
  riskLevel: string;
  reason: string;
  actionTaken: string;
  status: string;
  createdAt: string;
}

export function EarlyInterventionWidget() {
  const [flagged, setFlagged] = useState<FlaggedStudent[]>([]);
  const [interventions, setInterventions] = useState<InterventionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor/interventions");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load interventions");
      setFlagged(json.data?.flaggedStudents || []);
      setInterventions(json.data?.interventions || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not load intervention roster");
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

  const handleDispatchIntervention = async (student: FlaggedStudent) => {
    setBusyId(student.studentId);
    setError(null);
    try {
      const res = await fetch("/api/mentor/interventions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.studentId,
          riskLevel: student.riskLevel,
          reason: student.detectedReason,
          actionTaken: "Dispatched 1:1 mentor office hour invitation & recovery checklist",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to dispatch check-in");
      setInterventions((prev) => [json.data, ...prev]);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to trigger intervention");
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (id: string) => {
    try {
      const res = await fetch("/api/mentor/interventions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "resolved" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setInterventions((prev) => prev.map((iv) => (iv.id === id ? json.data : iv)));
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            <span>Early Intervention &amp; Retention Signals</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Automated inactivity &amp; progress-drop detection wired to notifications and automation jobs
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Scan Cohort</span>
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
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Detected At-Risk Signals */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Flagged Learners ({flagged.length})
            </h3>
            {flagged.length === 0 ? (
              <div className="p-6 rounded-3xl bg-card border border-border text-xs text-muted-foreground">
                All students are currently progressing above target cohort benchmarks.
              </div>
            ) : (
              flagged.map((st) => (
                <div key={st.studentId} className="p-4 rounded-3xl bg-card border border-border space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold">{st.studentName}</h4>
                      <span className="text-[11px] text-muted-foreground">{st.email}</span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        st.riskLevel === "high"
                          ? "bg-rose-500/15 text-rose-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {st.avgProgress}% avg
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{st.detectedReason}</p>
                  <button
                    type="button"
                    disabled={busyId === st.studentId}
                    onClick={() => handleDispatchIntervention(st)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Trigger Check-in Nudge</span>
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Dispatched Log */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Intervention Action Log ({interventions.length})
            </h3>
            {interventions.length === 0 ? (
              <div className="p-6 rounded-3xl bg-card border border-border text-xs text-muted-foreground">
                No interventions triggered yet.
              </div>
            ) : (
              interventions.map((iv) => (
                <div key={iv.id} className="p-4 rounded-3xl bg-card border border-border space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold">{iv.studentName}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        iv.status === "resolved"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-sky-500/15 text-sky-600"
                      }`}
                    >
                      {iv.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{iv.actionTaken}</p>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                    <span>{new Date(iv.createdAt).toLocaleDateString()}</span>
                    {iv.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={() => handleResolve(iv.id)}
                        className="inline-flex items-center gap-1 text-emerald-600 font-bold hover:underline"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
