"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Clock, Globe, Lock, Settings, ShieldCheck } from "lucide-react";
import { DocsAccessStatus, DocsOverrideMode } from "@/types/docs";

interface AdminDocsControlBarProps {
  status: DocsAccessStatus;
  onStatusUpdated?: () => void;
}

export function AdminDocsControlBar({ status, onStatusUpdated }: AdminDocsControlBarProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  if (!status.isAdmin) return null;

  const currentMode = status.schedule?.overrideMode || "force_public";

  const handleUpdateMode = async (newMode: DocsOverrideMode) => {
    try {
      setIsUpdating(true);
      const res = await fetch("/api/admin/docs/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schedule: {
            ...status.schedule,
            overrideMode: newMode,
          },
        }),
      });

      if (res.ok) {
        setFeedbackMsg(`Saved: ${newMode.replace("_", " ")}`);
        setTimeout(() => setFeedbackMsg(null), 2500);
        onStatusUpdated?.();
      } else {
        const data = await res.json().catch(() => null);
        setFeedbackMsg(data?.error || "Update failed");
      }
    } catch {
      setFeedbackMsg("Network error");
    } finally {
      setIsUpdating(false);
    }
  };

  const modes: Array<{ id: DocsOverrideMode; label: string; icon: typeof Globe; title: string }> = [
    { id: "force_public", label: "Public", icon: Globe, title: "Force Public: visible to everyone" },
    { id: "auto", label: "Scheduled", icon: Clock, title: "Auto Schedule: configured window only" },
    { id: "force_private", label: "Private", icon: Lock, title: "Force Private: admins only" },
  ];

  return (
    <aside
      aria-label="Admin Visibility & Showcase Controls"
      className="w-full bg-slate-950 text-slate-200 border-b border-slate-800"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span className="font-medium text-white truncate">Admin docs control</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-400 font-mono text-[12px]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                currentMode === "force_public"
                  ? "bg-emerald-400"
                  : currentMode === "auto"
                  ? "bg-sky-400"
                  : "bg-amber-400"
              }`}
            />
            {currentMode.replace("_", " ")}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {feedbackMsg && (
            <span className="hidden md:inline-flex items-center gap-1 text-emerald-400 font-medium">
              <Check className="h-3 w-3" />
              {feedbackMsg}
            </span>
          )}

          <div className="inline-flex items-center rounded-md border border-slate-800 bg-slate-900 p-0.5">
            {modes.map((m) => {
              const Icon = m.icon;
              const active = currentMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={isUpdating}
                  onClick={() => void handleUpdateMode(m.id)}
                  title={m.title}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                    active ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>

          <Link
            href="/admin/docs"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white font-medium transition-colors"
          >
            <Settings className="h-3 w-3" />
            <span className="hidden sm:inline">Settings</span>
          </Link>
        </div>
      </div>
    </aside>
  );
}
