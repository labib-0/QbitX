"use client";

import { useState } from "react";
import { Check, ChevronDown, Copy, GitPullRequest, Printer, ShieldCheck } from "lucide-react";

export function CopyPortfolioLinkButton() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (typeof window !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  return (
    <div className="print:hidden flex items-center gap-2">
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted hover:bg-sky-500 hover:text-white text-foreground text-xs font-bold border border-border transition-all shadow-sm"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? "Copied Link" : "Copy Portfolio Link"}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          if (typeof window !== "undefined") window.print();
        }}
        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground text-xs font-bold border border-border transition-all"
      >
        <Printer className="h-3.5 w-3.5" />
        <span>Print / PDF</span>
      </button>
    </div>
  );
}

export interface VerifiedMilestoneProofItem {
  id: string;
  title: string;
  orderIndex: number;
  prUrl?: string | null;
  reviewedBy?: string | null;
}

export function ProjectMilestonesDrawer({
  milestones,
}: {
  milestones: VerifiedMilestoneProofItem[];
}) {
  const [open, setOpen] = useState(false);

  if (milestones.length === 0) return null;

  return (
    <div className="pt-2 space-y-2 print:block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="print:hidden inline-flex items-center gap-1.5 text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline"
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        <span>View Milestone Proof ({milestones.length})</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <ul
        className={`${
          open ? "block" : "hidden print:block"
        } space-y-1.5 rounded-xl border border-purple-500/20 bg-purple-500/[0.04] p-3 text-[11px]`}
      >
        {milestones.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="font-bold text-foreground">
                Phase {m.orderIndex}: {m.title}
              </span>
              {m.reviewedBy && (
                <span className="text-muted-foreground block text-[10px]">
                  Verified by {m.reviewedBy}
                </span>
              )}
            </div>
            {m.prUrl && (
              <a
                href={m.prUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sky-500 hover:underline font-semibold shrink-0"
              >
                <GitPullRequest className="h-3 w-3" />
                <span>PR</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
