"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lock, RefreshCw } from "lucide-react";
import { DocsAccessStatus } from "@/types/docs";

interface DocsAccessRestrictedViewProps {
  status: DocsAccessStatus;
  onRefresh?: () => void;
}

export function DocsAccessRestrictedView({ status, onRefresh }: DocsAccessRestrictedViewProps) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  } | null>(null);

  useEffect(() => {
    const startDateStr = status.schedule?.startDate;
    if (!startDateStr) return;

    const calculate = () => {
      const diff = new Date(startDateStr).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft(null);
        return;
      }
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / 1000 / 60) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      });
    };

    calculate();
    const timer = setInterval(calculate, 1000);
    return () => clearInterval(timer);
  }, [status.schedule?.startDate]);

  const formatDate = (isoDate?: string) => {
    if (!isoDate) return "Not configured";
    try {
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(isoDate));
    } catch {
      return isoDate;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-6">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          <Lock className="h-3.5 w-3.5 text-slate-500" />
          <span>Access restricted</span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-slate-950 dark:text-white">
            QbitX Docs &amp; Pitch Deck
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {status.customNotice ||
              status.reason ||
              "This documentation portal is currently locked outside its public showcase window."}
          </p>
        </div>

        {timeLeft && (
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono text-center">
            {[
              { label: "Days", value: timeLeft.days },
              { label: "Hours", value: timeLeft.hours },
              { label: "Mins", value: timeLeft.minutes },
              { label: "Secs", value: timeLeft.seconds },
            ].map((item) => (
              <div
                key={item.label}
                className="py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700"
              >
                <div className="text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
                  {String(item.value).padStart(2, "0")}
                </div>
                <div className="text-xs text-slate-500">{item.label}</div>
              </div>
            ))}
          </div>
        )}

        {status.schedule && (
          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-400">
              <span>Window start</span>
              <span className="font-mono text-slate-900 dark:text-slate-200">
                {formatDate(status.schedule.startDate)}
              </span>
            </div>
            <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-400">
              <span>Window end</span>
              <span className="font-mono text-slate-900 dark:text-slate-200">
                {formatDate(status.schedule.endDate)}
              </span>
            </div>
            <div className="flex justify-between gap-2 text-slate-600 dark:text-slate-400">
              <span>Override mode</span>
              <span className="font-mono text-slate-900 dark:text-slate-200 capitalize">
                {status.schedule.overrideMode.replace("_", " ")}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/login"
            className="flex-1 h-9 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Sign In as Admin</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Recheck</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
