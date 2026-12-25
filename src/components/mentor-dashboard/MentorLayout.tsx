"use client";

import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MentorTopNavbar } from "./MentorTopNavbar";
import { MentorSidebar } from "./MentorSidebar";
import { RefreshCw, AlertTriangle, Clock } from "lucide-react";

export function MentorLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, isLoading } = useAuth();
  const router = useRouter();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isStaff = Boolean(
    user && (user.role === "admin" || user.role === "super_admin" || user.email.includes("admin"))
  );
  const isApprovedMentor = Boolean(
    user &&
      (user.role === "mentor" ||
        user.email.includes("mentor") ||
        user.email === "sarah.chen@qbitx.com" ||
        user.isApproved === true)
  );

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.push("/login?callbackUrl=/mentor/dashboard");
      return;
    }

    if (!isStaff && !isApprovedMentor && !user.hasMentorApplication) {
      router.push("/student/dashboard");
    }
  }, [user, isLoading, isStaff, isApprovedMentor, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen student-canvas flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
        <p className="text-xs font-medium text-slate-500">
          Loading QbitX Mentor Workspace...
        </p>
      </div>
    );
  }

  if (!isStaff && !isApprovedMentor) {
    if (user.hasMentorApplication) {
      return (
        <div className="min-h-screen student-canvas text-foreground flex flex-col items-center justify-center p-6 text-center space-y-4 font-sans">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-500/30">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Mentor Application Under Review
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
            Your mentor application has been submitted and is awaiting administrator approval.
            The mentor workspace unlocks automatically once approved.
          </p>
          <button
            type="button"
            onClick={() => {
              logout();
              router.push("/login");
            }}
            className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium transition-colors"
          >
            Sign Out
          </button>
        </div>
      );
    }

    return (
      <div className="min-h-screen student-canvas text-foreground flex flex-col items-center justify-center p-6 text-center space-y-4 font-sans">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Mentor Authorization Required
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
          Your account does not possess approved Mentor privileges. Please sign in with a verified mentor account.
        </p>
        <button
          type="button"
          onClick={() => {
            logout();
            router.push("/login");
          }}
          className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity"
        >
          Return to Login
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen student-canvas text-foreground flex font-sans antialiased">
      <MentorSidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((v) => !v)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <MentorTopNavbar onToggleMobileSidebar={() => setIsMobileSidebarOpen((v) => !v)} />
        <main className="flex-1 min-w-0">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
