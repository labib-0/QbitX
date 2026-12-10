"use client";

import { useCallback, useEffect, useState } from "react";
import { Send, MessageSquare, Megaphone, Pin, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

interface ThreadItem {
  peerId: string;
  peerName: string;
  peerRole: string;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
  messages: Array<{
    id: string;
    senderId: string;
    senderName: string;
    content: string;
    createdAt: string;
  }>;
}

interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  authorName: string;
  priority: "low" | "normal" | "high" | "urgent";
  audience: string;
  isPinned: boolean;
  createdAt: string;
}

export function MentorMessagingCenter() {
  const [activeTab, setActiveTab] = useState<"messages" | "announcements">(() =>
    typeof window !== "undefined" && window.location.pathname.includes("announcements")
      ? "announcements"
      : "messages"
  );

  // Direct messages state
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [threads, setThreads] = useState<ThreadItem[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<string>("");
  const [messageInput, setMessageInput] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // Announcements state
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annPriority, setAnnPriority] = useState<"normal" | "high" | "urgent">("normal");
  const [annPinned, setAnnPinned] = useState(false);
  const [publishingAnn, setPublishingAnn] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [msgRes, annRes] = await Promise.all([
        fetch("/api/mentor/messages"),
        fetch("/api/mentor/announcements"),
      ]);
      const msgJson = await msgRes.json();
      const annJson = await annRes.json();

      if (!msgRes.ok || !msgJson.success) throw new Error(msgJson.error || "Failed to load messages");
      if (!annRes.ok || !annJson.success) throw new Error(annJson.error || "Failed to load announcements");

      setCurrentUserId(msgJson.data?.currentUser?.id || "");
      const loadedThreads: ThreadItem[] = msgJson.data?.threads || [];
      setThreads(loadedThreads);
      setSelectedPeerId((prev) => prev || loadedThreads[0]?.peerId || "");
      setAnnouncements(annJson.data || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to load communication workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  useRealtimeEvents({
    eventTypes: ["message:new", "announcement:new"],
    onPollFallback: () => void loadData(),
    onEvent: (evt) => {
      if (evt.type === "message:new") {
        const msg = evt.payload as {
          id?: string;
          senderId?: string;
          senderName?: string;
          recipientId?: string;
          content?: string;
          createdAt?: string;
        };
        if (!msg?.id || !msg?.senderId || !msg?.recipientId) return;
        const peerId = msg.senderId === currentUserId ? msg.recipientId : msg.senderId;
        setThreads((prev) => {
          const exists = prev.some((t) => t.peerId === peerId);
          if (!exists) {
            void loadData();
            return prev;
          }
          return prev.map((t) =>
            t.peerId === peerId && !t.messages.some((m) => m.id === msg.id)
              ? {
                  ...t,
                  lastMessage: String(msg.content || ""),
                  lastAt: String(msg.createdAt || new Date().toISOString()),
                  unreadCount: msg.senderId === currentUserId ? t.unreadCount : t.unreadCount + 1,
                  messages: [
                    ...t.messages,
                    {
                      id: msg.id!,
                      senderId: msg.senderId!,
                      senderName: String(msg.senderName || t.peerName),
                      content: String(msg.content || ""),
                      createdAt: String(msg.createdAt || new Date().toISOString()),
                    },
                  ],
                }
              : t
          );
        });
      } else if (evt.type === "announcement:new") {
        const ann = evt.payload as unknown as Partial<AnnouncementItem>;
        const annId = ann?.id;
        const annTitle = ann?.title;
        if (!annId || !annTitle) return;
        setAnnouncements((prev) =>
          prev.some((a) => a.id === annId)
            ? prev
            : [
                {
                  id: annId,
                  title: annTitle,
                  message: String(ann.message || ""),
                  authorName: String(ann.authorName || "Mentor"),
                  priority: (ann.priority as AnnouncementItem["priority"]) || "normal",
                  audience: String(ann.audience || "students"),
                  isPinned: Boolean(ann.isPinned),
                  createdAt: String(ann.createdAt || new Date().toISOString()),
                },
                ...prev,
              ]
        );
      }
    },
  });

  const activeThread = threads.find((t) => t.peerId === selectedPeerId) || threads[0];

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageInput.trim()) return;
    setSendingMsg(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: activeThread.peerId,
          content: messageInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to send message");

      setThreads((prev) =>
        prev.map((t) =>
          t.peerId === activeThread.peerId
            ? {
                ...t,
                lastMessage: json.data.content,
                lastAt: json.data.createdAt,
                messages: [...t.messages, json.data],
              }
            : t
        )
      );
      setMessageInput("");
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Message send failed");
    } finally {
      setSendingMsg(false);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    setPublishingAnn(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await fetch("/api/mentor/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: annTitle.trim(),
          message: annBody.trim(),
          priority: annPriority,
          audience: "students",
          isPinned: annPinned,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to publish announcement");
      setAnnouncements((prev) => [json.data, ...prev]);
      setAnnTitle("");
      setAnnBody("");
      setAnnPinned(false);
      setStatusNote(`Published to Notice Panel & notified ${json.notifiedCount ?? 0} students.`);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not publish announcement");
    } finally {
      setPublishingAnn(false);
    }
  };

  const handleTogglePin = async (ann: AnnouncementItem) => {
    try {
      const res = await fetch("/api/mentor/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ann.id, isPinned: !ann.isPinned }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setAnnouncements((prev) => prev.map((a) => (a.id === ann.id ? json.data : a)));
      }
    } catch {
      // Ignore pin error
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-sky-500" />
            <span>Mentor Communications &amp; Cohort Notices</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Persistent 1:1 student direct threads and pinned course announcements synced with Notice Panels
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-2xl bg-muted/60 border border-border">
            <button
              type="button"
              onClick={() => setActiveTab("messages")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "messages" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              Direct Messages
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("announcements")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "announcements" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              Announcements
            </button>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-xl bg-muted/60 hover:bg-muted border border-border"
            aria-label="Refresh communication threads"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {statusNote && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusNote}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-80 rounded-3xl bg-muted/40 animate-pulse border border-border" />
      ) : activeTab === "messages" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Threads Sidebar */}
          <div className="rounded-3xl bg-card border border-border p-3 space-y-2 max-h-[520px] overflow-y-auto">
            {threads.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground text-center">No student conversations found yet.</p>
            ) : (
              threads.map((t) => (
                <button
                  key={t.peerId}
                  type="button"
                  onClick={() => setSelectedPeerId(t.peerId)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                    activeThread?.peerId === t.peerId
                      ? "bg-sky-500/10 border-sky-500/30"
                      : "bg-background/60 border-transparent hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold truncate">{t.peerName}</span>
                    {t.unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-500 text-white">
                        {t.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-1">
                    {t.lastMessage || "Start a 1:1 mentorship conversation..."}
                  </p>
                </button>
              ))
            )}
          </div>

          {/* Active Chat Pane */}
          <div className="lg:col-span-2 rounded-3xl bg-card border border-border flex flex-col h-[520px] overflow-hidden">
            {activeThread ? (
              <>
                <div className="p-4 border-b border-border flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold">{activeThread.peerName}</h3>
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      {activeThread.peerRole}
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-500 font-bold">Persisted Thread</span>
                </div>

                <div className="flex-1 p-4 space-y-3 overflow-y-auto">
                  {activeThread.messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                      No messages in this thread yet. Send your first feedback below.
                    </div>
                  ) : (
                    activeThread.messages.map((m) => {
                      const isMine = m.senderId === currentUserId;
                      return (
                        <div key={m.id} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                          <div
                            className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed ${
                              isMine
                                ? "bg-sky-600 text-white rounded-br-sm"
                                : "bg-muted border border-border text-foreground rounded-bl-sm"
                            }`}
                          >
                            {m.content}
                          </div>
                          <span className="text-[10px] text-muted-foreground mt-1 px-1">
                            {m.senderName} • {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="p-3 border-t border-border flex items-center gap-2 bg-muted/20">
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder={`Message ${activeThread.peerName}...`}
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-background border border-border text-xs font-medium outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !messageInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="p-10 text-center text-xs text-muted-foreground">Select a contact to view thread.</div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handlePublishAnnouncement} className="rounded-3xl bg-card border border-border p-5 space-y-4">
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-sky-500" />
              <span>Publish Cohort Notice</span>
            </h3>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement Headline..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium"
            />
            <textarea
              required
              rows={4}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Write instructions, sprint deadlines, or session links..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-medium resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={annPriority}
                onChange={(e) => setAnnPriority(e.target.value as "normal" | "high" | "urgent")}
                className="px-3 py-2 rounded-xl bg-background border border-border text-xs font-bold"
              >
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent Alert</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={annPinned}
                  onChange={(e) => setAnnPinned(e.target.checked)}
                />
                <span>Pin to top</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={publishingAnn}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold disabled:opacity-50"
            >
              {publishingAnn ? "Broadcasting..." : "Publish & Notify Students"}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {announcements.length === 0 ? (
              <div className="p-8 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
                No announcements posted yet.
              </div>
            ) : (
              announcements.map((ann) => (
                <div key={ann.id} className="p-5 rounded-3xl bg-card border border-border space-y-2 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          ann.priority === "urgent"
                            ? "bg-rose-500/15 text-rose-600"
                            : ann.priority === "high"
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-sky-500/15 text-sky-600"
                        }`}
                      >
                        {ann.priority}
                      </span>
                      {ann.isPinned && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-500/15 text-purple-600">
                          Pinned
                        </span>
                      )}
                      <h4 className="text-sm font-extrabold">{ann.title}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePin(ann)}
                      className="p-1.5 rounded-xl hover:bg-muted text-muted-foreground"
                      title="Toggle Pin"
                    >
                      <Pin className={`h-3.5 w-3.5 ${ann.isPinned ? "text-purple-500 fill-purple-500" : ""}`} />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{ann.message}</p>
                  <div className="text-[11px] text-muted-foreground">
                    Posted by <strong>{ann.authorName}</strong> • {new Date(ann.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
