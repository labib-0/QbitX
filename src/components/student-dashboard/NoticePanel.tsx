"use client";

import { useState } from "react";
import { Megaphone, Pin, Bell, ChevronDown } from "lucide-react";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";
import { useStudentDashboard } from "./StudentDashboardContext";

type NoticeTab = "all" | "cohort" | "platform";

interface UnifiedNoticeItem {
  id: string;
  source: "cohort" | "platform";
  title: string;
  message: string;
  author: string;
  priority: string;
  isPinned: boolean;
  createdAt: string;
}

export function NoticePanel() {
  const { dashboard, prependAnnouncement, refreshDashboard } = useStudentDashboard();
  const [activeTab, setActiveTab] = useState<NoticeTab>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useRealtimeEvents({
    eventTypes: ["announcement:new"],
    onPollFallback: () => void refreshDashboard(),
    onEvent: (evt) => {
      if (evt.type === "announcement:new") {
        const incoming = evt.payload as unknown as Partial<{
          id: string;
          title: string;
          message: string;
          authorName: string;
          priority: string;
          isPinned: boolean;
          createdAt: string;
        }>;
        if (!incoming?.id || !incoming?.title) {
          void refreshDashboard();
          return;
        }
        prependAnnouncement({
          id: incoming.id,
          title: incoming.title,
          message: String(incoming.message || ""),
          authorName: String(incoming.authorName || "Mentor"),
          priority: String(incoming.priority || "normal"),
          isPinned: Boolean(incoming.isPinned),
          createdAt: String(incoming.createdAt || new Date().toISOString()),
        });
      }
    },
  });

  const announcements = dashboard.data?.announcements || [];
  const platformNotifications = dashboard.data?.unreadNotifications || [];

  const unified: UnifiedNoticeItem[] = [
    ...announcements.map((a) => ({
      id: `cohort-${a.id}`,
      source: "cohort" as const,
      title: a.title,
      message: a.message,
      author: a.authorName || "Cohort Mentor",
      priority: a.priority || "normal",
      isPinned: Boolean(a.isPinned),
      createdAt: a.createdAt,
    })),
    ...platformNotifications.map((n) => ({
      id: `platform-${n.id}`,
      source: "platform" as const,
      title: n.title,
      message: n.message,
      author: "QbitX Platform",
      priority: "normal",
      isPinned: false,
      createdAt: n.createdAt,
    })),
  ].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const filtered =
    activeTab === "all" ? unified : unified.filter((item) => item.source === activeTab);

  const visibleItems = filtered.slice(0, 4);

  return (
    <section
      aria-label="Updates and Notices"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Megaphone className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            Updates & Notices
          </h2>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
          {unified.length}
        </span>
      </div>

      {/* Segmented Mini-Tabs */}
      <div
        role="tablist"
        aria-label="Filter updates and notices"
        className="grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-medium"
      >
        {(
          [
            { key: "all", label: "All" },
            { key: "cohort", label: "Cohort" },
            { key: "platform", label: "Platform" },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`h-7 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                isActive
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Feed List */}
      {dashboard.loading && !dashboard.data ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 p-4 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <Bell className="h-4 w-4 shrink-0 text-slate-400" />
          <span>
            {activeTab === "platform"
              ? "Welcome to QbitX! Build industry-grade projects with AI mentoring — no unread platform alerts."
              : "No new mentor or cohort announcements right now."}
          </span>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {visibleItems.map((item) => {
            const isExpanded = expandedId === item.id;
            const showPriority = item.priority === "urgent" || item.priority === "high";
            return (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                  aria-expanded={isExpanded}
                  className="w-full text-left space-y-1.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded-lg"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      {item.isPinned && (
                        <Pin
                          className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0 mt-1"
                          aria-label="Pinned"
                        />
                      )}
                      <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">
                        {item.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      {showPriority && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${
                            item.priority === "urgent"
                              ? "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200/80 dark:border-red-500/30"
                              : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30"
                          }`}
                        >
                          {item.priority}
                        </span>
                      )}
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </div>

                  <p
                    className={`text-xs text-slate-600 dark:text-slate-400 leading-relaxed ${
                      isExpanded ? "" : "line-clamp-2"
                    }`}
                  >
                    {item.message}
                  </p>

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {item.author}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.source}</span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
