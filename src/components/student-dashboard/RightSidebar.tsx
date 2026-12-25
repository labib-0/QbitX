"use client";

import { useState, useEffect } from "react";
import { Check, CheckCircle2, Flame, Sparkles, ArrowRight, Bug, Compass } from "lucide-react";
import { NoticePanel } from "./NoticePanel";
import { useStudentDashboard } from "./StudentDashboardContext";
import { computeLevelProgress } from "./dashboard-view-helpers";

interface ChecklistItem {
  id: number;
  text: string;
  done: boolean;
  tag: string;
}

const DEFAULT_ACTIVE_TASKS: ChecklistItem[] = [
  { id: 1, text: "Review next course lesson video", done: false, tag: "Curriculum" },
  { id: 2, text: "Commit code progress to GitHub", done: false, tag: "GitHub" },
  { id: 3, text: "Complete knowledge check quiz", done: false, tag: "Quiz" },
];

const DEFAULT_COLD_START_TASKS: ChecklistItem[] = [
  { id: 1, text: "Complete baseline career diagnostic", done: false, tag: "Setup" },
  { id: 2, text: "Map your CS coursework subjects", done: false, tag: "Bridge" },
  { id: 3, text: "Start your first guided lesson", done: false, tag: "Track" },
];

interface RightSidebarProps {
  onOpenAIAssistant?: (starterPrompt?: string) => void;
}

export function RightSidebar({ onOpenAIAssistant }: RightSidebarProps) {
  const { dashboard, isColdStart } = useStudentDashboard();
  const [tasks, setTasks] = useState<ChecklistItem[]>(DEFAULT_ACTIVE_TASKS);
  const [hasSavedTasks, setHasSavedTasks] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      try {
        const saved = localStorage.getItem("qbitx_student_checklist");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setTasks(parsed);
            setHasSavedTasks(true);
          }
        }
      } catch {
        // ignore storage errors
      }
    });
  }, []);

  const displayedTasks = hasSavedTasks
    ? tasks
    : isColdStart
    ? DEFAULT_COLD_START_TASKS
    : tasks;

  const toggleTask = (id: number) => {
    const updated = displayedTasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasks(updated);
    setHasSavedTasks(true);
    try {
      localStorage.setItem("qbitx_student_checklist", JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
  };

  const level = dashboard.data?.stats?.level ?? 1;
  const xp = dashboard.data?.stats?.xp ?? 0;
  const completedLessonsCount = dashboard.data?.stats?.completedLessonsCount ?? 0;

  const { xpToNextLevel, progressPercent: levelProgressPct } = computeLevelProgress(xp, 500);

  const completedTasksCount = displayedTasks.filter((t) => t.done).length;

  return (
    <aside
      aria-label="Daily momentum, updates, and AI copilot"
      className="w-full space-y-5 xl:sticky xl:top-20"
    >
      {/* Card 1: Daily Momentum (Academic Level + Today's Focus Checklist) */}
      <section
        aria-label="Daily Momentum"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        {/* Top Band: Level & XP */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                <Flame
                  className={`h-3.5 w-3.5 ${
                    xp > 0 ? "text-amber-500" : "text-slate-400"
                  }`}
                />
                <span>Academic Level</span>
              </span>
              <div className="text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
                Level {level}
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-semibold tabular-nums shrink-0">
              {xp.toLocaleString()} XP
            </span>
          </div>

          <div className="space-y-1.5">
            <div
              role="progressbar"
              aria-valuenow={levelProgressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Level ${level} XP progress`}
              className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-sky-600 dark:bg-sky-500 transition-[width] duration-500"
                style={{ width: `${levelProgressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {xp === 0
                ? "Complete your first lesson to earn 50 XP"
                : `${completedLessonsCount} completed ${
                    completedLessonsCount === 1 ? "lesson" : "lessons"
                  } · ${xpToNextLevel.toLocaleString()} XP to Level ${level + 1}`}
            </p>
          </div>
        </div>

        <div className="my-4 border-t border-slate-100 dark:border-slate-800" />

        {/* Bottom Band: Today's Focus Checklist */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Today&apos;s Focus</span>
            </h2>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {completedTasksCount}/{displayedTasks.length} done
            </span>
          </div>

          <div className="space-y-1.5">
            {displayedTasks.map((task) => (
              <button
                key={task.id}
                type="button"
                role="checkbox"
                aria-checked={task.done}
                onClick={() => toggleTask(task.id)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                  task.done
                    ? "bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20"
                    : "bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800 border-slate-200/70 dark:border-slate-700/70"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      task.done
                        ? "bg-sky-600 border-sky-600 text-white"
                        : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {task.done && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span
                    className={`text-[13px] leading-snug ${
                      task.done
                        ? "line-through text-slate-400 dark:text-slate-500"
                        : "text-slate-700 dark:text-slate-200 font-medium"
                    }`}
                  >
                    {task.text}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                  {task.tag}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Card 2: Unified Updates & Notices */}
      <NoticePanel />

      {/* Card 3: Docked AI Study Copilot Launcher (Replaces Overlapping Floating Pill) */}
      <section
        aria-label="QbitX AI Study Copilot"
        className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 space-y-4 shadow-sm"
      >
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>QbitX AI Copilot · Multi-Agent</span>
          </div>
          <p className="text-sm text-slate-100 font-medium leading-snug">
            Stuck on a bug, concept, or system design trade-off?
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onOpenAIAssistant?.("Help me debug a TypeScript or PostgreSQL error step by step.")
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Bug className="h-3.5 w-3.5 text-sky-300" />
            <span>Debug my code</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenAIAssistant?.("Explain my top skill gap topic with a concise real-world example.")
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Compass className="h-3.5 w-3.5 text-sky-300" />
            <span>Explain a gap topic</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenAIAssistant?.()}
          aria-label="Open AI Mentor Support"
          className="w-full h-9 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span>Open AI Mentor</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>
    </aside>
  );
}
