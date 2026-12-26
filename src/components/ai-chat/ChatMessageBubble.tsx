"use client";

import { useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  GitBranch,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import type { ChatMessageItem } from "./types";
import { formatShortTime } from "./types";

interface ChatMessageBubbleProps {
  message: ChatMessageItem;
  onFeedback?: (messageId: string, feedback: "liked" | "disliked" | null) => void;
  compact?: boolean;
}

export function ChatMessageBubble({
  message,
  onFeedback,
  compact = false,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [showSources, setShowSources] = useState(false);

  const isUser = message.role === "user";
  const citations = message.metadata?.citations || [];
  const traceEvents = message.metadata?.traceEvents || [];
  const feedback = message.metadata?.feedback ?? null;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div
          className={`${
            compact ? "max-w-[88%] px-3.5 py-2.5 text-[13px]" : "max-w-[82%] px-4 py-3 text-sm"
          } rounded-2xl rounded-br-sm bg-sky-600 text-white leading-relaxed shadow-xs`}
        >
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
          <div className="mt-1.5 text-[10px] text-sky-100/80 text-right tabular-nums">
            {formatShortTime(message.createdAt)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5">
      <div className="h-7 w-7 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-slate-700 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
        <Bot className="h-3.5 w-3.5" />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {/* LangGraph Multi-Agent Trace Pills */}
        {traceEvents.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30">
              <GitBranch className="h-2.5 w-2.5" />
              <span>{traceEvents.map((e) => e.node).join(" → ")}</span>
            </span>
            {message.metadata?.selectedAgent && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 capitalize">
                {message.metadata.selectedAgent.replace("_", " ")}
              </span>
            )}
          </div>
        )}

        <div
          className={`${
            compact ? "px-3.5 py-2.5" : "px-4 py-3.5"
          } rounded-2xl rounded-bl-sm bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-800 dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.03)]`}
        >
          <MarkdownRenderer
            content={message.content}
            className={compact ? "text-[13px] leading-relaxed" : "text-sm leading-relaxed"}
          />

          {/* Collapsible RAG Citations */}
          {citations.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowSources((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 transition-colors"
              >
                <FileText className="h-3 w-3" />
                <span>Sources ({citations.length})</span>
                {showSources ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>

              {showSources && (
                <div className="mt-2 grid grid-cols-1 gap-1.5">
                  {citations.map((c, idx) => (
                    <div
                      key={`${c.documentId || c.title || idx}-${idx}`}
                      className="rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          [{idx + 1}] {c.title || c.slug || "Curriculum Source"}
                        </span>
                        {typeof c.score === "number" && (
                          <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                            {(c.score * 100).toFixed(0)}% match
                          </span>
                        )}
                      </div>
                      {c.excerpt && (
                        <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono text-[10px]">
                          {c.excerpt}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer: Timestamp + Model Tag + Copy + Feedback */}
          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2 min-w-0">
              <span className="tabular-nums">{formatShortTime(message.createdAt)}</span>
              {message.metadata?.provider && message.metadata.provider !== "demo" && (
                <span className="truncate px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                  {message.metadata.provider}
                </span>
              )}
              {message.metadata?.keySource === "byok" && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/30 font-medium">
                  BYOK
                </span>
              )}
              {message.metadata?.isDemo && (
                <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30 font-medium">
                  Fallback
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy response"
                title="Copy response"
                className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>

              {onFeedback && !message.isLocalOnly && !message.id.startsWith("local-") && (
                <>
                  <button
                    type="button"
                    aria-label="Helpful response"
                    aria-pressed={feedback === "liked"}
                    onClick={() => onFeedback(message.id, feedback === "liked" ? null : "liked")}
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors ${
                      feedback === "liked"
                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <ThumbsUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Unhelpful response"
                    aria-pressed={feedback === "disliked"}
                    onClick={() =>
                      onFeedback(message.id, feedback === "disliked" ? null : "disliked")
                    }
                    className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors ${
                      feedback === "disliked"
                        ? "bg-red-50 dark:bg-red-500/15 text-red-600"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <ThumbsDown className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
