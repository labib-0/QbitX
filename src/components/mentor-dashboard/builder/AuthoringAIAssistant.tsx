"use client";

import { useState } from "react";
import { Sparkles, RefreshCw, AlertCircle } from "lucide-react";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";

interface AuthoringAIAssistantProps {
  courseTitle?: string;
  onApplyOutline?: (outlineText: string) => void;
}

export function AuthoringAIAssistant({ courseTitle, onApplyOutline }: AuthoringAIAssistantProps) {
  const [topic, setTopic] = useState("");
  const [output, setOutput] = useState<string | null>(null);
  const [providerLabel, setProviderLabel] = useState<string>("Multi-Provider AI");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleTrigger = async (action: "outline" | "bloom" | "quiz") => {
    setLoading(true);
    setError(null);
    const subject = topic.trim() || courseTitle || "Full-Stack Software Engineering & AI Systems";

    const promptMap = {
      outline: `Design a crisp 4-part university-grade lesson outline for "${subject}" with practical coding milestones and key takeaways.`,
      bloom: `Generate measurable Bloom's Taxonomy learning objectives (Remember, Apply, Analyze, Create) for "${subject}".`,
      quiz: `Create 2 challenging multiple-choice verification questions with short explanations for "${subject}".`,
    };

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptMap[action],
          context: { courseTitle: subject, mode: "curriculum_authoring" },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to generate curriculum draft");
      }
      setOutput(json.data?.content || "");
      setProviderLabel(json.data?.model || "QbitX AI Engine");
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Unable to reach AI authoring endpoint");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-purple-500/30 bg-card p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-purple-600 dark:text-purple-300 font-extrabold text-xs">
          <Sparkles className="h-4 w-4 text-purple-500" />
          <span>AI Authoring Co-pilot</span>
        </div>
        <span className="text-[10px] font-extrabold bg-purple-500/15 text-purple-600 dark:text-purple-300 px-2.5 py-0.5 rounded-full truncate max-w-[180px]">
          {providerLabel}
        </span>
      </div>

      <input
        type="text"
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        placeholder={courseTitle ? `Topic focus (default: ${courseTitle})` : "Enter module topic (e.g. Distributed Locks)..."}
        className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-medium outline-none focus:ring-2 focus:ring-purple-500/30"
      />

      <div className="flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          disabled={loading}
          onClick={() => handleTrigger("outline")}
          className="px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 disabled:opacity-50 text-purple-600 dark:text-purple-300 font-bold border border-purple-500/20 transition-all"
        >
          Generate Lesson Outline
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => handleTrigger("bloom")}
          className="px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 disabled:opacity-50 text-purple-600 dark:text-purple-300 font-bold border border-purple-500/20 transition-all"
        >
          Suggest Bloom&apos;s Objectives
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => handleTrigger("quiz")}
          className="px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 disabled:opacity-50 text-purple-600 dark:text-purple-300 font-bold border border-purple-500/20 transition-all"
        >
          Draft Quiz Questions
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-purple-500 font-bold p-2">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Synthesizing curriculum draft...</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 text-xs text-rose-500 font-semibold p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {output && !loading && (
        <div className="p-4 rounded-2xl bg-background border border-border text-xs leading-relaxed space-y-3">
          <MarkdownRenderer content={output} />
          {onApplyOutline && (
            <button
              type="button"
              onClick={() => onApplyOutline(output)}
              className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-[11px] shadow-sm transition-colors"
            >
              Apply to Lesson Editor
            </button>
          )}
        </div>
      )}
    </div>
  );
}
