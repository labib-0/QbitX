"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  Brain,
  Check,
  GitBranch,
  History,
  KeyRound,
  Menu,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/authContext";
import { ThemeToggle } from "@/components/theme-toggle";
import { useQuickChat } from "./QuickChatContext";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ChatComposer } from "./ChatComposer";
import {
  clearLearnerMemory,
  createThread,
  deleteThread,
  fetchLearnerMemory,
  fetchThreadDetail,
  fetchThreads,
  isByokKeyError,
  renameThread,
  sendMultiAgentChat,
  sendStandardChat,
  submitMessageFeedback,
} from "./chat-api";
import {
  groupThreadsByDate,
  type ChatMessageItem,
  type ChatMode,
  type ChatThreadSummary,
  type LearnerMemoryData,
} from "./types";

const COLD_START_PROMPTS = [
  {
    title: "Plan my first 30 days",
    prompt: "I am new to QbitX. Give me a concise 30-day roadmap to build full-stack engineering fundamentals.",
  },
  {
    title: "Explain Big-O intuition",
    prompt: "Explain Big-O complexity (O(1), O(log n), O(n), O(n log n)) with crisp practical examples.",
  },
  {
    title: "PostgreSQL schema basics",
    prompt: "Teach me 3rd Normal Form (3NF) and when to add indexes in PostgreSQL.",
  },
];

function getPortalBackHref(role?: string): { href: string; label: string } {
  if (role === "admin" || role === "super_admin") {
    return { href: "/admin/dashboard", label: "Admin Console" };
  }
  if (role === "mentor") {
    return { href: "/mentor/dashboard", label: "Mentor Workspace" };
  }
  return { href: "/student/dashboard", label: "Student Dashboard" };
}

export function AIMentorWorkspace() {
  const { user, isLoading: authLoading } = useAuth();
  const {
    byokSummary,
    ensureByokLoaded,
    openByokModal,
    switchToPlatformDefault,
  } = useQuickChat();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlThreadId = searchParams.get("thread");

  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(urlThreadId || "");
  const [activeTitle, setActiveTitle] = useState("New Conversation");
  const [mode, setMode] = useState<ChatMode>("standard");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [memory, setMemory] = useState<LearnerMemoryData | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [input, setInput] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingMemory, setLoadingMemory] = useState(true);
  const [sending, setSending] = useState(false);
  const [traceStage, setTraceStage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isByokErr, setIsByokErr] = useState(false);
  const [switchingPlatform, setSwitchingPlatform] = useState(false);

  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const [clearingMemory, setClearingMemory] = useState(false);

  const [showMobileThreads, setShowMobileThreads] = useState(false);
  const [showMemoryPane, setShowMemoryPane] = useState(true);
  const [showMobileMemory, setShowMobileMemory] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const localMsgSeqRef = useRef(0);
  const backLink = getPortalBackHref(user?.role);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login?callbackUrl=/ai-mentor");
    }
  }, [authLoading, user, router]);

  const loadMemory = useCallback(async () => {
    setLoadingMemory(true);
    try {
      const data = await fetchLearnerMemory();
      setMemory(data);
    } catch {
      // keep clean empty state
    } finally {
      setLoadingMemory(false);
    }
  }, []);

  const loadThreadMessages = useCallback(async (threadId: string) => {
    setLoadingMessages(true);
    setErrorMsg(null);
    try {
      const detail = await fetchThreadDetail(threadId);
      setActiveThreadId(detail.thread.id);
      setActiveTitle(detail.thread.title);
      setMode(detail.thread.mode);
      setMessages(detail.messages);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load conversation.");
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const loadThreads = useCallback(
    async (selectId?: string | null) => {
      setLoadingThreads(true);
      try {
        const list = await fetchThreads();
        setThreads(list);
        const target =
          selectId && list.some((t) => t.id === selectId)
            ? selectId
            : selectId
            ? selectId
            : "";
        if (target) {
          await loadThreadMessages(target);
        }
      } catch {
        setThreads([]);
      } finally {
        setLoadingThreads(false);
      }
    },
    [loadThreadMessages]
  );

  useEffect(() => {
    if (authLoading || !user?.id) return;
    ensureByokLoaded();
    void Promise.resolve().then(() => {
      void loadThreads(urlThreadId);
      void loadMemory();
    });
    // Only run on initial user hydration / URL deep link changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, urlThreadId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, traceStage, sending]);

  const handleNewChat = async () => {
    setErrorMsg(null);
    setShowMobileThreads(false);
    try {
      const created = await createThread({
        title: "New Conversation",
        mode,
        contextTitle: "AI Mentor Workspace",
      });
      setThreads((prev) => [created, ...prev]);
      setActiveThreadId(created.id);
      setActiveTitle(created.title);
      setMessages([]);
      router.replace(`/ai-mentor?thread=${encodeURIComponent(created.id)}`);
    } catch {
      setActiveThreadId("");
      setActiveTitle("New Conversation");
      setMessages([]);
      router.replace("/ai-mentor");
    }
  };

  const handleSelectThread = (id: string) => {
    setShowMobileThreads(false);
    if (id === activeThreadId) return;
    void loadThreadMessages(id);
    router.replace(`/ai-mentor?thread=${encodeURIComponent(id)}`);
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = editingTitle.trim();
    setEditingThreadId(null);
    if (!trimmed) return;
    try {
      const updated = await renameThread(id, trimmed);
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title: updated.title } : t)));
      if (id === activeThreadId) setActiveTitle(updated.title);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to rename conversation.");
    }
  };

  const handleDeleteThread = async (id: string) => {
    try {
      await deleteThread(id);
      setThreads((prev) => {
        const remaining = prev.filter((t) => t.id !== id);
        if (activeThreadId === id) {
          if (remaining.length > 0) {
            void loadThreadMessages(remaining[0].id);
            router.replace(`/ai-mentor?thread=${encodeURIComponent(remaining[0].id)}`);
          } else {
            setActiveThreadId("");
            setActiveTitle("New Conversation");
            setMessages([]);
            router.replace("/ai-mentor");
          }
        }
        return remaining;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete conversation.");
    }
  };

  const handleClearMemory = async () => {
    setClearingMemory(true);
    try {
      await clearLearnerMemory();
      setConfirmClearMemory(false);
      await loadMemory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to clear memory.");
    } finally {
      setClearingMemory(false);
    }
  };

  const handleSend = async (promptOverride?: string, codeSnippet?: string) => {
    const query = (promptOverride ?? input).trim();
    if (!query || sending) return;

    localMsgSeqRef.current += 1;
    const optimisticUser: ChatMessageItem = {
      id: `local-u-${localMsgSeqRef.current}`,
      conversationId: activeThreadId || undefined,
      role: "user",
      content: codeSnippet ? `${query}\n\n\`\`\`\n${codeSnippet}\n\`\`\`` : query,
      createdAt: new Date().toISOString(),
      isLocalOnly: true,
    };

    setMessages((prev) => [...prev, optimisticUser]);
    if (promptOverride === undefined) setInput("");
    setSending(true);
    setErrorMsg(null);
    setIsByokErr(false);
    setTraceStage(
      mode === "agent"
        ? "Supervisor routing request..."
        : "Generating response with Learner Memory..."
    );

    try {
      const pageContext = {
        route: "/ai-mentor",
        label: "AI Mentor Workspace",
        courseTitle: memory?.learnerContext.activeCourses[0]?.title,
      };

      const result =
        mode === "agent"
          ? await sendMultiAgentChat({
              prompt: query,
              threadId: activeThreadId || undefined,
              codeSnippet,
              pageContext,
              onTrace: (nodes) => setTraceStage(`Agent pipeline: ${nodes.join(" → ")}`),
            })
          : await sendStandardChat({
              prompt: codeSnippet ? `${query}\n\n\`\`\`\n${codeSnippet}\n\`\`\`` : query,
              threadId: activeThreadId || undefined,
              pageContext,
            });

      setMessages((prev) => [...prev, result.message]);

      if (result.threadId) {
        setActiveThreadId(result.threadId);
        router.replace(`/ai-mentor?thread=${encodeURIComponent(result.threadId)}`);
      }

      // Refresh real threads list & live Learner Memory inspector
      const [freshThreads, freshMemory] = await Promise.all([
        fetchThreads().catch(() => null),
        fetchLearnerMemory().catch(() => null),
      ]);
      if (freshThreads) {
        setThreads(freshThreads);
        const current = freshThreads.find((t) => t.id === result.threadId);
        if (current) setActiveTitle(current.title);
      }
      if (freshMemory) setMemory(freshMemory);
    } catch (err) {
      setIsByokErr(isByokKeyError(err));
      setErrorMsg(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
      setTraceStage(null);
    }
  };

  const handleQuickSwitchToPlatform = async () => {
    setSwitchingPlatform(true);
    try {
      await switchToPlatformDefault();
      setErrorMsg(null);
      setIsByokErr(false);
    } catch {
      setErrorMsg("Could not switch back to Platform Gemini.");
    } finally {
      setSwitchingPlatform(false);
    }
  };

  const handleFeedback = async (
    messageId: string,
    feedback: "liked" | "disliked" | null
  ) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, metadata: { ...(m.metadata || {}), feedback } }
          : m
      )
    );
    try {
      await submitMessageFeedback(messageId, feedback);
    } catch {
      // keep optimistic UI cleanly
    }
  };

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const grouped = useMemo(() => groupThreadsByDate(filteredThreads), [filteredThreads]);

  const personalizedPrompts = useMemo(() => {
    const items: Array<{ title: string; prompt: string }> = [];
    const topGap = memory?.learnerContext.topSkillGaps?.find((g) => g.gap > 0);
    const topCourse = memory?.learnerContext.activeCourses?.find((c) => c.progressPercent < 100) ||
      memory?.learnerContext.activeCourses?.[0];

    if (topGap) {
      items.push({
        title: `Close gap: ${topGap.skillName}`,
        prompt: `Help me close my skill gap in ${topGap.skillName} (currently ${topGap.currentScore}/${topGap.targetScore}) with one practical mini-exercise.`,
      });
    }
    if (topCourse) {
      const shortCourse = topCourse.title.length > 34 ? `${topCourse.title.slice(0, 34).trim()}…` : topCourse.title;
      items.push({
        title: `Review ${shortCourse}`,
        prompt: `Quiz me on the key engineering concepts from "${topCourse.title}" (${topCourse.progressPercent}% complete).`,
      });
    }
    if (items.length < 3) {
      for (const fallback of COLD_START_PROMPTS) {
        if (items.length >= 3) break;
        items.push(fallback);
      }
    }
    return items;
  }, [memory]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen student-canvas flex flex-col items-center justify-center gap-3">
        <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
        <p className="text-xs font-medium text-slate-500">Loading QbitX AI Mentor Workspace...</p>
      </div>
    );
  }

  const renderThreadGroup = (label: string, items: ChatThreadSummary[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
          {label}
        </p>
        <div className="space-y-0.5">
          {items.map((thread) => {
            const isActive = thread.id === activeThreadId;
            const isEditing = editingThreadId === thread.id;
            return (
              <div
                key={thread.id}
                className={`group rounded-lg px-2 py-2 flex items-center gap-1.5 transition-colors border ${
                  isActive
                    ? "bg-white dark:bg-slate-800 border-sky-200 dark:border-sky-500/40 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60"
                }`}
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1 min-w-0">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleRenameSubmit(thread.id);
                        if (e.key === "Escape") setEditingThreadId(null);
                      }}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-sky-400 bg-white dark:bg-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRenameSubmit(thread.id)}
                      aria-label="Save thread title"
                      className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectThread(thread.id)}
                      className="flex-1 min-w-0 text-left space-y-0.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-medium truncate flex-1">
                          {thread.title}
                        </span>
                        {thread.mode === "agent" && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30 shrink-0">
                            Agent
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {thread.messageCount} msg{thread.messageCount === 1 ? "" : "s"}
                        {thread.lastMessagePreview ? ` · ${thread.lastMessagePreview}` : ""}
                      </p>
                    </button>
                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingThreadId(thread.id);
                          setEditingTitle(thread.title);
                        }}
                        aria-label={`Rename ${thread.title}`}
                        className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteThread(thread.id)}
                        aria-label={`Delete ${thread.title}`}
                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderThreadsSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      <div className="p-3 space-y-2.5 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <History className="h-3.5 w-3.5 text-slate-500" />
            <span>Conversations</span>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setShowMobileThreads(false)}
              aria-label="Close conversation history"
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleNewChat()}
          className="w-full h-9 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-4 custom-scrollbar">
        {loadingThreads ? (
          <div className="space-y-2 p-2">
            <div className="h-10 rounded-lg bg-slate-200/60 dark:bg-slate-800 animate-pulse" />
            <div className="h-10 rounded-lg bg-slate-200/60 dark:bg-slate-800 animate-pulse" />
            <div className="h-10 rounded-lg bg-slate-200/60 dark:bg-slate-800 animate-pulse" />
          </div>
        ) : filteredThreads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center space-y-1">
            <MessageSquare className="h-4 w-4 text-slate-400 mx-auto" />
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {searchQuery ? "No matching threads" : "No chats yet"}
            </p>
            <p className="text-[11px] text-slate-500">
              {searchQuery
                ? "Try another keyword."
                : "Start your first thread to build persistent memory."}
            </p>
          </div>
        ) : (
          <>
            {renderThreadGroup("Today", grouped.today)}
            {renderThreadGroup("Previous 7 Days", grouped.lastSevenDays)}
            {renderThreadGroup("Earlier", grouped.earlier)}
          </>
        )}
      </div>
    </div>
  );

  const renderMemoryInspectorContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Brain className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            Learner Memory
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowMemoryPane(false);
            setShowMobileMemory(false);
          }}
          aria-label="Hide memory inspector"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 custom-scrollbar">
        {/* Status Indicator */}
        {loadingMemory ? (
          <div className="h-16 rounded-xl bg-slate-200/60 dark:bg-slate-800 animate-pulse" />
        ) : (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  memory?.memoryActive
                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    memory?.memoryActive ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                />
                {memory?.memoryActive ? "Learner Memory Active" : "Memory Ready"}
              </span>
              {memory && memory.totalRememberedTurns > 0 && (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {memory.totalRememberedTurns} {memory.totalRememberedTurns === 1 ? "turn" : "turns"}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {memory?.isColdStart
                ? "New Learner — start chatting to build your memory."
                : "Rolling session summaries and live course progress automatically inform every reply."}
            </p>
          </div>
        )}

        {/* Live Learner Context */}
        {memory && !memory.isColdStart && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5 text-sky-600" />
                <span>Profile Context</span>
              </span>
              {memory.learnerContext.readinessScore !== null && (
                <span className="text-xs font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                  {memory.learnerContext.readinessScore}% Ready
                </span>
              )}
            </div>

            {memory.learnerContext.targetRoleTitle && (
              <div>
                <p className="text-[10px] font-medium text-slate-500 uppercase">Target Role</p>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {memory.learnerContext.targetRoleTitle}
                </p>
              </div>
            )}

            {memory.learnerContext.activeCourses.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-medium text-slate-500 uppercase">Active Courses</p>
                {memory.learnerContext.activeCourses.slice(0, 4).map((c) => (
                  <div key={c.courseId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {c.title}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                        {c.progressPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-600"
                        style={{ width: `${Math.min(100, Math.max(0, c.progressPercent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {memory.learnerContext.topSkillGaps.length > 0 && (() => {
              const openGaps = memory.learnerContext.topSkillGaps.filter((g) => g.gap > 0);
              return (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-medium text-slate-500 uppercase">
                    {openGaps.length > 0 ? "Top Open Skill Gaps" : "Core Target Skills"}
                  </p>
                  <div className="flex flex-col gap-1">
                    {(openGaps.length > 0 ? openGaps : memory.learnerContext.topSkillGaps)
                      .slice(0, 3)
                      .map((g) => (
                        <div
                          key={g.skillName}
                          className="flex items-center justify-between gap-2 text-[11px] px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700"
                        >
                          <span className="text-slate-700 dark:text-slate-300 truncate">
                            {g.skillName}
                          </span>
                          <span
                            className={`font-semibold tabular-nums shrink-0 ${
                              g.gap > 0
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {g.currentScore}/{g.targetScore}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Persisted Rolling Session Summaries */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Session Memories
            </span>
            {memory && memory.sessionMemories.length > 0 && !confirmClearMemory && (
              <button
                type="button"
                onClick={() => setConfirmClearMemory(true)}
                className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline"
              >
                Clear Memory
              </button>
            )}
          </div>

          {confirmClearMemory && (
            <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-2.5 space-y-2">
              <p className="text-[11px] text-red-800 dark:text-red-200 font-medium">
                Reset all stored rolling session summaries? Your threads stay intact.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={clearingMemory}
                  onClick={() => void handleClearMemory()}
                  className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold disabled:opacity-50"
                >
                  {clearingMemory ? "Clearing..." : "Confirm Clear"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearMemory(false)}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {memory && memory.sessionMemories.length > 0 ? (
            <div className="space-y-2">
              {memory.sessionMemories.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectThread(item.conversationId)}
                      className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:text-sky-600 truncate text-left"
                    >
                      {item.conversationTitle}
                    </button>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {item.condensedTurnsCount}t
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-pre-line line-clamp-4 leading-relaxed">
                    {item.summaryText}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3.5 text-center space-y-1">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                No session memory yet
              </p>
              <p className="text-[11px] text-slate-500">
                Send a message to automatically persist concise topic summaries in PostgreSQL.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-dvh flex flex-col bg-white dark:bg-slate-950 text-foreground overflow-hidden">
      {/* Dedicated Top Bar */}
      <header className="h-16 shrink-0 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowMobileThreads(true)}
            aria-label="Open conversation history"
            className="lg:hidden h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href={backLink.href}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{backLink.label}</span>
          </Link>

          <Link href="/" className="hidden md:flex items-center shrink-0">
            <Image
              src="/logo_transparent_low_res.png"
              alt="QbitX Logo"
              width={108}
              height={32}
              className="object-contain h-7 w-auto"
              priority
            />
          </Link>

          <div className="flex items-center gap-2 min-w-0">
            <h1 className="hidden sm:block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeTitle}
            </h1>
            <span className="sm:hidden text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              AI Mentor
            </span>
            <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30 shrink-0">
              <Sparkles className="h-2.5 w-2.5" />
              <span>{byokSummary?.activeModel || "gemini-3.5-flash-lite"}</span>
            </span>
            <button
              type="button"
              onClick={openByokModal}
              aria-label="Configure AI API Key"
              title="Switch between Platform Default Gemini and your own API key (BYOK)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border shrink-0 transition-colors ${
                byokSummary?.mode === "byok"
                  ? "bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                  : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700"
              }`}
            >
              <KeyRound className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">
                {byokSummary?.mode === "byok"
                  ? `BYOK · ${byokSummary.activeLabel}`
                  : "Platform · Gemini"}
              </span>
              <span className="sm:hidden whitespace-nowrap">
                {byokSummary?.mode === "byok" ? "BYOK" : "Key"}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="AI execution mode"
            className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-slate-700"
          >
            <button
              type="button"
              aria-pressed={mode === "standard"}
              onClick={() => setMode("standard")}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                mode === "standard"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              aria-pressed={mode === "agent"}
              onClick={() => setMode("agent")}
              title="LangGraph Multi-Agent Supervisor (Tutor, Code Debugger, Career Coach)"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                mode === "agent"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span className="hidden sm:inline">Multi-Agent</span>
            </button>
          </div>

          <ThemeToggle />

          <button
            type="button"
            onClick={() => setShowMemoryPane((v) => !v)}
            aria-label={showMemoryPane ? "Hide learner memory" : "Show learner memory"}
            title="Toggle Learner Memory Inspector"
            className="hidden xl:inline-flex h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 items-center gap-1.5 transition-colors"
          >
            {showMemoryPane ? (
              <PanelRightClose className="h-4 w-4 text-sky-600" />
            ) : (
              <PanelRightOpen className="h-4 w-4 text-slate-500" />
            )}
            <span>Memory</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMobileMemory(true)}
            aria-label="Open learner memory"
            title="Open Learner Memory Inspector"
            className="xl:hidden inline-flex h-9 w-9 sm:w-auto sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 items-center justify-center gap-1.5 transition-colors"
          >
            <Brain className="h-4 w-4 text-sky-600" />
            <span className="hidden sm:inline">Memory</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Workspace */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Desktop Left Pane: Conversation History */}
        <aside className="hidden lg:flex lg:flex-col w-[260px] shrink-0 border-r border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50">
          {renderThreadsSidebarContent(false)}
        </aside>

        {/* Mobile Left Threads Drawer */}
        {showMobileThreads && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setShowMobileThreads(false)}
            />
            <aside className="relative z-10 w-[280px] max-w-[85vw] h-full bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl">
              {renderThreadsSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Center Pane: Spacious Chat Canvas */}
        <main className="flex-1 min-w-0 flex flex-col bg-white dark:bg-slate-950">
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6 custom-scrollbar">
            <div className="max-w-3xl mx-auto w-full space-y-5">
              {loadingMessages && (
                <div className="flex items-center justify-center gap-2 py-16 text-xs text-slate-500">
                  <RefreshCw className="h-4 w-4 animate-spin text-sky-600" />
                  <span>Loading conversation...</span>
                </div>
              )}

              {!loadingMessages && messages.length === 0 && (
                <div className="py-10 sm:py-16 space-y-8">
                  <div className="text-center space-y-3 max-w-xl mx-auto">
                    <div className="h-12 w-12 rounded-2xl bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-slate-700 text-sky-400 flex items-center justify-center mx-auto shadow-sm">
                      <Bot className="h-6 w-6" />
                    </div>
                    <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                      QbitX AI Mentor &amp; Learner Memory
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Switch between fast <strong className="font-medium text-slate-800 dark:text-slate-200">Standard</strong> tutoring and <strong className="font-medium text-slate-800 dark:text-slate-200">LangGraph Multi-Agent</strong> routing (Tutor, Code Debugger, Career Coach)—grounded in QbitX Curriculum RAG and your persistent memory.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {personalizedPrompts.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => void handleSend(item.prompt)}
                        className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 hover:bg-sky-50/50 dark:hover:bg-sky-500/10 hover:border-sky-300 dark:hover:border-sky-600 p-4 text-left space-y-1.5 transition-colors"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                          {item.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!loadingMessages &&
                messages.map((msg) => (
                  <ChatMessageBubble
                    key={msg.id}
                    message={msg}
                    onFeedback={(id, fb) => void handleFeedback(id, fb)}
                  />
                ))}

              {traceStage && (
                <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-600 shrink-0" />
                  <span>{traceStage}</span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 space-y-2.5">
                  <p>{errorMsg}</p>
                  {isByokErr && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={switchingPlatform}
                        onClick={() => void handleQuickSwitchToPlatform()}
                        className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors"
                      >
                        {switchingPlatform ? "Switching..." : "Switch to Platform Gemini"}
                      </button>
                      <button
                        type="button"
                        onClick={openByokModal}
                        className="h-8 px-3 rounded-lg border border-red-200 dark:border-red-500/40 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition-colors"
                      >
                        Manage Key
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          <div className="max-w-3xl mx-auto w-full">
            <ChatComposer
              value={input}
              onChange={setInput}
              onSubmit={(snippet) => void handleSend(undefined, snippet)}
              loading={sending}
              allowCodeSnippet
              placeholder="Ask your AI Mentor or paste a bug..."
            />
          </div>
        </main>

        {/* Desktop Right Pane: Live Learner Memory Inspector */}
        {showMemoryPane && (
          <aside className="hidden xl:flex xl:flex-col w-[300px] shrink-0 border-l border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
            {renderMemoryInspectorContent()}
          </aside>
        )}

        {/* Tablet/Mobile Slide-Over Memory Drawer */}
        {showMobileMemory && (
          <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setShowMobileMemory(false)}
            />
            <aside className="relative z-10 w-[300px] max-w-[88vw] h-full bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl">
              {renderMemoryInspectorContent()}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
