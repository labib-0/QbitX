"use client";

import { useEffect, useState } from "react";
import { Bot, Send, Sparkles, X, RefreshCw, Bug, Code2, Briefcase, BookOpen } from "lucide-react";
import type { AITutorMode } from "@/services/ai/IAIProvider";

interface AIWorkspaceAssistantProps {
  lessonTitle: string;
  courseTitle?: string;
  codeSnippet?: string;
  testError?: string;
  initialMode?: AITutorMode;
  onClose: () => void;
}

const TUTOR_MODES: Array<{ id: AITutorMode; label: string; icon: React.ElementType }> = [
  { id: "explain_concept", label: "Explain", icon: BookOpen },
  { id: "socratic_debug", label: "Socratic Debug", icon: Bug },
  { id: "code_review", label: "Code Review", icon: Code2 },
  { id: "career_coach", label: "Career Coach", icon: Briefcase },
];

export function AIWorkspaceAssistant({
  lessonTitle,
  courseTitle,
  codeSnippet,
  testError,
  initialMode = "explain_concept",
  onClose,
}: AIWorkspaceAssistantProps) {
  const [mode, setMode] = useState<AITutorMode>(initialMode);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<Array<{ sender: "ai" | "user"; text: string; mode?: string }>>([
    {
      sender: "ai",
      text: `Hi! I'm your context-aware QbitX AI Tutor for "${lessonTitle}". Choose a tutoring mode above (Explain, Socratic Debug, Code Review, or Career Coach) and ask anything.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const sendPrompt = async (promptText: string, overrideMode?: AITutorMode) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt || loading) return;
    const activeMode = overrideMode || mode;

    setMessages((prev) => [...prev, { sender: "user", text: cleanPrompt, mode: activeMode }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleanPrompt,
          conversationId,
          mode: activeMode,
          context: {
            lessonTitle,
            courseTitle,
            codeContext: codeSnippet ? codeSnippet.slice(0, 2500) : undefined,
            testError: testError ? testError.slice(0, 1000) : undefined,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to reach AI service.");
      }

      if (json.conversationId) {
        setConversationId(json.conversationId);
      }

      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: json.data?.content || "No response received.",
          mode: activeMode,
        },
      ]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: `Unable to reach AI Tutor: ${
            err instanceof Error ? err.message : "Service unavailable"
          }`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPrompt(input);
  };

  return (
    <div className="w-full lg:w-96 shrink-0 border-l border-border/60 bg-card p-4 space-y-3 h-full flex flex-col justify-between shadow-2xl">
      <div className="space-y-3 pb-3 border-b border-border shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-md">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-foreground font-heading">
                Context-Aware AI Tutor
              </h3>
              <span className="text-[10px] font-bold text-sky-500 flex items-center gap-1 line-clamp-1">
                <Sparkles className="h-2.5 w-2.5 shrink-0" />
                <span>{lessonTitle}</span>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Tutor"
            className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pedagogical Mode Selector */}
        <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="AI Tutor Modes">
          {TUTOR_MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  active
                    ? "bg-sky-500 text-white shadow-sm"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {(codeSnippet || testError) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1">
            <span>Workspace Attached:</span>
            {codeSnippet && <span className="underline">Active Code</span>}
            {testError && <span className="underline">Test Failure Output</span>}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-1">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-2xl text-xs leading-relaxed space-y-1 ${
              m.sender === "ai"
                ? "bg-muted/60 text-foreground border border-border"
                : "bg-sky-500 text-white ml-auto max-w-[85%]"
            }`}
          >
            <p className="whitespace-pre-wrap">{m.text}</p>
          </div>
        ))}

        {loading && (
          <div className="p-3 rounded-2xl bg-muted/60 border border-border flex items-center gap-2 text-xs text-muted-foreground">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-500" />
            <span>Thinking in {mode.replace("_", " ")} mode...</span>
          </div>
        )}
      </div>

      {/* Quick Context Chips + Input */}
      <div className="space-y-2 pt-2 border-t border-border shrink-0">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void sendPrompt("Guide me to debug my current code step by step without spoiling the solution.", "socratic_debug")}
            className="text-[10px] font-bold px-2 py-1 rounded-lg bg-muted hover:bg-muted/80 text-muted-foreground"
          >
            Socratic Debug Hint
          </button>
          <button
            type="button"
            onClick={() => void sendPrompt("How does this topic appear in engineering interviews?", "career_coach")}
            className="text-[10px] font-bold px-2 py-1 rounded-lg bg-muted hover:bg-muted/80 text-muted-foreground"
          >
            Interview Angle
          </button>
        </div>

        <form onSubmit={handleSend} className="relative">
          <input
            type="text"
            placeholder="Ask AI Tutor about this lesson or code..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            className="w-full pl-3 pr-10 py-2.5 rounded-xl border border-border bg-background text-xs focus:ring-2 focus:ring-sky-500 outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message to AI Tutor"
            className="absolute right-2 top-1.5 p-1.5 rounded-lg bg-sky-500 text-white disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
