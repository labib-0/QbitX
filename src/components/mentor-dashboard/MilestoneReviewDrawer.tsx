"use client";

import { useEffect, useState } from "react";
import {
  X,
  GitPullRequest,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  GitBranch,
} from "lucide-react";

export interface MilestoneReviewItem {
  id: string;
  projectId: string;
  projectTitle: string;
  milestoneId: string;
  milestoneTitle: string;
  orderIndex: number;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentImage?: string | null;
  status: "submitted" | "approved" | "changes_requested" | "in_progress";
  checklistCompleted: string[];
  prUrl: string | null;
  submissionNotes: string | null;
  mentorFeedback: string | null;
  reviewedBy: string | null;
  updatedAt: string;
}

interface MilestoneReviewDrawerProps {
  milestone: MilestoneReviewItem | null;
  onClose: () => void;
  onDecisionSaved: () => Promise<void> | void;
}

export function MilestoneReviewDrawer({
  milestone,
  onClose,
  onDecisionSaved,
}: MilestoneReviewDrawerProps) {
  const [feedback, setFeedback] = useState(milestone?.mentorFeedback || "");
  const [endorseSkills, setEndorseSkills] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!milestone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [milestone, busy, onClose]);

  if (!milestone) return null;

  const submitDecision = async (decision: "approved" | "changes_requested") => {
    const trimmed = feedback.trim();
    if (trimmed.length < 3) {
      setError("Please enter rubric feedback (at least 3 characters) before saving.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(milestone.projectId)}/milestones`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            milestoneId: milestone.milestoneId,
            studentId: milestone.studentId,
            status: decision,
            mentorFeedback: trimmed,
            endorseSkills: decision === "approved" && endorseSkills,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not save milestone evaluation.");
      }
      await onDecisionSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Milestone review failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Review Milestone"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
        onClick={() => !busy && onClose()}
      />

      <div className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-sky-700 dark:text-sky-400">
                <GitBranch className="h-3.5 w-3.5" />
                <span>Phase {milestone.orderIndex} Milestone</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                  milestone.status === "approved"
                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                    : milestone.status === "changes_requested"
                    ? "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30"
                    : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                }`}
              >
                {milestone.status.replace("_", " ")}
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {milestone.milestoneTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {milestone.projectTitle}
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close milestone review drawer"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Student Info Well */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {milestone.studentName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {milestone.studentEmail}
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {new Date(milestone.updatedAt).toLocaleDateString()}
              </span>
            </div>

            {milestone.prUrl && (
              <a
                href={milestone.prUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 text-xs font-medium text-sky-700 dark:text-sky-400 transition-colors"
              >
                <GitPullRequest className="h-3.5 w-3.5" />
                <span>Inspect Pull Request</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* Checklist */}
          {milestone.checklistCompleted.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Completed Deliverables
              </h3>
              <ul className="space-y-1.5">
                {milestone.checklistCompleted.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 rounded-lg border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-500/10 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Student Notes */}
          {milestone.submissionNotes && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Submission Notes
              </h3>
              <p className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {milestone.submissionNotes}
              </p>
            </div>
          )}

          {/* Feedback Form */}
          <div className="space-y-2">
            <label
              htmlFor="milestone-rubric-feedback"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              Rubric Feedback
            </label>
            <textarea
              id="milestone-rubric-feedback"
              rows={4}
              value={feedback}
              disabled={busy}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Summarize architecture quality, edge-case coverage, and specific revisions if needed..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-none"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={endorseSkills}
              disabled={busy}
              onChange={(e) => setEndorseSkills(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            <span className="leading-snug">
              <strong className="font-medium text-slate-900 dark:text-slate-100 block">
                Endorse verified skills on approval
              </strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Upgrades related student competencies to Mentor-Endorsed on their portfolio.
              </span>
            </span>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void submitDecision("changes_requested")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-medium transition-colors disabled:opacity-50"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Request Changes</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void submitDecision("approved")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>Approve</span>
          </button>
        </div>
      </div>
    </div>
  );
}
