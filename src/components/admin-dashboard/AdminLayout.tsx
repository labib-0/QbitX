"use client";

import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminTopNavbar } from "./AdminTopNavbar";
import { AdminSidebar } from "./AdminSidebar";
import { RefreshCw, AlertTriangle } from "lucide-react";

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, isLoading } = useAuth();
  const router = useRouter();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isAllowed = Boolean(
    user && (user.role === "admin" || user.role === "super_admin" || user.email.includes("admin"))
  );

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.push("/login?callbackUrl=/admin/dashboard");
      } else if (!isAllowed) {
        if (user.role === "mentor" || user.email.includes("mentor")) router.push("/mentor/dashboard");
        else router.push("/student/dashboard");
      }
    }
  }, [user, isLoading, isAllowed, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen student-canvas flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
        <p className="text-xs font-medium text-slate-500">
          Loading QbitX Admin Console...
        </p>
      </div>
    );
  }

  if (!isAllowed) {
    return (
      <div className="min-h-screen student-canvas text-foreground flex flex-col items-center justify-center p-6 text-center space-y-4 font-sans">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Access Denied — Admin Authorization Required
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
          Your account does not possess Administrator permissions to access platform management modules.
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
      <AdminSidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((v) => !v)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <AdminTopNavbar onToggleMobileSidebar={() => setIsMobileSidebarOpen((v) => !v)} />
        <main className="flex-1 min-w-0">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
