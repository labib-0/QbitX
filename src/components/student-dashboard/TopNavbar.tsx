"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Search,
  Bell,
  User,
  LogOut,
  Settings,
  Menu,
  Check,
  CheckCheck,
  Trophy,
  FileText,
  Flame,
  Sparkles,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import { HelpDeskModal } from "./HelpDeskModal";
import { GuidedOnboardingTour } from "@/components/onboarding/GuidedOnboardingTour";
import { GlobalOmniboxSearch } from "@/components/search/GlobalOmniboxSearch";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";
import { useStudentDashboard } from "./StudentDashboardContext";

interface Notification {
  id: string;
  title: string;
  description: string;
  time: string;
  read: boolean;
  type: "assignment" | "feedback" | "streak" | "announcement" | "grade";
  link?: string;
}

interface TopNavbarProps {
  activeTab: string;
  onToggleMobileSidebar: () => void;
  onOpenAIAssistant?: () => void;
  onSelectTab: (tab: string) => void;
}

const TAB_LABELS: Record<string, string> = {
  Dashboard: "Overview",
  "My Learning": "My Courses",
  Assignments: "Assignments",
  Projects: "Capstone Projects",
  "Career Center": "Career & Resume",
  Certificates: "Certificates",
  Achievements: "Achievements",
  "Learning Families": "My Team",
  Settings: "Settings",
  Profile: "Profile",
};

function getInitials(name?: string | null) {
  if (!name) return "ST";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TopNavbar({
  activeTab,
  onToggleMobileSidebar,
  onSelectTab,
}: TopNavbarProps) {
  const { user, logout } = useAuth();
  const { dashboard, isColdStart } = useStudentDashboard();
  const router = useRouter();

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [liveToast, setLiveToast] = useState<{ title: string; body: string } | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showHelpDeskModal, setShowHelpDeskModal] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const xp = dashboard.data?.stats?.xp ?? 0;
  const level = dashboard.data?.stats?.level ?? 1;

  const fetchNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const res = await fetch("/api/student/notifications");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setNotifications(json.data);
      }
    } catch {
      // keep existing notifications
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void fetchNotifications();
    });
    return () => {
      active = false;
    };
  }, [fetchNotifications]);

  useRealtimeEvents({
    enabled: Boolean(user?.id),
    eventTypes: ["notification:new", "announcement:new"],
    onPollFallback: () => void fetchNotifications(),
    onEvent: (evt) => {
      if (evt.type === "notification:new") {
        const p = evt.payload as unknown as Partial<Notification>;
        if (!p.id || !p.title) return;
        const incoming: Notification = {
          id: p.id,
          title: p.title,
          description: String(p.description || ""),
          time: String(p.time || new Date().toISOString()),
          read: Boolean(p.read),
          type: (p.type as Notification["type"]) || "announcement",
        };
        setNotifications((prev) =>
          prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev]
        );
        setLiveToast({ title: incoming.title, body: incoming.description });
      } else if (evt.type === "announcement:new") {
        const a = evt.payload as { title?: string; message?: string };
        if (a?.title) {
          setLiveToast({ title: a.title, body: String(a.message || "") });
        }
        void fetchNotifications();
      }
    },
  });

  useEffect(() => {
    if (!liveToast) return;
    const t = setTimeout(() => setLiveToast(null), 5000);
    return () => clearTimeout(t);
  }, [liveToast]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setShowSearchModal(true);
      }
      if (e.key === "Escape") {
        setShowSearchModal(false);
        setShowNotifications(false);
        setShowProfileMenu(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markAsRead = async (id: string) => {
    try {
      const res = await fetch("/api/student/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) setNotifications(json.data);
    } catch {}
  };

  const markAllRead = async () => {
    try {
      const res = await fetch("/api/student/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) setNotifications(json.data);
    } catch {}
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logout();
    router.push("/login/student");
  };

  const formattedXp = xp.toLocaleString();
  const breadcrumbLabel = TAB_LABELS[activeTab] || activeTab;

  return (
    <>
      <header className="sticky top-0 z-30 h-16 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex h-full items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 lg:px-8 max-w-[1440px] mx-auto w-full">
          {/* Left: Mobile Trigger / Logo + Desktop Breadcrumb */}
          <div className="flex items-center gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onToggleMobileSidebar}
              className="lg:hidden h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              aria-label="Open Navigation Sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href="/student/dashboard"
              onClick={() => onSelectTab("Dashboard")}
              className="lg:hidden flex items-center shrink-0"
            >
              <Image
                src="/logo_transparent_low_res.png"
                alt="QbitX Logo"
                width={108}
                height={32}
                className="object-contain h-7 w-auto"
                priority
              />
            </Link>

            <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Student Workspace
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {breadcrumbLabel}
              </span>
            </div>
          </div>

          {/* Center-Left: Command Search Trigger */}
          <div className="flex-1 flex justify-end md:justify-start md:ml-4 min-w-0">
            <button
              type="button"
              onClick={() => setShowSearchModal(true)}
              aria-label="Search platform"
              className="h-9 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 text-sm flex items-center justify-between gap-3 px-2.5 md:px-3 md:w-full md:max-w-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              title="Search (Ctrl+K / ⌘K)"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="hidden md:inline truncate">
                  Search courses, skills, lessons, mentors...
                </span>
                <span className="hidden sm:inline md:hidden">Search...</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium font-mono text-slate-500 dark:text-slate-400 shrink-0">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right: Utility Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/ai-mentor"
              aria-label="Open Full AI Mentor Workspace"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white ring-1 ring-sky-500/30 shadow-xs text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">AI Mentor</span>
              <span className="sm:hidden">AI</span>
            </Link>

            {/* Compact XP / Onboarding Pill */}
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border text-xs font-semibold tabular-nums ${
                isColdStart || xp === 0
                  ? "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  : "bg-sky-50 dark:bg-sky-500/15 border-sky-200/80 dark:border-sky-500/30 text-sky-700 dark:text-sky-300"
              }`}
              title={`Level ${level} · ${formattedXp} XP`}
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  xp > 0 ? "text-amber-500" : "text-slate-400"
                }`}
              />
              <span>{xp > 0 ? `${formattedXp} XP` : "Lv. 1"}</span>
            </div>

            <ThemeToggle />

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setShowNotifications((v) => !v)}
                className="relative h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                aria-label="Notifications"
                aria-expanded={showNotifications}
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-600 ring-2 ring-white dark:ring-slate-900" />
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        Notifications
                      </h4>
                      {unreadCount > 0 && (
                        <span className="text-[11px] font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-500/30 px-2 py-0.5 rounded-full tabular-nums">
                          {unreadCount} unread
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 transition-colors"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 custom-scrollbar">
                    {notifLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="h-5 w-5 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
                      </div>
                    ) : notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                        You&apos;re all caught up — no notifications.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`flex items-start gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                            !n.read ? "bg-sky-50/40 dark:bg-sky-500/5" : ""
                          }`}
                        >
                          <div
                            className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                              !n.read
                                ? "bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                            }`}
                          >
                            <Bell className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-[13px] font-semibold leading-snug ${
                                !n.read
                                  ? "text-slate-900 dark:text-slate-100"
                                  : "text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {n.title}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5 line-clamp-2">
                              {n.description}
                            </p>
                            <span className="text-[11px] text-slate-500 dark:text-slate-500 mt-1 block">
                              {n.time}
                            </span>
                          </div>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => markAsRead(n.id)}
                              className="shrink-0 p-1 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-500/15 transition-colors"
                              title="Mark as read"
                              aria-label="Mark notification as read"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setShowProfileMenu((v) => !v)}
                className="flex items-center gap-2 p-0.5 rounded-full ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-sky-500 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                aria-label="Open profile menu"
                aria-expanded={showProfileMenu}
              >
                {user?.avatarUrl ? (
                  <Image
                    src={user.avatarUrl}
                    alt={user.name || "Student Avatar"}
                    width={32}
                    height={32}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold flex items-center justify-center">
                    {getInitials(user?.name)}
                  </div>
                )}
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1.5 z-50">
                  <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 space-y-1">
                    <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {user?.name || "Student"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user?.email || ""}
                    </p>
                    <span className="inline-block text-[11px] font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-500/30 px-2 py-0.5 rounded-full tabular-nums mt-0.5">
                      Level {level} Student
                    </span>
                  </div>

                  <div className="py-1 space-y-0.5 text-[13px] font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab("Profile");
                        setShowProfileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <User className="h-4 w-4 text-slate-500" />
                      <span>Customize Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab("Settings");
                        setShowProfileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Settings className="h-4 w-4 text-slate-500" />
                      <span>Account Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab("Achievements");
                        setShowProfileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Trophy className="h-4 w-4 text-slate-500" />
                      <span>Achievements</span>
                    </button>

                    <Link
                      href="/docs"
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <FileText className="h-4 w-4 text-slate-500" />
                      <span>Live /docs</span>
                    </Link>
                  </div>

                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-red-600 dark:text-red-400 text-[13px] font-medium transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <HelpDeskModal isOpen={showHelpDeskModal} onClose={() => setShowHelpDeskModal(false)} />
      <GuidedOnboardingTour role="student" />
      <GlobalOmniboxSearch isOpen={showSearchModal} onClose={() => setShowSearchModal(false)} />

      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-4 shadow-xl space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sky-700 dark:text-sky-400">
              {liveToast.title}
            </span>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Dismiss notification toast"
            >
              ×
            </button>
          </div>
          {liveToast.body && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
              {liveToast.body}
            </p>
          )}
        </div>
      )}
    </>
  );
}
