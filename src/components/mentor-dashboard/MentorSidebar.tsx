"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Hammer,
  FileCheck,
  HelpCircle,
  FolderCheck,
  UserCheck,
  Megaphone,
  Download,
  Award,
  BarChart2,
  Calendar,
  MessageSquare,
  Bot,
  Settings,
  Sparkles,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/context/authContext";

interface MentorSidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  highlighted?: boolean;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

function getInitials(name?: string | null) {
  if (!name) return "MN";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Mentoring",
    items: [
      { label: "Dashboard", href: "/mentor/dashboard", icon: LayoutDashboard },
      { label: "Students", href: "/mentor/students", icon: Users },
      { label: "Teams", href: "/mentor/teams", icon: UserCheck },
      { label: "Messages", href: "/mentor/messages", icon: MessageSquare },
      { label: "Calendar", href: "/mentor/calendar", icon: Calendar },
    ],
  },
  {
    heading: "Reviews",
    items: [
      { label: "Assignments", href: "/mentor/assignments", icon: FileCheck },
      { label: "Projects", href: "/mentor/projects", icon: FolderCheck },
      { label: "Quizzes", href: "/mentor/quizzes", icon: HelpCircle },
      { label: "Certificates", href: "/mentor/certificates", icon: Award },
    ],
  },
  {
    heading: "Curriculum",
    items: [
      { label: "Courses", href: "/mentor/courses", icon: BookOpen },
      { label: "Course Builder", href: "/mentor/builder", icon: Hammer },
      { label: "Resources", href: "/mentor/resources", icon: Download },
      { label: "Announcements", href: "/mentor/announcements", icon: Megaphone },
    ],
  },
  {
    heading: "Insights & AI",
    items: [
      { label: "Analytics", href: "/mentor/analytics", icon: BarChart2 },
      { label: "AI Mentor", href: "/ai-mentor", icon: Sparkles, badge: "AI", highlighted: true },
      { label: "AI Assistant", href: "/mentor/ai", icon: Bot },
      { label: "Settings", href: "/mentor/settings", icon: Settings },
    ],
  },
];

export function MentorSidebar({
  isMobileOpen = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
}: MentorSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  useEffect(() => {
    if (!isMobileOpen || !onCloseMobile) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isMobileOpen, onCloseMobile]);

  const handleLogout = async () => {
    await logout();
    router.push("/login/mentor");
  };

  const renderBody = (collapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900">
      {/* Brand Header */}
      <div
        className={`h-16 shrink-0 flex items-center border-b border-slate-100 dark:border-slate-800/80 ${
          collapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        {!collapsed && (
          <Link
            href="/mentor/dashboard"
            onClick={() => isMobileDrawer && onCloseMobile?.()}
            className="flex items-center gap-2 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <Image
              src="/logo_transparent_low_res.png"
              alt="QbitX Logo"
              width={118}
              height={34}
              className="object-contain h-8 w-auto"
              priority
            />
          </Link>
        )}

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              aria-label={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )
        )}
      </div>

      {/* Grouped Scrollable Navigation */}
      <nav
        aria-label="Mentor workspace navigation"
        className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-4 custom-scrollbar"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500">
                {group.heading}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/mentor/dashboard" && pathname?.startsWith(item.href));
                const IconComp = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => isMobileDrawer && onCloseMobile?.()}
                    aria-current={isActive ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`group relative w-full h-9 rounded-lg text-[13.5px] flex items-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                      collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
                    } ${
                      isActive
                        ? item.highlighted
                          ? "bg-sky-600 text-white font-semibold border border-sky-600"
                          : "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold border border-sky-200/70 dark:border-sky-500/30"
                        : item.highlighted
                        ? "bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/30 text-sky-800 dark:text-sky-200 hover:bg-sky-100/80 dark:hover:bg-sky-500/20 font-semibold"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white font-medium border border-transparent"
                    }`}
                  >
                    {isActive && !collapsed && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 rounded-r-full bg-sky-600 dark:bg-sky-400"
                      />
                    )}
                    <IconComp
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-sky-600 dark:text-sky-400"
                          : "text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200"
                      }`}
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {item.badge && (
                          <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold leading-none bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Pinned Persistent Footer */}
      <div className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-900/90 space-y-2">
        {!collapsed && (
          <Link
            href="/mentor/settings"
            onClick={() => isMobileDrawer && onCloseMobile?.()}
            className="w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            {user?.avatarUrl ? (
              <Image
                src={user.avatarUrl}
                alt={user.name || "Mentor Avatar"}
                width={32}
                height={32}
                className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-100 text-xs font-semibold flex items-center justify-center shrink-0">
                {getInitials(user?.name)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
                {user?.name || "Senior Mentor"}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Verified Mentor
              </p>
            </div>
          </Link>
        )}

        <button
          type="button"
          onClick={() => void handleLogout()}
          title="Log Out"
          aria-label="Log Out"
          className={`w-full h-9 rounded-lg text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${
            collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Log Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 border-r border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 transition-[width] duration-200 ${
          isCollapsed ? "w-[68px]" : "w-[240px]"
        }`}
      >
        {renderBody(isCollapsed, false)}
      </aside>

      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mentor Navigation Sidebar"
        >
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative w-[264px] max-w-[85vw] h-full z-10 shadow-2xl border-r border-slate-200 dark:border-slate-800">
            {renderBody(false, true)}
          </div>
        </div>
      )}
    </>
  );
}
