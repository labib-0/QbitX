"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone, Pin, Bell } from "lucide-react";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  authorName: string;
  priority: string;
  isPinned: boolean;
  createdAt: string;
}

export function NoticePanel() {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await fetch("/api/student/dashboard", { cache: "no-store" });
      const json = await res.json();
      if (json.success && Array.isArray(json.data?.announcements)) {
        setAnnouncements(json.data.announcements);
      }
    } catch {
      // Keep current announcements
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAnnouncements();
    });
    return () => {
      active = false;
    };
  }, [loadAnnouncements]);

  useRealtimeEvents({
    eventTypes: ["announcement:new"],
    onPollFallback: () => void loadAnnouncements(),
    onEvent: (evt) => {
      if (evt.type === "announcement:new") {
        const incoming = evt.payload as unknown as Partial<AnnouncementItem>;
        const incId = incoming?.id;
        const incTitle = incoming?.title;
        if (!incId || !incTitle) {
          void loadAnnouncements();
          return;
        }
        setAnnouncements((prev) =>
          prev.some((a) => a.id === incId)
            ? prev
            : [
                {
                  id: incId,
                  title: incTitle,
                  message: String(incoming.message || ""),
                  authorName: String(incoming.authorName || "Mentor"),
                  priority: String(incoming.priority || "normal"),
                  isPinned: Boolean(incoming.isPinned),
                  createdAt: String(incoming.createdAt || new Date().toISOString()),
                },
                ...prev,
              ]
        );
      }
    },
  });

  return (
    <div className="rounded-3xl bg-card border border-border p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          <Megaphone className="h-4 w-4 text-sky-500" />
          <span>Cohort Notice Board</span>
        </div>
        <span className="text-[11px] font-bold text-sky-500">{announcements.length} active</span>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <div className="p-4 rounded-2xl bg-muted/30 border border-border text-xs text-muted-foreground flex items-center gap-2">
          <Bell className="h-4 w-4 shrink-0" />
          <span>No new mentor or cohort announcements right now.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.slice(0, 3).map((ann) => (
            <div
              key={ann.id}
              className="p-3.5 rounded-2xl bg-background/70 border border-border space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {ann.isPinned && <Pin className="h-3 w-3 text-purple-500 shrink-0 fill-purple-500" />}
                  <h4 className="text-xs font-extrabold truncate">{ann.title}</h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase shrink-0 ${
                    ann.priority === "urgent"
                      ? "bg-rose-500/15 text-rose-600"
                      : ann.priority === "high"
                      ? "bg-amber-500/15 text-amber-600"
                      : "bg-sky-500/15 text-sky-600"
                  }`}
                >
                  {ann.priority}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">{ann.message}</p>
              <div className="text-[10px] text-muted-foreground">
                By <strong>{ann.authorName}</strong> • {new Date(ann.createdAt).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
