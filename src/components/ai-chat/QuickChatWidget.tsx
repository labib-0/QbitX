"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Bot,
  GitBranch,
  KeyRound,
  Maximize2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  SquarePen,
  X,
} from "lucide-react";
import { useAuth } from "@/context/authContext";
import { useQuickChat } from "./QuickChatContext";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ChatComposer } from "./ChatComposer";
import {
  fetchThreadDetail,
  fetchThreads,
  isByokKeyError,
  sendMultiAgentChat,
  sendStandardChat,
  submitMessageFeedback,
} from "./chat-api";
import {
  derivePageContext,
  PUBLIC_QUICK_FAQS,
  type ChatMessageItem,
  type ChatMode,
} from "./types";

const AUTH_STARTER_PROMPTS = [
  "Explain Binary Search and its Big-O complexity",
  "Help me debug a TypeScript or PostgreSQL error",
  "Summarize my top open skill gap & next step",
];

export function QuickChatWidget() {
  const pathname = usePathname();
  const { user, isLoading: authLoading } = useAuth();
  const {
    isOpen,
    initialPrompt,
    requestedThreadId,
    openQuickChat,
    closeQuickChat,
    clearInitialPrompt,
    byokSummary,
    isByokModalOpen,
    ensureByokLoaded,
    openByokModal,
    switchToPlatformDefault,
  } = useQuickChat();

  const [mode, setMode] = useState<ChatMode>("standard");
  const [activeThreadId, setActiveThreadId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [hydrating, setHydrating] = useState(false);
  const [traceStage, setTraceStage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isByokErr, setIsByokErr] = useState(false);
  const [switchingPlatform, setSwitchingPlatform] = useState(false);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [publicMessages, setPublicMessages] = useState<ChatMessageItem[]>([]);

  const endRef = useRef<HTMLDivElement>(null);
  const localMsgSeqRef = useRef(0);
  const pageContext = useMemo(() => derivePageContext(pathname), [pathname]);

  const isSuppressedRoute =
    pathname === "/ai-mentor" ||
    Boolean(pathname?.startsWith("/ai-mentor/")) ||
    pathname === "/student/ai-mentor" ||
    Boolean(pathname?.startsWith("/student/ai-mentor/"));

  // Apply starter prompt passed from right-rail / other triggers
  useEffect(() => {
    if (!isOpen || !initialPrompt) return;
    const t = setTimeout(() => {
      setInput(initialPrompt);
      clearInitialPrompt();
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen, initialPrompt, clearInitialPrompt]);

  // Close on Escape key (only when BYOK modal is not stacked on top)
  useEffect(() => {
    if (!isOpen || isByokModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeQuickChat();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isByokModalOpen, closeQuickChat]);

  const hydrateLatestOrRequestedThread = useCallback(
    async (userId: string, threadIdOverride?: string) => {
      setHydrating(true);
      setErrorMsg(null);
      try {
        if (threadIdOverride) {
          const detail = await fetchThreadDetail(threadIdOverride);
          setActiveThreadId(detail.thread.id);
          setMode(detail.thread.mode);
          setMessages(detail.messages);
          setLoadedForUserId(userId);
          return;
        }
        const list = await fetchThreads();
        if (list.length > 0) {
          const detail = await fetchThreadDetail(list[0].id);
          setActiveThreadId(detail.thread.id);
          setMode(detail.thread.mode);
          setMessages(detail.messages);
        } else {
          setActiveThreadId("");
          setMessages([]);
        }
        setLoadedForUserId(userId);
      } catch {
        setErrorMsg(null);
      } finally {
        setHydrating(false);
      }
    },
    []
  );

  // Lazy fetch strictly when popup opens AND user is authenticated (ZERO 401 calls on public pages!)
  useEffect(() => {
    if (!isOpen || authLoading || !user?.id || isSuppressedRoute) return;
    ensureByokLoaded();
    if (requestedThreadId && requestedThreadId !== activeThreadId) {
      void Promise.resolve().then(() => {
        void hydrateLatestOrRequestedThread(user.id, requestedThreadId);
      });
      return;
    }
    if (loadedForUserId === user.id) return;
    void Promise.resolve().then(() => {
      void hydrateLatestOrRequestedThread(user.id);
    });
  }, [
    isOpen,
    authLoading,
    user?.id,
    isSuppressedRoute,
    requestedThreadId,
    activeThreadId,
    loadedForUserId,
    ensureByokLoaded,
    hydrateLatestOrRequestedThread,
  ]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, publicMessages, traceStage, loading]);

  if (isSuppressedRoute) return null;

  const handleNewChat = () => {
    setActiveThreadId("");
    setMessages([]);
    setPublicMessages([]);
    setErrorMsg(null);
    setTraceStage(null);
  };

  const handlePublicFaqClick = (faq: { prompt: string; answer: string }) => {
    const now = new Date().toISOString();
    localMsgSeqRef.current += 1;
    const uId = `local-u-${localMsgSeqRef.current}`;
    localMsgSeqRef.current += 1;
    const aId = `local-a-${localMsgSeqRef.current}`;
    setPublicMessages((prev) => [
      ...prev,
      {
        id: uId,
        role: "user",
        content: faq.prompt,
        createdAt: now,
        isLocalOnly: true,
      },
      {
        id: aId,
        role: "assistant",
        content: faq.answer,
        createdAt: now,
        isLocalOnly: true,
      },
    ]);
  };

  const handleSend = async (promptOverride?: string) => {
    const query = (promptOverride ?? input).trim();
    if (!query || loading) return;

    if (!user) {
      const matched = PUBLIC_QUICK_FAQS.find((f) =>
        f.prompt.toLowerCase().includes(query.toLowerCase())
      );
      const now = new Date().toISOString();
      localMsgSeqRef.current += 1;
      const uId = `local-u-${localMsgSeqRef.current}`;
      localMsgSeqRef.current += 1;
      const aId = `local-a-${localMsgSeqRef.current}`;
      setInput("");
      setPublicMessages((prev) => [
        ...prev,
        {
          id: uId,
          role: "user",
          content: query,
          createdAt: now,
          isLocalOnly: true,
        },
        {
          id: aId,
          role: "assistant",
          content:
            matched?.answer ||
            "Sign in to your QbitX account to run live Gemini & LangGraph multi-agent debugging, retrieve Hybrid RAG citations, and persist your Learner Memory across sessions.",
          createdAt: now,
          isLocalOnly: true,
        },
      ]);
      return;
    }

    localMsgSeqRef.current += 1;
    const optimisticUser: ChatMessageItem = {
      id: `local-u-${localMsgSeqRef.current}`,
      conversationId: activeThreadId || undefined,
      role: "user",
      content: query,
      createdAt: new Date().toISOString(),
      isLocalOnly: true,
    };

    setMessages((prev) => [...prev, optimisticUser]);
    if (promptOverride === undefined) setInput("");
    setLoading(true);
    setErrorMsg(null);
    setIsByokErr(false);
    setTraceStage(
      mode === "agent"
        ? "Supervisor classifying intent..."
        : "Thinking with Learner Memory..."
    );

    try {
      const result =
        mode === "agent"
          ? await sendMultiAgentChat({
              prompt: query,
              threadId: activeThreadId || undefined,
              pageContext,
              onTrace: (nodes) => setTraceStage(`Agent pipeline: ${nodes.join(" → ")}`),
            })
          : await sendStandardChat({
              prompt: query,
              threadId: activeThreadId || undefined,
              pageContext,
            });

      if (result.threadId) setActiveThreadId(result.threadId);
      setMessages((prev) => [...prev, result.message]);
    } catch (err) {
      setIsByokErr(isByokKeyError(err));
      setErrorMsg(err instanceof Error ? err.message : "Could not reach QbitX AI.");
    } finally {
      setLoading(false);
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
      setErrorMsg("Failed to switch back to Platform Gemini.");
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

  const expandHref =
    activeThreadId && !activeThreadId.startsWith("local-")
      ? `/ai-mentor?thread=${encodeURIComponent(activeThreadId)}`
      : "/ai-mentor";

  const activeList = user ? messages : publicMessages;

  return (
    <>
      {/* Calm Bottom-Right Launcher Button (no bouncing animation) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => openQuickChat()}
          aria-label="Open Quick AI Chat"
          className="fixed bottom-5 right-5 z-40 h-11 px-4 rounded-full bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white border border-slate-700/80 dark:border-sky-400/40 shadow-lg flex items-center gap-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
        >
          <Sparkles className="h-3.5 w-3.5 text-sky-400 dark:text-white shrink-0" />
          <span>Quick Chat</span>
        </button>
      )}

      {/* Quick Chat Popover / Mobile Bottom Sheet */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="QbitX AI Copilot"
          className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-5 sm:right-5 z-50 w-auto sm:w-[430px] h-[80dvh] sm:h-[580px] sm:max-h-[calc(100vh-110px)] rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl flex flex-col overflow-hidden"
        >
          {/* Clean Two-Row Non-Truncating Header */}
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2.5">
            {/* Row 1: Identity + Primary Controls */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-slate-900 dark:bg-slate-800 text-sky-400 flex items-center justify-center shrink-0">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    QbitX AI Copilot
                  </h2>
                  {user ? (
                    <button
                      type="button"
                      onClick={openByokModal}
                      aria-label="Configure AI API Key"
                      title="Switch between Platform Gemini and your own API key (BYOK)"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 transition-colors ${
                        byokSummary?.mode === "byok"
                          ? "bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100/80 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30"
                          : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700"
                      }`}
                    >
                      <KeyRound className="h-2.5 w-2.5 shrink-0" />
                      <span className="whitespace-nowrap">
                        {byokSummary?.mode === "byok"
                          ? `BYOK · ${byokSummary.activeLabel}`
                          : "Platform"}
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30 shrink-0">
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>Gemini</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {user && (
                  <Link
                    href={expandHref}
                    onClick={closeQuickChat}
                    title="Expand to Full Page"
                    aria-label="Expand to Full Page"
                    className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleNewChat}
                  title="New Chat"
                  aria-label="New Chat"
                  className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                >
                  <SquarePen className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={closeQuickChat}
                  title="Close AI Mentor"
                  aria-label="Close AI Mentor"
                  className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Row 2: Compact Control Strip (Mode Toggle + Page Context Pill) */}
            <div className="flex items-center justify-between gap-2">
              {user ? (
                <div
                  role="group"
                  aria-label="Chat mode"
                  className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-slate-700"
                >
                  <button
                    type="button"
                    aria-pressed={mode === "standard"}
                    onClick={() => setMode("standard")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      mode === "standard"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "agent"}
                    onClick={() => setMode("agent")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      mode === "agent"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <GitBranch className="h-3 w-3 text-violet-600 dark:text-violet-400" />
                    <span>Multi-Agent</span>
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                  <MessageSquare className="h-3 w-3 text-sky-600" />
                  <span>Preview Mode</span>
                </span>
              )}

              <span className="inline-flex items-center px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-[190px]">
                Context: {pageContext.label}
              </span>
            </div>
          </div>

          {/* Scrollable Messages Area (Suggested prompts stay strictly inside empty state) */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-3.5 custom-scrollbar">
            {hydrating && (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-600" />
                <span>Loading your recent conversation...</span>
              </div>
            )}

            {!hydrating && activeList.length === 0 && (
              <div className="space-y-4 py-2">
                <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user
                      ? `Hi ${user.name.split(" ")[0]}, how can I help?`
                      : "Meet your QbitX AI Copilot"}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {user
                      ? "Ask for fast explanations, LangGraph multi-agent debugging, or expand to the full workspace to inspect your Learner Memory."
                      : "Explore instant QbitX answers below, or sign in to persist threads, retrieve RAG citations, and build your personal Learner Memory."}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 px-1">
                    {user ? "Quick prompts" : "Instant answers"}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {user
                      ? AUTH_STARTER_PROMPTS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => void handleSend(p)}
                            className="w-full text-left px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-500/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                          >
                            {p}
                          </button>
                        ))
                      : PUBLIC_QUICK_FAQS.map((faq) => (
                          <button
                            key={faq.prompt}
                            type="button"
                            onClick={() => handlePublicFaqClick(faq)}
                            className="w-full text-left px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-500/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                          >
                            {faq.prompt}
                          </button>
                        ))}
                  </div>
                </div>

                {!user && (
                  <Link
                    href="/login/student"
                    onClick={closeQuickChat}
                    className="w-full h-9 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Sign in to save chat memory &amp; debug code</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            )}

            {!hydrating &&
              activeList.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  compact
                  onFeedback={user ? (id, fb) => void handleFeedback(id, fb) : undefined}
                />
              ))}

            {traceStage && (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 shadow-xs">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-600 shrink-0" />
                <span>{traceStage}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300 space-y-2">
                <p>{errorMsg}</p>
                {isByokErr && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={switchingPlatform}
                      onClick={() => void handleQuickSwitchToPlatform()}
                      className="h-7 px-2.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold transition-colors"
                    >
                      {switchingPlatform ? "Switching..." : "Switch to Platform Gemini"}
                    </button>
                    <button
                      type="button"
                      onClick={openByokModal}
                      className="h-7 px-2.5 rounded-md border border-red-200 dark:border-red-500/40 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition-colors"
                    >
                      Manage Key
                    </button>
                  </div>
                )}
              </div>
            )}

            {!user && activeList.length > 0 && (
              <Link
                href="/login/student"
                onClick={closeQuickChat}
                className="w-full h-9 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Sign in to save chat memory &amp; debug code</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}

            <div ref={endRef} />
          </div>

          <ChatComposer
            value={input}
            onChange={setInput}
            onSubmit={() => void handleSend()}
            loading={loading}
            compact
            placeholder={
              user
                ? "Ask about code or courses..."
                : "Ask about QbitX or sign in..."
            }
            disclaimer={
              user
                ? "Syncs with Full-Page AI Mentor & Learner Memory"
                : "Preview mode · Sign in for live Gemini & RAG memory"
            }
          />
        </section>
      )}
    </>
  );
}
