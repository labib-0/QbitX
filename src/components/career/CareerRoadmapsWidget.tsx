"use client";

import { useState } from "react";
import { Compass, CheckCircle2, Circle, Plus, Rocket } from "lucide-react";

interface CareerGoalItem {
  id: string;
  trackId: string;
  targetRole: string;
  milestoneTitle: string;
  category: string;
  status: "not_started" | "in_progress" | "completed";
  progressPercent: number;
  targetDate: string | null;
}

interface CareerRoadmapsWidgetProps {
  goals: CareerGoalItem[];
  onRefresh?: () => Promise<void> | void;
}

export function CareerRoadmapsWidget({ goals = [], onRefresh }: CareerRoadmapsWidgetProps) {
  const [newMilestone, setNewMilestone] = useState("");
  const [selectedTrack, setSelectedTrack] = useState<"fullstack-ai" | "cloud-devops" | "ai-ml-nlp">("fullstack-ai");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleInitRoadmap = async () => {
    setSubmitting(true);
    try {
      const roleLabels: Record<string, string> = {
        "fullstack-ai": "Senior Full-Stack & AI Engineer",
        "cloud-devops": "Cloud & Distributed Systems Engineer",
        "ai-ml-nlp": "Applied AI & NLP Engineer",
      };
      await fetch("/api/career", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "init_roadmap",
          trackId: selectedTrack,
          targetRole: roleLabels[selectedTrack],
        }),
      });
      await onRefresh?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    setSubmitting(true);
    try {
      await fetch("/api/career", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "goal",
          trackId: selectedTrack,
          targetRole: goals[0]?.targetRole || "Full-Stack & AI Engineer",
          milestoneTitle: newMilestone.trim(),
          category: "Custom Milestone",
        }),
      });
      setNewMilestone("");
      await onRefresh?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (goal: CareerGoalItem) => {
    setBusyId(goal.id);
    const nextStatus =
      goal.status === "completed"
        ? "in_progress"
        : goal.status === "in_progress"
        ? "completed"
        : "in_progress";
    try {
      await fetch("/api/career", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "goal", id: goal.id, status: nextStatus }),
      });
      await onRefresh?.();
    } finally {
      setBusyId(null);
    }
  };

  const completedCount = goals.filter((g) => g.status === "completed").length;
  const pct = goals.length > 0 ? Math.round((completedCount / goals.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="p-5 rounded-3xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <h3 className="text-sm font-extrabold flex items-center gap-2">
            <Compass className="h-4 w-4 text-sky-500" />
            <span>{goals[0]?.targetRole || "Personalized Career Pathway"}</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {completedCount} of {goals.length} milestones completed ({pct}% progress)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedTrack}
            onChange={(e) => setSelectedTrack(e.target.value as "fullstack-ai" | "cloud-devops" | "ai-ml-nlp")}
            className="px-3 py-2 rounded-xl bg-background border border-border text-xs font-bold"
          >
            <option value="fullstack-ai">Full-Stack &amp; AI Track</option>
            <option value="cloud-devops">Cloud &amp; Systems Track</option>
            <option value="ai-ml-nlp">Applied AI &amp; Bengali NLP</option>
          </select>
          <button
            type="button"
            disabled={submitting}
            onClick={handleInitRoadmap}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>{goals.length === 0 ? "Initialize Roadmap" : "Add Track Steps"}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleAddGoal} className="flex gap-2">
        <input
          type="text"
          value={newMilestone}
          onChange={(e) => setNewMilestone(e.target.value)}
          placeholder="Add custom career milestone (e.g. Open-source PR to Drizzle ORM)..."
          className="flex-1 px-4 py-2.5 rounded-2xl bg-card border border-border text-xs font-medium"
        />
        <button
          type="submit"
          disabled={submitting || !newMilestone.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>

      {goals.length === 0 ? (
        <div className="p-8 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          Select a target track above and click &ldquo;Initialize Roadmap&rdquo; to generate your milestone checklist.
        </div>
      ) : (
        <div className="space-y-2.5">
          {goals.map((goal) => (
            <button
              key={goal.id}
              type="button"
              disabled={busyId === goal.id}
              onClick={() => handleToggleStatus(goal)}
              className="w-full text-left p-4 rounded-2xl bg-card border border-border hover:border-sky-500/40 flex items-center justify-between gap-4 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                {goal.status === "completed" ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className={`h-5 w-5 shrink-0 ${goal.status === "in_progress" ? "text-sky-500" : "text-muted-foreground"}`} />
                )}
                <div className="min-w-0">
                  <div className={`text-xs font-extrabold ${goal.status === "completed" ? "line-through text-muted-foreground" : ""}`}>
                    {goal.milestoneTitle}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {goal.category} {goal.targetDate ? `• Target: ${goal.targetDate}` : ""}
                  </div>
                </div>
              </div>

              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                  goal.status === "completed"
                    ? "bg-emerald-500/15 text-emerald-600"
                    : goal.status === "in_progress"
                    ? "bg-sky-500/15 text-sky-600"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {goal.status.replace("_", " ")}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
