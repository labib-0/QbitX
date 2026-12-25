"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/context/authContext";
import { AIService, AIMessage } from "@/services/AIService";
import { ConversationThread } from "@/services/ai/IAIProvider";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import {
  Bot,
  Send,
  User,
  Plus,
  Trash2,
  Copy,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  X,
  Sparkles,
  Terminal,
  MessageSquare,
  CheckCircle2,
  Loader2,
  Search,
  GitBranch,
} from "lucide-react";
import { invokeMultiAgentEndpoint } from "@/lib/agents/client";

interface AIAssistantWidgetProps {
  isFloating?: boolean;
  initialPrompt?: string;
  onCloseFloating?: () => void;
}

export function AIAssistantWidget({
  isFloating = false,
  initialPrompt,
  onCloseFloating,
}: AIAssistantWidgetProps) {
  const { user } = useAuth();
  const userName = user?.name || "Student";
  const courseTitle = "Introduction to Programming Language";

  // Multi-conversation state
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSidebar, setShowSidebar] = useState(false);
  const [inputPrompt, setInputPrompt] = useState(initialPrompt || "");
  const [thinkingStage, setThinkingStage] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [multiAgentMode, setMultiAgentMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadMessagesForThread = useCallback(async (convId: string) => {
    if (!convId || convId.startsWith("new-")) return;
    try {
      const res = await fetch(`/api/ai/chat?conversationId=${encodeURIComponent(convId)}`);
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const msgs: AIMessage[] = (json.data as Array<{ id: string; role: string; content: string; createdAt: string }>).map((m) => ({
          id: m.id,
          sender: m.role === "user" ? "user" : "ai",
          text: m.content,
          timestamp: new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        }));
        setThreads((prev) =>
          prev.map((t) => (t.id === convId ? { ...t, messages: msgs } : t))
        );
      }
    } catch (err) {
      console.error("Failed to load conversation messages:", err);
    }
  }, []);

  // Fetch all user conversations from server
  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/chat");
      if (!res.ok) throw new Error("Failed to load conversations");
      const json = await res.json();
      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        const serverThreads: ConversationThread[] = (json.data as Array<{ id: string; title?: string; createdAt: string; updatedAt: string }>).map((c) => ({
          id: c.id,
          title: c.title || "AI Mentorship",
          isPinned: false,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          messages: [],
        }));
        setThreads(serverThreads);
        setActiveThreadId(serverThreads[0].id);
        loadMessagesForThread(serverThreads[0].id);
      } else {
        const welcomeThread: ConversationThread = {
          id: `new-${Date.now()}`,
          title: "Introduction to Programming",
          isPinned: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: [
            {
              id: "m-welcome",
              sender: "ai",
              text: `Hello ${userName}! 👋 I'm your 24/7 QbitX AI Mentor. Ask me anything about programming syntax, algorithms, debugging, or project architecture!`,
              timestamp: "Just now",
            },
          ],
        };
        setThreads([welcomeThread]);
        setActiveThreadId(welcomeThread.id);
      }
    } catch (e) {
      console.error("Failed to fetch conversations:", e);
      const fallbackThread: ConversationThread = {
        id: `new-${Date.now()}`,
        title: "Introduction to Programming",
        isPinned: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [
          {
            id: "m-welcome",
            sender: "ai",
            text: `Hello ${userName}! 👋 I'm your 24/7 QbitX AI Mentor. Ask me anything about programming syntax, algorithms, debugging, or project architecture!`,
            timestamp: "Just now",
          },
        ],
      };
      setThreads([fallbackThread]);
      setActiveThreadId(fallbackThread.id);
    }
  }, [userName, loadMessagesForThread]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void fetchConversations();
    });
    return () => {
      active = false;
    };
  }, [fetchConversations]);

  useEffect(() => {
    if (!isFloating || !onCloseFloating) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseFloating();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isFloating, onCloseFloating]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threads, streamingText, thinkingStage]);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) ||
    threads[0] || {
      id: "fallback",
      title: "New Discussion",
      isPinned: false,
      createdAt: "",
      updatedAt: "",
      messages: [],
    };

  const prompts = AIService.getSuggestedPrompts();

  // Handle sending message
  const handleSend = useCallback(async (textToSend?: string) => {
    const query = textToSend || inputPrompt;
    if (!query.trim() || loading) return;

    const userMsg: AIMessage = {
      id: "u-" + Date.now(),
      sender: "user",
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const isRealConversation = !activeThread.id.startsWith("new-") && activeThread.id !== "fallback";
    const conversationIdToSend = isRealConversation ? activeThread.id : undefined;

    // Add user message to active thread
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, messages: [...t.messages, userMsg], updatedAt: new Date().toISOString() }
          : t
      )
    );

    if (!textToSend) setInputPrompt("");
    setLoading(true);
    setStreamingText(null);

    try {
      let aiReply: AIMessage;
      if (multiAgentMode) {
        setThinkingStage("Supervisor classifying intent...");
        const traceLog: string[] = [];
        const result = await invokeMultiAgentEndpoint(
          {
            prompt: query,
            conversationId: conversationIdToSend,
            courseTitle,
            stream: true,
          },
          (nodeName) => {
            traceLog.push(nodeName);
            setThinkingStage(`LangGraph pipeline: ${traceLog.join(" -> ")}`);
          }
        );

        aiReply = {
          id: `ai-${Date.now()}`,
          conversationId: result.conversationId || conversationIdToSend,
          sender: "ai",
          text: result.content,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
      } else {
        aiReply = await AIService.sendMessage(
          query,
          { userName, courseTitle },
          (stage) => setThinkingStage(stage),
          (chunk) => setStreamingText(chunk),
          conversationIdToSend
        );
      }

      const resultingConvId = aiReply.conversationId || activeThread.id;

      // Add finalized AI message to active thread
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id === activeThread.id) {
            return {
              ...t,
              id: resultingConvId,
              title:
                t.id.startsWith("new-") || t.id === "fallback"
                  ? query.length > 30
                    ? query.substring(0, 30) + "..."
                    : query
                  : t.title,
              messages: [...t.messages, aiReply],
              updatedAt: new Date().toISOString(),
            };
          }
          return t;
        })
      );

      if (!isRealConversation && aiReply.conversationId) {
        setActiveThreadId(aiReply.conversationId);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setThinkingStage(null);
      setStreamingText(null);
    }
  }, [inputPrompt, loading, activeThread.id, userName, courseTitle, multiAgentMode]);

  // Conversation thread operations
  const handleNewChat = () => {
    const newThread: ConversationThread = {
      id: `new-${Date.now()}`,
      title: `Discussion ${threads.length + 1}`,
      isPinned: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [
        {
          id: `m-${Date.now()}`,
          sender: "ai",
          text: `Hello ${userName}! How can I assist you with your CS studies today?`,
          timestamp: "Just now",
        },
      ],
    };
    setThreads([newThread, ...threads]);
    setActiveThreadId(newThread.id);
    setShowSidebar(false);
  };

  const handleDeleteThread = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (threads.length <= 1) return;

    if (!id.startsWith("new-") && id !== "fallback") {
      try {
        await fetch(`/api/ai/chat?conversationId=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch (err) {
        console.error("Failed to delete thread on server:", err);
      }
    }

    const filtered = threads.filter((t) => t.id !== id);
    setThreads(filtered);
    if (activeThreadId === id) {
      setActiveThreadId(filtered[0].id);
      if (filtered[0].messages.length === 0) {
        loadMessagesForThread(filtered[0].id);
      }
    }
  };

  const handleSelectThread = (id: string) => {
    setActiveThreadId(id);
    setShowSidebar(false);
    const target = threads.find((t) => t.id === id);
    if (target && target.messages.length === 0) {
      loadMessagesForThread(id);
    }
  };

  const handleCopyMessage = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const handleToggleFeedback = (msgId: string, feedbackType: "liked" | "disliked") => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
            ...t,
            messages: t.messages.map((m) =>
              m.id === msgId ? { ...m, feedback: m.feedback === feedbackType ? undefined : feedbackType } : m
            ),
          }
          : t
      )
    );
  };

  const filteredThreads = threads.filter((t) =>
    t.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const containerClasses = isFloating
    ? "fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-lg h-[600px] max-h-[calc(100vh-3rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col justify-between overflow-hidden"
    : "w-full h-[700px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col justify-between overflow-hidden relative";

  return (
    <div className={containerClasses} role={isFloating ? "dialog" : undefined} aria-label={isFloating ? "QbitX AI Mentor" : undefined}>
      {/* AI Header Bar */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowSidebar(!showSidebar)}
            aria-label="Toggle Conversations Drawer"
            className="h-8 w-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0"
            title="Toggle Conversations Drawer"
          >
            <MessageSquare className="h-4 w-4" />
          </button>

          <div className="h-9 w-9 rounded-xl bg-slate-900 dark:bg-sky-600 flex items-center justify-center text-white shrink-0">
            <Bot className="h-4.5 w-4.5" />
          </div>

          <div className="min-w-0">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5 font-heading">
              <span className="truncate">QbitX AI Mentor</span>
              <span className="text-[11px] bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30 px-2 py-0.5 rounded-full font-medium flex items-center gap-1 shrink-0">
                <Sparkles className="h-2.5 w-2.5" />
                <span>Gemini</span>
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Context: <strong className="font-medium text-slate-700 dark:text-slate-300">{courseTitle}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-pressed={multiAgentMode}
            onClick={() => setMultiAgentMode((v) => !v)}
            title="Toggle LangGraph Multi-Agent Supervisor Mode"
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${multiAgentMode
              ? "bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600"
              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-slate-900"
              }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{multiAgentMode ? "Multi-Agent" : "Standard"}</span>
          </button>

          <button
            type="button"
            onClick={handleNewChat}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>

          {isFloating && onCloseFloating && (
            <button
              type="button"
              onClick={onCloseFloating}
              aria-label="Close AI Mentor"
              className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Body: Conversations Sidebar + Chat Canvas */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Conversations Sidebar Drawer */}
        {showSidebar && (
          <aside className="w-64 border-r border-border bg-card p-3 space-y-3 flex flex-col justify-between absolute inset-y-0 left-0 z-30 shadow-2xl animate-in slide-in-from-left duration-200">
            <div className="space-y-3 flex-1 overflow-hidden flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-xs font-extrabold text-foreground font-heading">Conversations</span>
                <button onClick={() => setShowSidebar(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-muted">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full rounded-xl bg-muted/40 border border-border pl-8 pr-2 py-1.5 text-xs text-foreground focus:outline-none"
                />
              </div>

              {/* Thread list */}
              <div className="flex-1 overflow-y-auto space-y-1.5 custom-scrollbar pr-1">
                {filteredThreads.map((t) => {
                  const isActive = t.id === activeThread.id;
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectThread(t.id)}
                      className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between group ${isActive
                        ? "bg-sky-500 text-white border-sky-500 font-bold shadow-sm"
                        : "border-border/50 text-foreground hover:bg-muted/60"
                        }`}
                    >
                      <span className="truncate pr-2">{t.title}</span>
                      {threads.length > 1 && (
                        <button
                          onClick={(e) => handleDeleteThread(t.id, e)}
                          className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-500 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* Chat Canvas */}
        <div className="flex-1 flex flex-col justify-between overflow-hidden">
          {/* Suggested Prompts Bar */}
          <div className="px-4 py-2.5 bg-muted/30 border-b border-border/40 flex items-center gap-1.5 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden shrink-0">
            <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap">Suggested:</span>
            {prompts.map((p, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(p)}
                className="text-[10px] font-semibold bg-card border border-border/60 hover:border-sky-500 text-foreground px-2.5 py-1 rounded-full whitespace-nowrap transition-all shrink-0 hover:bg-sky-500/10 shadow-none"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Messages Scroll Area */}
          <div className="p-4 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
            {activeThread.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${msg.sender === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center text-xs shrink-0 ${msg.sender === "user" ? "bg-sky-500 text-white" : "bg-purple-600 text-white"
                    }`}
                >
                  {msg.sender === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </div>

                <div
                  className={`max-w-[85%] rounded-2xl p-4 space-y-2 text-xs leading-relaxed ${msg.sender === "user"
                    ? "bg-gradient-to-r from-sky-500 to-indigo-600 text-white rounded-tr-none font-medium shadow-md shadow-sky-500/20"
                    : "bg-card text-foreground rounded-tl-none border border-border/80 shadow-sm"
                    }`}
                >
                  {msg.sender === "user" ? (
                    <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>
                  ) : (
                    <MarkdownRenderer content={msg.text} />
                  )}

                  {/* Formatted Code Block */}
                  {msg.codeSnippet && !msg.text.includes("```") && (
                    <div className="rounded-xl bg-slate-950 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto border border-slate-800 space-y-1 mt-2">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 pb-1 border-b border-slate-800">
                        <span className="flex items-center gap-1 font-sans">
                          <Terminal className="h-3 w-3 text-sky-400" /> Python / Code Block
                        </span>
                        <button
                          onClick={() => handleCopyMessage(msg.codeSnippet!, `code-${msg.id}`)}
                          className="hover:text-white flex items-center gap-1"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{copiedMsgId === `code-${msg.id}` ? "Copied!" : "Copy"}</span>
                        </button>
                      </div>
                      <pre className="leading-relaxed">{msg.codeSnippet}</pre>
                    </div>
                  )}

                  {/* Message Action Footer */}
                  <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[10px] text-muted-foreground">
                    <span className="font-mono">{msg.timestamp}</span>

                    {msg.sender === "ai" && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleCopyMessage(msg.text, msg.id)}
                          className="hover:text-foreground p-1"
                          title="Copy Answer"
                        >
                          {copiedMsgId === msg.id ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          onClick={() => handleToggleFeedback(msg.id, "liked")}
                          className={`p-1 ${msg.feedback === "liked" ? "text-emerald-500 font-bold" : "hover:text-foreground"}`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleFeedback(msg.id, "disliked")}
                          className={`p-1 ${msg.feedback === "disliked" ? "text-red-500 font-bold" : "hover:text-foreground"}`}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Simulated Thinking Pipeline Indicator */}
            {thinkingStage && (
              <div className="flex items-center gap-2 text-xs text-purple-500 dark:text-purple-400 font-bold p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20 animate-in fade-in duration-200">
                <RefreshCw className="h-4 w-4 animate-spin shrink-0" />
                <span>{thinkingStage}</span>
              </div>
            )}

            {/* Simulated Streaming Output Bubble */}
            {streamingText && !thinkingStage && (
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="max-w-[85%] rounded-2xl rounded-tl-none p-4 bg-card text-foreground border border-sky-500/40 text-xs leading-relaxed shadow-sm">
                  <MarkdownRenderer content={streamingText} isStreaming />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Form Footer Bar */}
          <div className="p-3 border-t border-border/50 bg-card space-y-1.5 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                placeholder="Ask AI code questions, debugging help..."
                className="flex-1 rounded-2xl bg-muted/40 border border-border px-4 py-3 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={!inputPrompt.trim() || loading}
                className="rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 p-3 text-white disabled:opacity-50 hover:scale-105 transition-transform shadow-md shadow-sky-500/20"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>

            <p className="text-[10px] text-center text-muted-foreground">
              Powered by QbitX AI Provider (Gemini / Pedagogical Fallback).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
