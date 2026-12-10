"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, RefreshCw, AlertCircle, ExternalLink, Save } from "lucide-react";

interface CapstoneTeamRow {
  id: string;
  name: string;
  projectTitle: string;
  cohort: string;
  members: Array<{ name: string; role: string }>;
  progressPercent: number;
  sprintStage: string;
  status: "on_track" | "at_risk" | "blocked" | "completed";
  repoUrl: string | null;
  mentorFeedback: string | null;
  taskCount?: number;
  doneTaskCount?: number;
  peerReviewsCount?: number;
}

export function TeamSupervisionWidget() {
  const [teams, setTeams] = useState<CapstoneTeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const loadTeams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor/teams");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load capstone teams");
      const list: CapstoneTeamRow[] = json.data || [];
      setTeams(list);
      const drafts: Record<string, string> = {};
      for (const t of list) drafts[t.id] = t.mentorFeedback || "";
      setFeedbackDrafts(drafts);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Could not fetch teams");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadTeams();
    });
    return () => {
      active = false;
    };
  }, [loadTeams]);

  const updateTeam = async (
    id: string,
    payload: { status?: CapstoneTeamRow["status"]; mentorFeedback?: string; progressPercent?: number }
  ) => {
    setSavingId(id);
    setError(null);
    try {
      const res = await fetch("/api/mentor/teams", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to update team");
      setTeams((prev) => prev.map((t) => (t.id === id ? json.data : t)));
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Team update failed");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Users className="h-5 w-5 text-sky-500" />
            <span>Cohort Capstone Teams &amp; Project Supervision</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Monitor sprint progress, flag blockers, and record mentor guidance per cohort squad
          </p>
        </div>

        <button
          type="button"
          onClick={loadTeams}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-48 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : teams.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No capstone teams assigned yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {teams.map((team) => (
            <div key={team.id} className="p-5 rounded-3xl bg-card border border-border space-y-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                      {team.cohort}
                    </span>
                    <span className="text-[11px] font-bold text-sky-500">{team.sprintStage}</span>
                  </div>
                  <h3 className="text-base font-extrabold mt-1">{team.name}</h3>
                  <p className="text-xs text-muted-foreground">{team.projectTitle}</p>
                </div>

                <select
                  value={team.status}
                  disabled={savingId === team.id}
                  onChange={(e) => updateTeam(team.id, { status: e.target.value as CapstoneTeamRow["status"] })}
                  className="px-2.5 py-1.5 rounded-xl bg-background border border-border text-xs font-bold"
                >
                  <option value="on_track">On Track</option>
                  <option value="at_risk">At Risk</option>
                  <option value="blocked">Blocked</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-muted-foreground">Sprint Completion</span>
                  <span>{team.progressPercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      team.status === "at_risk" || team.status === "blocked"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    }`}
                    style={{ width: `${team.progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(team.members || []).map((m, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-xl bg-muted/60 border border-border text-[11px] font-semibold"
                  >
                    {m.name} <span className="text-muted-foreground">• {m.role}</span>
                  </span>
                ))}
                {typeof team.taskCount === "number" && (
                  <span className="px-2.5 py-1 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[11px] font-bold">
                    Tasks: {team.doneTaskCount ?? 0}/{team.taskCount} done
                  </span>
                )}
                {typeof team.peerReviewsCount === "number" && (
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
                    {team.peerReviewsCount} Peer Reviews
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={feedbackDrafts[team.id] ?? ""}
                  onChange={(e) =>
                    setFeedbackDrafts((prev) => ({ ...prev, [team.id]: e.target.value }))
                  }
                  placeholder="Add mentor sprint feedback..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-medium"
                />
                <button
                  type="button"
                  disabled={savingId === team.id}
                  onClick={() => updateTeam(team.id, { mentorFeedback: feedbackDrafts[team.id] || "" })}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>

              {team.repoUrl && (
                <a
                  href={team.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-500 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Team GitHub Repository
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
