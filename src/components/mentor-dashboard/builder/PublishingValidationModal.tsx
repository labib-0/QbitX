"use client";

import { CheckCircle2, AlertTriangle, XCircle, Rocket, X, RefreshCw } from "lucide-react";

export interface ValidationIssueItem {
  id: string;
  severity: "error" | "warning" | "info";
  message: string;
  fixActionHint?: string;
}

export interface CourseValidationPayload {
  courseId: string;
  courseTitle: string;
  isPublished: boolean;
  canPublish: boolean;
  errorsCount: number;
  warningsCount?: number;
  readinessScore: number;
  issues: ValidationIssueItem[];
  checks?: Array<{ label: string; passed: boolean }>;
}

interface PublishingValidationModalProps {
  result: CourseValidationPayload;
  publishing?: boolean;
  onTogglePublish: (publish: boolean) => Promise<void>;
  onClose: () => void;
}

export function PublishingValidationModal({
  result,
  publishing = false,
  onTogglePublish,
  onClose,
}: PublishingValidationModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="font-extrabold text-lg text-foreground font-heading">
              Course Publishing Audit
            </h3>
            <p className="text-xs text-muted-foreground">
              {result.courseTitle} • Readiness Score: {result.readinessScore}%
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Publishing Validation"
            className="p-1.5 rounded-xl bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary Card */}
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs ${
            result.canPublish
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              : "bg-red-500/10 border-red-500/30 text-red-500"
          }`}
        >
          {result.canPublish ? (
            <CheckCircle2 className="h-6 w-6 shrink-0" />
          ) : (
            <XCircle className="h-6 w-6 shrink-0" />
          )}
          <div className="space-y-0.5">
            <h4 className="font-extrabold text-sm">
              {result.canPublish
                ? "All required structural checks passed"
                : `${result.errorsCount} blocking issue(s) found`}
            </h4>
            <p className="text-[11px] opacity-90">
              {result.canPublish
                ? result.isPublished
                  ? "This course is currently live in the catalog."
                  : "Ready to publish live to enrolled students."
                : "Resolve every critical error before publishing live."}
            </p>
          </div>
        </div>

        {/* Detailed Issues & Checks */}
        {result.issues.length > 0 && (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
            {result.issues.map((issue) => (
              <div
                key={issue.id}
                className="p-3 rounded-xl border border-border bg-muted/30 flex items-start gap-2.5"
              >
                {issue.severity === "error" ? (
                  <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold text-foreground">{issue.message}</div>
                  {issue.fixActionHint && (
                    <div className="text-[11px] text-sky-500 font-medium">
                      Tip: {issue.fixActionHint}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            Close
          </button>

          {result.isPublished ? (
            <button
              type="button"
              disabled={publishing}
              onClick={() => void onTogglePublish(false)}
              className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
            >
              {publishing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>Unpublish to Draft</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!result.canPublish || publishing}
              onClick={() => void onTogglePublish(true)}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-600 text-white text-xs font-extrabold shadow-lg shadow-emerald-500/20 disabled:opacity-40 flex items-center gap-1.5"
            >
              {publishing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )}
              <span>Publish Live Now</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
