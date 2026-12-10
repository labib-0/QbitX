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
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import { HelpDeskModal } from "./HelpDeskModal";
import { GuidedOnboardingTour } from "@/components/onboarding/GuidedOnboardingTour";
import { GlobalOmniboxSearch } from "@/components/search/GlobalOmniboxSearch";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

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
  onToggleMobileSidebar: () => void;
  onOpenAIAssistant?: () => void;
  onSelectTab: (tab: string) => void;
}

export function TopNavbar({
  onToggleMobileSidebar,
  onSelectTab,
}: TopNavbarProps) {
  const { user, logout } = useAuth();
  const router = useRouter();

  // Search state
  const [showSearchModal, setShowSearchModal] = useState(false);

  // Notifications state
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [liveToast, setLiveToast] = useState<{ title: string; body: string } | null>(null);

  // Profile menu
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showHelpDeskModal, setShowHelpDeskModal] = useState(false);

  // Close dropdowns on outside click
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // ─── Load Notifications ───────────────────────────────────────────
  const fetchNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const res = await fetch("/api/student/notifications");
      const json = await res.json();
      if (json.success) setNotifications(json.data);
    } catch {
      // silently fail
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

  // ─── Keyboard shortcut: Ctrl+K / Cmd+K ───────────────────────────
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

  // ─── Outside click handler ────────────────────────────────────────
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

  // ─── Notification actions ─────────────────────────────────────────
  const markAsRead = async (id: string) => {
    try {
      const res = await fetch("/api/student/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (json.success) setNotifications(json.data);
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
      if (json.success) setNotifications(json.data);
    } catch {}
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  // ─── Logout ───────────────────────────────────────────────────────
  const handleLogout = () => {
    logout();
    router.push("/login/student");
  };

  const avatarSrc =
    user?.avatarUrl ||
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150";

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-background/85 backdrop-blur-md transition-colors">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 w-full mx-auto">

          {/* Left: Mobile Menu Trigger + Logo */}
          <div className="flex items-center gap-3">
            <button
              onClick={onToggleMobileSidebar}
              className="lg:hidden p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              aria-label="Open Navigation Sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link href="/student/dashboard" className="flex items-center gap-2">
              <Image
                src="/logo_transparent_low_res.png"
                alt="QbitX Logo"
                width={140}
                height={42}
                className="object-contain"
                priority
              />
            </Link>
          </div>

          {/* Right Icons */}
          <div className="flex items-center gap-3 sm:gap-4">

            {/* Search trigger */}
            <button
              onClick={() => setShowSearchModal(true)}
              aria-label="Search platform"
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors text-xs font-medium"
              title="Search (Ctrl+K)"
            >
              <Search className="h-4.5 w-4.5" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-muted border border-border/60 text-[10px] font-mono text-muted-foreground">
                ⌘K
              </kbd>
            </button>

            <ThemeToggle />

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setShowNotifications((v) => !v)}
                className="relative p-2.5 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-background flex items-center justify-center">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-border bg-card shadow-2xl z-50 animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-sm text-foreground">Notifications</h4>
                      {unreadCount > 0 && (
                        <span className="text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full">
                          {unreadCount} Unread
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="flex items-center gap-1 text-[11px] font-semibold text-sky-500 hover:text-sky-600 transition-colors"
                        title="Mark all as read"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  {/* List */}
                  <div className="max-h-72 overflow-y-auto divide-y divide-border/30">
                    {notifLoading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="h-5 w-5 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
                      </div>
                    ) : notifications.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-8">No notifications</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`flex items-start gap-3 px-4 py-3 hover:bg-muted/50 transition-colors ${!n.read ? "bg-sky-500/3" : ""}`}
                        >
                          <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${!n.read ? "bg-sky-500/15 text-sky-500" : "bg-muted text-muted-foreground"}`}>
                            <Bell className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs font-bold truncate ${!n.read ? "text-foreground" : "text-muted-foreground"}`}>{n.title}</p>
                            <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">{n.description}</p>
                            <span className="text-[10px] text-slate-400 mt-1 block">{n.time}</span>
                          </div>
                          {!n.read && (
                            <button
                              onClick={() => markAsRead(n.id)}
                              className="shrink-0 p-1 rounded-lg text-sky-500 hover:bg-sky-500/10 transition-colors"
                              title="Mark as read"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Footer */}
                  {unreadCount === 0 && notifications.length > 0 && (
                    <div className="px-4 py-2.5 border-t border-border text-center">
                      <span className="text-[11px] text-muted-foreground">All caught up! ✓</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Profile Avatar */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setShowProfileMenu((v) => !v)}
                className="flex items-center gap-2 p-1 rounded-full ring-2 ring-sky-500/30 hover:ring-sky-500 transition-all"
                aria-label="Open profile menu"
              >
                <Image
                  src={avatarSrc}
                  alt={user?.name || "Student Avatar"}
                  width={36}
                  height={36}
                  className="rounded-full object-cover"
                />
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  {/* User info */}
                  <div className="p-3 border-b border-border space-y-0.5">
                    <p className="font-bold text-sm text-foreground truncate">{user?.name || "Student"}</p>
                    <p className="text-xs text-muted-foreground truncate">{user?.email || "student@qbitx.com"}</p>
                    <span className="inline-block text-[10px] font-bold bg-sky-500/10 text-sky-500 px-2 py-0.5 rounded-md mt-1">
                      Level 12 Student
                    </span>
                  </div>

                  <div className="py-1 space-y-0.5 text-xs font-medium mt-1">
                    <button
                      onClick={() => { onSelectTab("Profile"); setShowProfileMenu(false); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-muted text-foreground transition-colors font-bold"
                    >
                      <User className="h-4 w-4 text-sky-500" />
                      <span>Customize Profile</span>
                    </button>

                    <button
                      onClick={() => { onSelectTab("Settings"); setShowProfileMenu(false); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-muted text-foreground transition-colors"
                    >
                      <Settings className="h-4 w-4 text-purple-500" />
                      <span>Account Settings</span>
                    </button>

                    <button
                      onClick={() => { onSelectTab("Achievements"); setShowProfileMenu(false); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-muted text-foreground transition-colors"
                    >
                      <Trophy className="h-4 w-4 text-yellow-500" />
                      <span>Achievements</span>
                    </button>
                  </div>

                  <div className="pt-1 border-t border-border mt-1">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-red-500/10 text-red-500 text-xs font-bold transition-colors"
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

      {/* Help Desk Modal */}
      <HelpDeskModal isOpen={showHelpDeskModal} onClose={() => setShowHelpDeskModal(false)} />

      {/* Guided Onboarding Walkthrough */}
      <GuidedOnboardingTour role="student" />

      {/* Global Omnibox Search Modal */}
      <GlobalOmniboxSearch isOpen={showSearchModal} onClose={() => setShowSearchModal(false)} />

      {/* Live SSE Toast Alert */}
      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-6 z-50 max-w-sm rounded-2xl border border-sky-500/30 bg-card/95 backdrop-blur-md p-4 shadow-2xl space-y-1 animate-in fade-in slide-in-from-bottom-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-sky-500">{liveToast.title}</span>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-[11px] font-bold text-muted-foreground hover:text-foreground"
              aria-label="Dismiss notification toast"
            >
              ×
            </button>
          </div>
          {liveToast.body && (
            <p className="text-[11px] text-muted-foreground line-clamp-2">{liveToast.body}</p>
          )}
        </div>
      )}
    </>
  );
}
