"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/authContext";
import { ThemeToggle } from "@/components/theme-toggle";
import { Search, Bell, LogOut, Menu, Settings, Activity, FileText, Sparkles } from "lucide-react";
import { GuidedOnboardingTour } from "@/components/onboarding/GuidedOnboardingTour";
import { GlobalOmniboxSearch } from "@/components/search/GlobalOmniboxSearch";

interface AdminTopNavbarProps {
  onToggleMobileSidebar?: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  "/admin/dashboard": "Overview",
  "/admin/docs": "Pitch Deck & Docs",
  "/admin/users": "Users & Roles",
  "/admin/mentors": "Mentor Approvals",
  "/admin/courses": "Course Oversight",
  "/admin/organizations": "Organizations",
  "/admin/analytics": "Analytics",
  "/admin/moderation": "Moderation",
  "/admin/broadcasts": "Broadcasts",
  "/admin/settings": "Settings",
  "/admin/audit": "Audit Logs",
  "/admin/health": "Health & Security",
};

function getInitials(name?: string | null) {
  if (!name) return "AD";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminTopNavbar({ onToggleMobileSidebar }: AdminTopNavbarProps) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearchModal(true);
      }
      if (e.key === "Escape") {
        setShowSearchModal(false);
        setShowProfileMenu(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const name = user?.name || "System Admin";
  const matchedTitle =
    Object.entries(ROUTE_TITLES).find(
      ([prefix]) => pathname === prefix || (prefix !== "/admin/dashboard" && pathname?.startsWith(prefix))
    )?.[1] || "Overview";

  const handleLogout = async () => {
    await logout();
    router.push("/login/student");
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-16 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex h-full items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 lg:px-8 max-w-[1440px] mx-auto w-full">
          {/* Left: Mobile Trigger / Logo + Desktop Breadcrumb */}
          <div className="flex items-center gap-3 shrink-0 min-w-0">
            {onToggleMobileSidebar && (
              <button
                type="button"
                onClick={onToggleMobileSidebar}
                aria-label="Open Navigation Sidebar"
                className="lg:hidden h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}

            <Link href="/admin/dashboard" className="lg:hidden flex items-center shrink-0">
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
                Admin Console
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {matchedTitle}
              </span>
            </div>
          </div>

          {/* Center-Left: Command Search Trigger */}
          <div className="flex-1 flex justify-end md:justify-start md:ml-4 min-w-0">
            <button
              type="button"
              onClick={() => setShowSearchModal(true)}
              aria-label="Search platform"
              title="Search (Ctrl+K / ⌘K)"
              className="h-9 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 text-sm flex items-center justify-between gap-3 px-2.5 md:px-3 md:w-full md:max-w-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="hidden md:inline truncate">
                  Search users, courses, audit logs...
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

            <Link
              href="/admin/health"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
            >
              <Activity className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Health</span>
            </Link>

            <ThemeToggle />

            <Link
              href="/admin/audit"
              title="Security & Audit Events"
              aria-label="Admin Security Notifications"
              className="relative h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              <Bell className="h-[18px] w-[18px]" />
            </Link>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setShowProfileMenu((v) => !v)}
                aria-label="Open profile menu"
                aria-expanded={showProfileMenu}
                className="flex items-center gap-2 p-0.5 rounded-full ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-sky-500 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                {user?.avatarUrl ? (
                  <Image
                    src={user.avatarUrl}
                    alt={name}
                    width={32}
                    height={32}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold flex items-center justify-center">
                    {getInitials(name)}
                  </div>
                )}
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1.5 z-50">
                  <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 space-y-1">
                    <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user?.email || ""}
                    </p>
                    <span className="inline-block text-[11px] font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-500/30 px-2 py-0.5 rounded-full capitalize mt-0.5">
                      {user?.role?.replace("_", " ") || "Admin"}
                    </span>
                  </div>

                  <div className="py-1 space-y-0.5 text-[13px] font-medium">
                    <Link
                      href="/admin/health"
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Activity className="h-4 w-4 text-slate-500" />
                      <span>System Health</span>
                    </Link>

                    <Link
                      href="/admin/settings"
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Settings className="h-4 w-4 text-slate-500" />
                      <span>System Settings</span>
                    </Link>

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
                      onClick={() => void handleLogout()}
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

      <GuidedOnboardingTour role="admin" />
      <GlobalOmniboxSearch isOpen={showSearchModal} onClose={() => setShowSearchModal(false)} />
    </>
  );
}
