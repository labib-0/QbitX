"use client";

import Link from "next/link";
import { ArrowLeft, Calendar } from "lucide-react";
import { MentorLayout } from "@/components/mentor-dashboard/MentorLayout";
import { SettingsWidget } from "@/components/student-dashboard/SettingsWidget";

export default function MentorSettingsPage() {
  return (
    <MentorLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Mentor Settings
            </div>
            <h1 className="text-xl font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50">
              Account, Billing &amp; Preferences
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Manage your mentor sign-in security, notification controls, and workspace theme.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/mentor/calendar"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <span>Office Hours</span>
            </Link>
            <Link
              href="/mentor/dashboard"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-slate-500" />
              <span>Back to Overview</span>
            </Link>
          </div>
        </div>

        <SettingsWidget />
      </div>
    </MentorLayout>
  );
}
