"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag, CheckCircle2, EyeOff, AlertTriangle, RefreshCw, AlertCircle, XCircle } from "lucide-react";

interface ModerationReport {
  id: string;
  targetType: string;
  targetId: string;
  targetTitle: string;
  contentExcerpt: string | null;
  reportedUserName: string | null;
  reporterName: string | null;
  reason: string;
  severity: string;
  status: string;
  moderatorNotes: string | null;
  createdAt: string;
}

export function ModerationWidget() {
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [actingId, setActingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== "all" ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/admin/moderation${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to fetch moderation reports");
      }
      setReports(json.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to load moderation queue");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadReports();
    });
    return () => {
      active = false;
    };
  }, [loadReports]);

  const handleAction = async (id: string, action: "approve" | "hide" | "warn" | "dismiss") => {
    setActingId(id);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update moderation report");
      }
      setReports((prev) => prev.map((r) => (r.id === id ? json.data : r)));
      setFeedback(`Report updated cleanly (${action}). Audit trail recorded.`);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Moderation update failed");
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Flag className="h-5 w-5 text-amber-500" />
            <span>Trust &amp; Content Moderation Queue</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Review flagged workspace discussions, capstone submissions, and issue user conduct warnings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-card border border-border text-xs font-bold"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="hidden">Hidden</option>
            <option value="warned">Warned</option>
          </select>
          <button
            type="button"
            onClick={loadReports}
            className="p-2 rounded-xl bg-muted/60 hover:bg-muted border border-border"
            aria-label="Refresh moderation queue"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
          {feedback}
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No flagged content items match this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <div key={report.id} className="p-5 rounded-3xl bg-card border border-border space-y-3 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-muted text-foreground">
                      {report.targetType}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        report.severity === "high"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                          : report.severity === "medium"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                      }`}
                    >
                      {report.severity} severity
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        report.status === "pending"
                          ? "bg-amber-500/15 text-amber-600"
                          : report.status === "approved"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-rose-500/15 text-rose-600"
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-foreground">{report.targetTitle}</h3>
                </div>
                <span className="text-[11px] text-muted-foreground font-mono">
                  {new Date(report.createdAt).toLocaleDateString()}
                </span>
              </div>

              {report.contentExcerpt && (
                <div className="p-3 rounded-2xl bg-muted/40 border border-border text-xs text-muted-foreground">
                  &ldquo;{report.contentExcerpt}&rdquo;
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-muted-foreground">
                  <span>Author: <strong className="text-foreground">{report.reportedUserName || "Unknown"}</strong></span>
                  <span className="mx-2">•</span>
                  <span>Reason: <strong className="text-foreground">{report.reason}</strong></span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={actingId === report.id}
                    onClick={() => handleAction(report.id, "approve")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-bold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={actingId === report.id}
                    onClick={() => handleAction(report.id, "hide")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 font-bold"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide
                  </button>
                  <button
                    type="button"
                    disabled={actingId === report.id}
                    onClick={() => handleAction(report.id, "warn")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 font-bold"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Warn User
                  </button>
                  <button
                    type="button"
                    disabled={actingId === report.id}
                    onClick={() => handleAction(report.id, "dismiss")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted hover:bg-muted/80 text-muted-foreground font-bold"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
