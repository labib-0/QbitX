"use client";

import { useRef, useState } from "react";
import { ArrowUp, Code2, Loader2, X } from "lucide-react";

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (codeSnippet?: string) => void;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  allowCodeSnippet?: boolean;
  compact?: boolean;
  disclaimer?: string;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  loading = false,
  disabled = false,
  placeholder = "Ask about code, algorithms, or your next milestone...",
  allowCodeSnippet = false,
  compact = false,
  disclaimer = "Grounded in QbitX Curriculum RAG & your Learner Memory",
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [showCodeBox, setShowCodeBox] = useState(false);
  const [codeSnippet, setCodeSnippet] = useState("");

  const handleResize = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 104 : 160)}px`;
  };

  const triggerSubmit = () => {
    if (!value.trim() || loading || disabled) return;
    const snippetToSend = codeSnippet.trim() || undefined;
    onSubmit(snippetToSend);
    if (snippetToSend) {
      setCodeSnippet("");
      setShowCodeBox(false);
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  return (
    <div
      className={`${
        compact ? "p-3" : "px-4 py-3 sm:px-6 sm:py-4"
      } border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2`}
    >
      {allowCodeSnippet && showCodeBox && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px] text-slate-300 font-medium">
            <span className="flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-sky-400" />
              <span>Attach Code Snippet</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setShowCodeBox(false);
                setCodeSnippet("");
              }}
              aria-label="Remove attached code snippet"
              className="text-slate-400 hover:text-white p-0.5 rounded"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            value={codeSnippet}
            onChange={(e) => setCodeSnippet(e.target.value)}
            rows={4}
            placeholder="Paste code or stack trace for debugging..."
            className="w-full bg-slate-950 text-slate-100 placeholder-slate-500 font-mono text-xs p-3 focus:outline-none resize-none"
          />
        </div>
      )}

      <div className="flex items-end gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-1.5 focus-within:ring-2 focus-within:ring-sky-500/30 focus-within:border-sky-500 transition-all">
        {allowCodeSnippet && (
          <button
            type="button"
            onClick={() => setShowCodeBox((v) => !v)}
            title="Attach code snippet"
            aria-label="Attach code snippet"
            aria-pressed={showCodeBox}
            className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
              showCodeBox
                ? "bg-slate-900 text-sky-400"
                : "text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700"
            }`}
          >
            <Code2 className="h-4 w-4" />
          </button>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={disabled || loading}
          onChange={(e) => {
            onChange(e.target.value);
            handleResize(e.target);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              triggerSubmit();
            }
          }}
          placeholder={placeholder}
          className={`flex-1 bg-transparent resize-none ${
            compact ? "px-2 py-1.5 text-[13px]" : "px-2.5 py-2 text-sm"
          } text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none leading-relaxed`}
        />

        <button
          type="button"
          onClick={triggerSubmit}
          disabled={!value.trim() || loading || disabled}
          aria-label="Send message"
          className="h-8 w-8 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 dark:disabled:bg-slate-700 text-white disabled:text-slate-400 flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUp className="h-4 w-4" />
          )}
        </button>
      </div>

      <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-tight">
        {disclaimer}
      </p>
    </div>
  );
}
