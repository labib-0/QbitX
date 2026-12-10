"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  FileCheck,
  ExternalLink,
  CheckCircle2,
  X,
  Loader2,
  GitBranch,
  GitPullRequest,
  AlertTriangle,
} from "lucide-react";

interface SubmissionItem {
  id: string;
  projectId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentAvatar: string | null;
  assignmentTitle: string;
  courseTitle: string;
  repoUrl: string;
  liveDemoUrl: string | null;
  status: string;
  provisionalScore: number | null;
  mentorComment: string | null;
  submittedAt: string;
}

interface MentorMilestoneQueueItem {
  id: string;
  projectId: string;
  projectTitle: string;
  milestoneId: string;
  milestoneTitle: string;
  orderIndex: number;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentImage: string | null;
  status: "submitted" | "approved" | "changes_requested" | "in_progress";
  checklistCompleted: string[];
  prUrl: string | null;
  submissionNotes: string | null;
  mentorFeedback: string | null;
  reviewedBy: string | null;
  updatedAt: string;
}

export function AssignmentReviewWidget() {
  const [activeTab, setActiveTab] = useState<"submissions" | "milestones">("submissions");
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [milestones, setMilestones] = useState<MentorMilestoneQueueItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSub, setSelectedSub] = useState<SubmissionItem | null>(null);
  const [givenScore, setGivenScore] = useState<number>(95);
  const [commentText, setCommentText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gradedSuccess, setGradedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Milestone Review Drafts
  const [msFeedbackDrafts, setMsFeedbackDrafts] = useState<Record<string, string>>({});
  const [msEndorseDrafts, setMsEndorseDrafts] = useState<Record<string, boolean>>({});
  const [busyMilestoneId, setBusyMilestoneId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      if (typeof window !== "undefined") {
        const tabParam = new URLSearchParams(window.location.search).get("tab");
        if (tabParam === "milestones") setActiveTab("milestones");
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const fetchQueues = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [subRes, msRes] = await Promise.all([
        fetch("/api/mentor/submissions"),
        fetch("/api/mentor/milestones"),
      ]);
      const subJson = await subRes.json();
      const msJson = await msRes.json().catch(() => ({ success: false }));

      if (!subRes.ok || !subJson.success) {
        throw new Error(subJson.error || "Failed to load submissions");
      }
      setSubmissions(Array.isArray(subJson.data) ? subJson.data : []);
      if (msRes.ok && msJson.success && Array.isArray(msJson.data)) {
        setMilestones(msJson.data);
        const drafts: Record<string, string> = {};
        for (const item of msJson.data as MentorMilestoneQueueItem[]) {
          drafts[item.id] = item.mentorFeedback || "";
        }
        setMsFeedbackDrafts(drafts);
      }
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to fetch review queues.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void fetchQueues();
    });
    return () => {
      active = false;
    };
  }, [fetchQueues]);

  const handleGradeSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSub || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(selectedSub.projectId)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: selectedSub.id,
          score: givenScore,
          feedbackMarkdown: commentText.trim(),
          status: "approved",
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to submit review");
      }

      setGradedSuccess(true);
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === selectedSub.id
            ? { ...s, status: "graded", provisionalScore: givenScore, mentorComment: commentText }
            : s
        )
      );

      setTimeout(() => {
        setGradedSuccess(false);
        setSelectedSub(null);
      }, 1200);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to submit evaluation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMilestoneDecision = async (
    item: MentorMilestoneQueueItem,
    decision: "approved" | "changes_requested"
  ) => {
    const feedback = (msFeedbackDrafts[item.id] || "").trim();
    if (feedback.length < 3) {
      setError("Please enter rubric feedback (at least 3 characters) before submitting your decision.");
      return;
    }

    setBusyMilestoneId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(item.projectId)}/milestones`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          milestoneId: item.milestoneId,
          studentId: item.studentId,
          status: decision,
          mentorFeedback: feedback,
          endorseSkills: decision === "approved" && Boolean(msEndorseDrafts[item.id]),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not save milestone evaluation");
      }
      await fetchQueues();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Milestone evaluation failed.");
    } finally {
      setBusyMilestoneId(null);
    }
  };

  const pendingSubCount = submissions.filter((s) => s.status === "pending_review").length;
  const pendingMsCount = milestones.filter((m) => m.status === "submitted").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-foreground font-heading flex items-center gap-2">
            <FileCheck className="h-6 w-6 text-purple-500" />
            <span>Assignment &amp; Milestone Review Workspace</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Evaluate capstone submissions, inspect milestone PR deliverables, and endorse verified skills.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-xs font-extrabold bg-purple-500/10 text-purple-600 dark:text-purple-300 px-3 py-1.5 rounded-full border border-purple-500/20">
            {pendingSubCount} Final Reviews
          </span>
          <span className="text-xs font-extrabold bg-sky-500/10 text-sky-600 dark:text-sky-300 px-3 py-1.5 rounded-full border border-sky-500/20">
            {pendingMsCount} Milestones Awaiting
          </span>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("submissions")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === "submissions"
              ? "bg-purple-600 text-white shadow-sm"
              : "bg-muted/60 text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileCheck className="h-3.5 w-3.5" />
          <span>Final Project Submissions ({submissions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("milestones")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === "milestones"
              ? "bg-sky-600 text-white shadow-sm"
              : "bg-muted/60 text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" />
          <span>Project Milestones Queue ({pendingMsCount} pending)</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-destructive/10 border border-destructive/20 text-xs text-destructive font-medium">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
          <p className="text-xs font-medium">Loading mentor review queues from database...</p>
        </div>
      ) : activeTab === "submissions" ? (
        submissions.length === 0 ? (
          <div className="text-center py-16 rounded-3xl border border-dashed border-border p-8 space-y-2">
            <FileCheck className="h-10 w-10 text-muted-foreground mx-auto opacity-50" />
            <h3 className="font-bold text-sm text-foreground">No Final Project Submissions</h3>
            <p className="text-xs text-muted-foreground">
              Students have not submitted any final capstones yet.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-3xl border border-border bg-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm hover:border-purple-500/40 transition-all"
              >
                <div className="flex items-center gap-3">
                  <Image
                    src={
                      sub.studentAvatar ||
                      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150"
                    }
                    alt={sub.studentName}
                    width={44}
                    height={44}
                    className="rounded-2xl object-cover shrink-0"
                  />
                  <div className="space-y-0.5">
                    <h3 className="font-extrabold text-base text-foreground font-heading">
                      {sub.assignmentTitle}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Student: <strong className="text-foreground">{sub.studentName}</strong> • {sub.courseTitle}
                    </p>
                    <span className="text-[10px] font-mono text-muted-foreground block">
                      Submitted: {new Date(sub.submittedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-extrabold px-3 py-1 rounded-full border ${
                      sub.status === "graded"
                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                        : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                    }`}
                  >
                    {sub.status === "graded" ? `Graded: ${sub.provisionalScore}/100` : "Pending Evaluation"}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSub(sub);
                      setGivenScore(sub.provisionalScore || 92);
                      setCommentText(sub.mentorComment || "");
                    }}
                    className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold shadow-md shadow-purple-500/20 transition-all"
                  >
                    {sub.status === "graded" ? "View Evaluation" : "Open Review Workspace"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : milestones.length === 0 ? (
        <div className="text-center py-16 rounded-3xl border border-dashed border-border p-8 space-y-2">
          <GitBranch className="h-10 w-10 text-muted-foreground mx-auto opacity-50" />
          <h3 className="font-bold text-sm text-foreground">No Submitted Milestones Queued</h3>
          <p className="text-xs text-muted-foreground">
            When students check off milestone deliverables and submit a PR link, they appear here for review.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {milestones.map((ms) => {
            const isBusy = busyMilestoneId === ms.id;
            return (
              <div
                key={ms.id}
                className="rounded-3xl border border-border bg-card p-6 space-y-4 shadow-sm"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-sky-500/10 text-sky-500">
                        Phase {ms.orderIndex}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                          ms.status === "approved"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : ms.status === "submitted"
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : ms.status === "changes_requested"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {ms.status.replace("_", " ")}
                      </span>
                    </div>
                    <h3 className="font-extrabold text-base text-foreground font-heading">
                      {ms.projectTitle} — {ms.milestoneTitle}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Student: <strong className="text-foreground">{ms.studentName}</strong> ({ms.studentEmail})
                    </p>
                  </div>

                  {ms.prUrl && (
                    <a
                      href={ms.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 border border-border text-xs font-bold text-sky-500 shrink-0"
                    >
                      <GitPullRequest className="h-3.5 w-3.5" />
                      <span>Inspect PR</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {ms.checklistCompleted && ms.checklistCompleted.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {ms.checklistCompleted.map((itemText, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{itemText}</span>
                      </span>
                    ))}
                  </div>
                )}

                {ms.submissionNotes && (
                  <p className="text-xs text-muted-foreground bg-muted/40 rounded-xl p-3 border border-border">
                    <strong className="text-foreground">Student Notes:</strong> {ms.submissionNotes}
                  </p>
                )}

                <div className="space-y-3 pt-2 border-t border-border/60">
                  <textarea
                    rows={2}
                    placeholder="Enter rubric feedback for this milestone deliverable..."
                    value={msFeedbackDrafts[ms.id] ?? ""}
                    disabled={isBusy}
                    onChange={(e) =>
                      setMsFeedbackDrafts((prev) => ({ ...prev, [ms.id]: e.target.value }))
                    }
                    className="w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-xs resize-none"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(msEndorseDrafts[ms.id])}
                        onChange={(e) =>
                          setMsEndorseDrafts((prev) => ({ ...prev, [ms.id]: e.target.checked }))
                        }
                        className="rounded border-border text-emerald-600"
                      />
                      <span>Endorse related student project skills upon approval</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleMilestoneDecision(ms, "changes_requested")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-extrabold disabled:opacity-50"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Request Revision</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleMilestoneDecision(ms, "approved")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>Approve Milestone</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Review Modal */}
      {selectedSub && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setSelectedSub(null);
          }}
        >
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <span className="text-[10px] font-extrabold text-purple-500 uppercase tracking-wider block">
                  Submission Review
                </span>
                <h3 className="font-extrabold text-lg text-foreground font-heading">
                  {selectedSub.assignmentTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                disabled={isSubmitting}
                className="p-1 rounded-xl bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-2 text-xs">
              <p className="text-muted-foreground">
                Student: <strong className="text-foreground">{selectedSub.studentName}</strong>
              </p>
              {selectedSub.repoUrl && (
                <a
                  href={selectedSub.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-sky-500 hover:underline"
                >
                  <span>Open Submission Repository: {selectedSub.repoUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <form onSubmit={handleGradeSubmission} className="space-y-4">
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-extrabold">
                  <label className="text-foreground">Provisional Score (0 - 100)</label>
                  <span className="text-purple-500">{givenScore} / 100</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={givenScore}
                  disabled={isSubmitting}
                  onChange={(e) => setGivenScore(parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-purple-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground block">Mentor Feedback Comment</label>
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Great implementation! Code formatting is clean, architecture is well structured..."
                  required
                  disabled={isSubmitting}
                  className="w-full rounded-2xl bg-muted/40 border border-border px-4 py-3 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                />
              </div>

              {gradedSuccess ? (
                <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs font-extrabold flex items-center justify-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Provisional Grade Submitted Successfully!</span>
                </div>
              ) : (
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSub(null)}
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-muted text-xs font-bold text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold shadow-md shadow-purple-500/20 flex items-center gap-1.5"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Submit Grade & Feedback
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
