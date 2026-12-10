"use client";

import { useState, useEffect, useCallback } from "react";
import {
  MessageSquare,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Send,
  RefreshCw,
  Award,
  History,
} from "lucide-react";

interface InterviewPrompt {
  id: string;
  category: string;
  prompt: string;
  rubric: string;
}

interface MockInterviewAttempt {
  id: string;
  roleTrack: string;
  promptText: string;
  answerText: string;
  score: number;
  strengths: string[];
  improvements: string[];
  feedback: string;
  modelUsed: string;
  createdAt: string;
}

const ROLE_TRACKS = ["Frontend", "Backend", "Full-Stack", "AI/ML"] as const;

export function InterviewPrepWidget() {
  const [promptsByTrack, setPromptsByTrack] = useState<Record<string, InterviewPrompt[]>>({});
  const [selectedTrack, setSelectedTrack] = useState<(typeof ROLE_TRACKS)[number]>("Full-Stack");
  const [selectedPromptIdx, setSelectedPromptIdx] = useState(0);
  const [answerText, setAnswerText] = useState("");
  const [history, setHistory] = useState<MockInterviewAttempt[]>([]);
  const [latestResult, setLatestResult] = useState<MockInterviewAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadInterviews = useCallback(async () => {
    try {
      const res = await fetch("/api/career/interviews", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setPromptsByTrack(json.data.promptsByTrack || {});
        setHistory(json.data.history || []);
      }
    } catch {
      setError("Failed to load mock interview prompts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initInterviews() {
      try {
        const res = await fetch("/api/career/interviews", { cache: "no-store" });
        const json = await res.json();
        if (active && res.ok && json.success && json.data) {
          setPromptsByTrack(json.data.promptsByTrack || {});
          setHistory(json.data.history || []);
        }
      } catch {
        if (active) setError("Failed to load mock interview prompts.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initInterviews();
    return () => {
      active = false;
    };
  }, []);

  const trackPrompts = promptsByTrack[selectedTrack] || [];
  const activePrompt = trackPrompts[selectedPromptIdx] || trackPrompts[0];

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePrompt) return;
    if (answerText.trim().length < 15) {
      setError("Please write at least a couple of sentences (15+ characters) for evaluation.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/career/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleTrack: selectedTrack,
          promptText: activePrompt.prompt,
          answerText: answerText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to evaluate interview response.");
        return;
      }
      setLatestResult(json.data);
      setAnswerText("");
      await loadInterviews();
    } catch {
      setError("Network error submitting interview response.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-3xl border border-border bg-card animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Main Practice Arena */}
      <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <h3 className="text-lg font-extrabold text-foreground font-heading flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-sky-500" /> AI Technical Mock Interviewer
            </h3>
            <p className="text-xs text-muted-foreground">
              Select a target track, draft your architecture answer, and receive rubric-scored feedback saved to your profile.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ROLE_TRACKS.map((track) => (
              <button
                key={track}
                type="button"
                onClick={() => {
                  setSelectedTrack(track);
                  setSelectedPromptIdx(0);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                  selectedTrack === track
                    ? "bg-sky-600 text-white"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                {track}
              </button>
            ))}
          </div>
        </div>

        {/* Prompt Picker */}
        {trackPrompts.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {trackPrompts.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPromptIdx(idx)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                  selectedPromptIdx === idx
                    ? "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.category}
              </button>
            ))}
          </div>
        )}

        {activePrompt && (
          <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-5 space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              {selectedTrack} • {activePrompt.category}
            </span>
            <p className="text-sm font-bold text-foreground leading-relaxed">{activePrompt.prompt}</p>
            <p className="text-[11px] text-muted-foreground">
              <strong className="text-foreground">Rubric focus:</strong> {activePrompt.rubric}
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-500 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleEvaluate} className="space-y-3">
          <textarea
            rows={5}
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
            placeholder="Write your engineering response covering architecture, tradeoffs, security/concurrency, and edge cases..."
            className="w-full rounded-2xl border border-border bg-background p-4 text-xs sm:text-sm text-foreground focus:border-sky-500 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-muted-foreground">
              {answerText.trim().split(/\s+/).filter(Boolean).length} words
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-sky-500/20 disabled:opacity-50"
            >
              {submitting ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? "Evaluating..." : "Submit for AI Evaluation"}</span>
            </button>
          </div>
        </form>

        {/* Immediate Result Banner */}
        {latestResult && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-emerald-500" />
                <span className="text-sm font-extrabold text-foreground">
                  Interview Evaluation Score: {latestResult.score}/100
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-background border border-border text-[10px] font-bold text-muted-foreground">
                {latestResult.modelUsed}
              </span>
            </div>

            <p className="text-xs text-foreground leading-relaxed">{latestResult.feedback}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Key Strengths
                </span>
                <ul className="space-y-1 text-muted-foreground list-disc list-inside">
                  {latestResult.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <span className="font-extrabold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" /> Next Improvements
                </span>
                <ul className="space-y-1 text-muted-foreground list-disc list-inside">
                  {latestResult.improvements.map((imp, idx) => (
                    <li key={idx}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Persisted Mock Interview History */}
      <div className="rounded-3xl border border-border bg-card p-6 space-y-4">
        <h4 className="text-sm font-extrabold text-foreground font-heading flex items-center gap-2">
          <History className="h-4 w-4 text-indigo-500" /> Saved Interview Sessions ({history.length})
        </h4>
        {history.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No completed mock interviews yet. Answer your first prompt above!
          </p>
        ) : (
          <div className="space-y-3">
            {history.map((item) => (
              <div key={item.id} className="rounded-2xl border border-border bg-background p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold text-[10px]">
                    {item.roleTrack}
                  </span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    Score: {item.score}/100
                  </span>
                </div>
                <p className="font-bold text-foreground">{item.promptText}</p>
                <p className="text-muted-foreground line-clamp-2">{item.feedback}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
