"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  CheckCircle2,
  Award,
  Settings,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Headphones,
  Trophy,
  FolderGit2,
  Briefcase,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import { useStudentDashboard } from "./StudentDashboardContext";

interface LeftSidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenAIAssistant?: () => void;
  onOpenHelpDesk?: () => void;
}

interface NavItem {
  name: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  href?: string;
  highlighted?: boolean;
  onClick?: () => void;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

function getInitials(name?: string | null) {
  if (!name) return "ST";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function LeftSidebar({
  activeTab,
  onSelectTab,
  isMobileOpen,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
  onOpenHelpDesk,
}: LeftSidebarProps) {
  const { user, logout } = useAuth();
  const { dashboard } = useStudentDashboard();
  const router = useRouter();

  const level = dashboard.data?.stats?.level ?? 1;

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isMobileOpen, onCloseMobile]);

  const navGroups: NavGroup[] = [
    {
      heading: "Learning",
      items: [
        { name: "Dashboard", label: "Dashboard", icon: LayoutDashboard },
        { name: "My Learning", label: "My Courses", icon: BookOpen },
        { name: "Assignments", label: "Assignments", icon: CheckCircle2 },
        { name: "Projects", label: "Capstone Projects", icon: FolderGit2 },
      ],
    },
    {
      heading: "Growth & AI",
      items: [
        {
          name: "AI Mentor Support",
          label: "AI Mentor Support",
          icon: Sparkles,
          badge: "AI",
          href: "/ai-mentor",
          highlighted: true,
        },
        { name: "Career Center", label: "Career & Resume", icon: Briefcase },
        { name: "Certificates", label: "Certificates", icon: Award },
        { name: "Achievements", label: "Achievements", icon: Trophy },
      ],
    },
    {
      heading: "Community",
      items: [
        { name: "Learning Families", label: "My Team", icon: Users },
        { name: "Help Desk", label: "Help Desk", icon: Headphones, onClick: onOpenHelpDesk },
      ],
    },
    {
      heading: "Account",
      items: [{ name: "Settings", label: "Settings", icon: Settings }],
    },
  ];

  const handleLogout = () => {
    logout();
    router.push("/login/student");
  };

  const renderSidebarBody = (collapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900">
      {/* Brand Header */}
      <div
        className={`h-16 shrink-0 flex items-center border-b border-slate-100 dark:border-slate-800/80 ${
          collapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        {!collapsed && (
          <Link
            href="/student/dashboard"
            onClick={() => {
              onSelectTab("Dashboard");
              if (isMobileDrawer) onCloseMobile();
            }}
            className="flex items-center gap-2 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded-lg"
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

      {/* Categorized Scrollable Navigation */}
      <nav
        aria-label="Student workspace navigation"
        className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-5 custom-scrollbar"
      >
        {navGroups.map((group) => (
          <div key={group.heading} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500">
                {group.heading}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const IconComp = item.icon;
                const isActive = activeTab === item.name;
                const className = `group relative w-full h-9 rounded-lg text-[13.5px] flex items-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                  collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
                } ${
                  isActive
                    ? item.highlighted
                      ? "bg-sky-600 text-white font-semibold border border-sky-600"
                      : "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold border border-sky-200/70 dark:border-sky-500/30"
                    : item.highlighted
                    ? "bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/30 text-sky-800 dark:text-sky-200 hover:bg-sky-100/80 dark:hover:bg-sky-500/20 font-semibold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white font-medium border border-transparent"
                }`;
                const inner = (
                  <>
                    {isActive && !collapsed && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4 rounded-r-full bg-sky-600 dark:bg-sky-400"
                      />
                    )}
                    <IconComp
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? item.highlighted
                            ? "text-white"
                            : "text-sky-600 dark:text-sky-400"
                          : item.highlighted
                          ? "text-sky-600 dark:text-sky-400"
                          : "text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200"
                      }`}
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate flex-1 text-left">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold leading-none border ${
                              isActive && item.highlighted
                                ? "bg-white/20 text-white border-white/30"
                                : "bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </>
                );
                if (item.href) {
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => isMobileDrawer && onCloseMobile()}
                      title={collapsed ? item.label : undefined}
                      className={className}
                    >
                      {inner}
                    </Link>
                  );
                }
                return (
                  <button
                    key={item.name}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      if (item.onClick) {
                        item.onClick();
                      } else {
                        onSelectTab(item.name);
                      }
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={className}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Pinned Persistent Footer (Never clips off-screen) */}
      <div className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-900/90 space-y-2">
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              onSelectTab("Profile");
              if (isMobileDrawer) onCloseMobile();
            }}
            className="w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            {user?.avatarUrl ? (
              <Image
                src={user.avatarUrl}
                alt={user.name || "Student Avatar"}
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
                {user?.name || "Student"}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums truncate">
                Student · Level {level}
              </p>
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={handleLogout}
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
      {/* Desktop Sticky Full-Height Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 border-r border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 transition-[width] duration-200 ${
          isCollapsed ? "w-[68px]" : "w-[240px]"
        }`}
      >
        {renderSidebarBody(isCollapsed, false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Student Navigation Sidebar"
        >
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative w-[264px] max-w-[85vw] h-full z-10 shadow-2xl border-r border-slate-200 dark:border-slate-800">
            {renderSidebarBody(false, true)}
          </div>
        </div>
      )}
    </>
  );
}
