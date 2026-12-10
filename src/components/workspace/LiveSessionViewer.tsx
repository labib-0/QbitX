"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Radio,
  Calendar,
  Users,
  ExternalLink,
  CheckCircle2,
  MessageSquare,
  Send,
  RefreshCw,
} from "lucide-react";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

interface OfficeHourItem {
  id: string;
  mentorName: string;
  title: string;
  description: string | null;
  topic: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  status: string;
  bookedByStudentId: string | null;
}

interface DiscussionThread {
  id: string;
  authorName: string;
  title: string;
  content: string;
  createdAt: string;
}

interface LiveSessionViewerProps {
  title: string;
  lessonId?: string;
  startTime?: string;
  streamUrl?: string;
}

export function LiveSessionViewer({
  title,
  lessonId = "live-session",
  startTime = "Upcoming Mentor Office Hours",
  streamUrl = "https://meet.qbitx.edu/office-hours",
}: LiveSessionViewerProps) {
  const [sessions, setSessions] = useState<OfficeHourItem[]>([]);
  const [questions, setQuestions] = useState<DiscussionThread[]>([]);
  const [questionText, setQuestionText] = useState("");
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [calRes, discRes] = await Promise.all([
        fetch("/api/mentor/calendar", { cache: "no-store" }),
        fetch(`/api/workspace/discussions?lessonId=${encodeURIComponent(lessonId)}`, {
          cache: "no-store",
        }),
      ]);
      const calJson = await calRes.json().catch(() => ({}));
      const discJson = await discRes.json().catch(() => ({}));
      if (calRes.ok && calJson.success && Array.isArray(calJson.data)) {
        setSessions(calJson.data);
      }
      if (discRes.ok && discJson.success && Array.isArray(discJson.data)) {
        setQuestions(discJson.data);
      }
    } catch {
      // Graceful fallback to static props
    }
  }, [lessonId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const { status: realtimeStatus } = useRealtimeEvents({
    lessonId,
    eventTypes: ["session:qa"],
    onPollFallback: () => void loadData(),
    onEvent: (evt) => {
      if (evt.type === "session:qa") {
        const item = evt.payload as unknown as Partial<DiscussionThread>;
        const itemId = item?.id;
        const itemContent = item?.content;
        if (!itemId || !itemContent) return;
        setQuestions((prev) =>
          prev.some((q) => q.id === itemId)
            ? prev
            : [
                {
                  id: itemId,
                  authorName: String(item.authorName || "Student"),
                  title: String(item.title || "Live Q&A"),
                  content: String(itemContent),
                  createdAt: String(item.createdAt || new Date().toISOString()),
                },
                ...prev,
              ]
        );
      }
    },
  });

  const activeSession = sessions[0];
  const displayTitle = activeSession?.title || title;
  const displayTime = activeSession
    ? new Date(activeSession.startTime).toLocaleString()
    : startTime;
  const displayUrl = activeSession?.meetingUrl || streamUrl;

  const handleRsvp = async (sessionId: string) => {
    setBookingId(sessionId);
    setNotice(null);
    try {
      const res = await fetch("/api/mentor/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: sessionId, action: "book" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setNotice("Attendance confirmed! Session added to your calendar.");
        await loadData();
      } else {
        setNotice(json.error || "Unable to confirm attendance.");
      }
    } finally {
      setBookingId(null);
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    setPosting(true);
    try {
      const res = await fetch("/api/workspace/discussions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId,
          title: `Live Q&A: ${displayTitle.slice(0, 48)}`,
          content: questionText.trim(),
        }),
      });
      if (res.ok) {
        setQuestionText("");
        await loadData();
      }
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="rounded-3xl border border-red-500/30 bg-card p-6 sm:p-8 space-y-4 shadow-xl relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-red-500 bg-red-500/10 px-3 py-1 rounded-full border border-red-500/20">
            <Radio className="h-3.5 w-3.5 animate-pulse text-red-500" />
            <span>Interactive Live Mentor Session</span>
          </div>
          <span className="text-xs font-mono font-bold text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-sky-500" />
            {displayTime}
          </span>
        </div>

        <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground font-heading">
          {displayTitle}
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {activeSession
            ? `Hosted by ${activeSession.mentorName} (${activeSession.topic}). Reserve your seat and drop questions below prior to kickoff.`
            : "Join live architecture reviews, code clinics, and real-time debugging Q&A with senior QbitX mentors."}
        </p>

        {notice && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {notice}
          </div>
        )}

        <div className="p-4 rounded-2xl bg-muted/40 border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-foreground font-bold">
            <Users className="h-4 w-4 text-sky-500" />
            <span>
              {activeSession
                ? activeSession.status === "booked"
                  ? "Seat Reserved"
                  : "Open Cohort Session"
                : "Mentor Live Office Hours"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {activeSession && activeSession.status === "available" && (
              <button
                type="button"
                disabled={bookingId === activeSession.id}
                onClick={() => void handleRsvp(activeSession.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors disabled:opacity-50"
              >
                {bookingId === activeSession.id ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>RSVP / Check In</span>
              </button>
            )}
            <a
              href={displayUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-extrabold shadow-md shadow-red-500/20 transition-all text-xs"
            >
              <span>Join Live Stream</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Live Q&A Queue */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-foreground font-heading flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-sky-500" /> Live Session Q&amp;A ({questions.length})
          </h3>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            {realtimeStatus === "live" ? "SSE Live" : "Auto Sync"}
          </span>
        </div>

        <form onSubmit={handleSubmitQuestion} className="flex gap-2">
          <input
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Ask a question for the mentor to cover live..."
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
          />
          <button
            type="submit"
            disabled={posting || !questionText.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Submit Q&amp;A</span>
          </button>
        </form>

        <div className="space-y-2.5">
          {questions.map((q) => (
            <div key={q.id} className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1">
              <div className="font-bold text-foreground">{q.authorName}</div>
              <p className="text-muted-foreground">{q.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
