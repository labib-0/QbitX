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
} from "lucide-react";
import {
  MilestoneReviewDrawer,
  type MilestoneReviewItem,
} from "./MilestoneReviewDrawer";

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

export function AssignmentReviewWidget() {
  const [activeTab, setActiveTab] = useState<"submissions" | "milestones">("submissions");
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [milestones, setMilestones] = useState<MilestoneReviewItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSub, setSelectedSub] = useState<SubmissionItem | null>(null);
  const [selectedMilestone, setSelectedMilestone] = useState<MilestoneReviewItem | null>(null);
  const [givenScore, setGivenScore] = useState<number>(95);
  const [commentText, setCommentText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gradedSuccess, setGradedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        fetch("/api/mentor/submissions", { cache: "no-store" }),
        fetch("/api/mentor/milestones", { cache: "no-store" }),
      ]);
      const subJson = await subRes.json();
      const msJson = await msRes.json().catch(() => ({ success: false }));

      if (!subRes.ok || !subJson.success) {
        throw new Error(subJson.error || "Failed to load submissions");
      }
      setSubmissions(Array.isArray(subJson.data) ? subJson.data : []);
      if (msRes.ok && msJson.success && Array.isArray(msJson.data)) {
        setMilestones(msJson.data);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch review queues.");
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
      setError(err instanceof Error ? err.message : "Failed to submit evaluation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingSubCount = submissions.filter((s) => s.status === "pending_review").length;
  const pendingMsCount = milestones.filter((m) => m.status === "submitted").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <span>Assignment &amp; Milestone Review Workspace</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Evaluate capstone submissions, inspect milestone PR deliverables, and endorse verified skills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
            {pendingSubCount} Final Reviews
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-xs font-medium text-amber-700 dark:text-amber-300 tabular-nums">
            {pendingMsCount} Milestones Awaiting
          </span>
        </div>
      </div>

      {/* Editorial Segmented Mode Tabs */}
      <div
        role="tablist"
        aria-label="Review queue mode"
        className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/70 dark:border-slate-700"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "submissions"}
          onClick={() => setActiveTab("submissions")}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
            activeTab === "submissions"
              ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-2xs"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <FileCheck className="h-3.5 w-3.5" />
          <span>Final Project Submissions ({submissions.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "milestones"}
          onClick={() => setActiveTab("milestones")}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
            activeTab === "milestones"
              ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-2xs"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" />
          <span>Project Milestones Queue ({pendingMsCount} pending)</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : activeTab === "submissions" ? (
        submissions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-14 px-6 text-center space-y-2">
            <FileCheck className="h-8 w-8 text-slate-400 mx-auto" />
            <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              No Final Project Submissions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Students have not submitted any final capstones yet.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src={
                      sub.studentAvatar ||
                      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150"
                    }
                    alt={sub.studentName}
                    width={42}
                    height={42}
                    className="h-[42px] w-[42px] rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {sub.assignmentTitle}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {sub.studentName} · {sub.courseTitle}
                    </p>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums block">
                      Submitted {new Date(sub.submittedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border tabular-nums ${
                      sub.status === "graded"
                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                    }`}
                  >
                    {sub.status === "graded"
                      ? `Graded: ${sub.provisionalScore}/100`
                      : "Pending Evaluation"}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSub(sub);
                      setGivenScore(sub.provisionalScore || 92);
                      setCommentText(sub.mentorComment || "");
                    }}
                    className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-medium transition-colors"
                  >
                    {sub.status === "graded" ? "View Evaluation" : "Open Review"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : milestones.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-14 px-6 text-center space-y-2">
          <GitBranch className="h-8 w-8 text-slate-400 mx-auto" />
          <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            No Submitted Milestones Queued
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            When students check off deliverables and submit a PR link, they appear here for review.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {milestones.map((ms) => (
            <div
              key={ms.id}
              className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-medium tabular-nums">
                    Phase {ms.orderIndex}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                      ms.status === "approved"
                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                        : ms.status === "submitted"
                        ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                        : ms.status === "changes_requested"
                        ? "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200/80 dark:border-red-500/30"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {ms.status.replace("_", " ")}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {new Date(ms.updatedAt).toLocaleDateString()}
                  </span>
                </div>

                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {ms.projectTitle} — {ms.milestoneTitle}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                  {ms.studentName} · {ms.studentEmail}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {ms.prUrl && (
                  <a
                    href={ms.prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-medium text-sky-700 dark:text-sky-400 transition-colors"
                  >
                    <GitPullRequest className="h-3.5 w-3.5" />
                    <span>PR</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedMilestone(ms)}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-medium transition-colors"
                >
                  Review Milestone
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Milestone Slide-Over Drawer */}
      <MilestoneReviewDrawer
        key={selectedMilestone?.id || "none"}
        milestone={selectedMilestone}
        onClose={() => setSelectedMilestone(null)}
        onDecisionSaved={fetchQueues}
      />

      {/* Submission Review Modal */}
      {selectedSub && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Submission Review"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setSelectedSub(null);
          }}
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-0.5 min-w-0">
                <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 uppercase tracking-[0.06em] block">
                  Submission Review
                </span>
                <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                  {selectedSub.assignmentTitle}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close submission review"
                onClick={() => setSelectedSub(null)}
                disabled={isSubmitting}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700 space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Student:{" "}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedSub.studentName}
                </strong>
              </p>
              {selectedSub.repoUrl && (
                <a
                  href={selectedSub.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-sky-700 dark:text-sky-400 hover:underline break-all"
                >
                  <span>Repository: {selectedSub.repoUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              )}
            </div>

            <form onSubmit={handleGradeSubmission} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <label className="text-slate-900 dark:text-slate-100">
                    Provisional Score (50 – 100)
                  </label>
                  <span className="text-sky-700 dark:text-sky-400 font-semibold tabular-nums">
                    {givenScore} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={givenScore}
                  disabled={isSubmitting}
                  onChange={(e) => setGivenScore(parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-900 dark:text-slate-100 block">
                  Mentor Feedback Comment
                </label>
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Highlight architecture strengths, edge cases, and next steps..."
                  required
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-none"
                />
              </div>

              {gradedSuccess ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center justify-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Provisional grade submitted successfully.</span>
                </div>
              ) : (
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSub(null)}
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Submit Grade &amp; Feedback</span>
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
