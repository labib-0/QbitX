"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Users,
  Plus,
  CheckCircle2,
  GitPullRequest,
  MessageSquare,
  Star,
  ExternalLink,
  RefreshCw,
} from "lucide-react";

interface TeamMemberSummary {
  userId?: string;
  name: string;
  role: string;
}

interface TeamTaskItem {
  id: string;
  teamId: string;
  title: string;
  description?: string | null;
  status: "todo" | "in_progress" | "in_review" | "done";
  assigneeName?: string | null;
  prUrl?: string | null;
  milestoneTag?: string | null;
}

interface PeerReviewItem {
  id: string;
  reviewerName: string;
  targetSubmissionUrl?: string | null;
  rating: number;
  comment: string;
  createdAt: string;
}

interface CapstoneTeamRecord {
  id: string;
  name: string;
  projectTitle: string;
  cohort: string;
  sprintStage: string;
  progressPercent: number;
  status: string;
  repoUrl?: string | null;
  mentorFeedback?: string | null;
  members: TeamMemberSummary[];
  isMember: boolean;
  taskStats?: { total: number; todo: number; inProgress: number; inReview: number; done: number };
  peerReviewsCount?: number;
}

export function TeamWorkspaceWidget() {
  const [teams, setTeams] = useState<CapstoneTeamRecord[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TeamTaskItem[]>([]);
  const [reviews, setReviews] = useState<PeerReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create team form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [repoUrl, setRepoUrl] = useState("");

  // Task form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPrUrl, setTaskPrUrl] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  // Peer review form
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPrUrl, setReviewPrUrl] = useState("");
  const [reviewRating, setReviewRating] = useState(5);

  const loadTeams = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/teams");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load project squads");
      }
      const list: CapstoneTeamRecord[] = json.data || [];
      setTeams(list);
      setSelectedTeamId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list.find((t) => t.isMember)?.id || list[0]?.id || null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load teams");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTeamDetail = useCallback(async (teamId: string) => {
    try {
      const [tasksRes, reviewsRes] = await Promise.all([
        fetch(`/api/teams/${teamId}/tasks`),
        fetch(`/api/teams/${teamId}/reviews`),
      ]);
      const tasksJson = await tasksRes.json();
      const reviewsJson = await reviewsRes.json();
      if (tasksJson.success) setTasks(tasksJson.data || []);
      if (reviewsJson.success) setReviews(reviewsJson.data || []);
    } catch {
      // Non-fatal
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

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active && selectedTeamId) {
        void loadTeamDetail(selectedTeamId);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedTeamId, loadTeamDetail]);

  const activeTeam = teams.find((t) => t.id === selectedTeamId) || null;

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || !projectTitle.trim()) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: teamName.trim(),
          projectTitle: projectTitle.trim(),
          repoUrl: repoUrl.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (json.success && json.data?.id) {
        setTeamName("");
        setProjectTitle("");
        setRepoUrl("");
        setShowCreateForm(false);
        setSelectedTeamId(json.data.id);
        await loadTeams();
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinOrLeave = async (team: CapstoneTeamRecord) => {
    setBusyAction(true);
    try {
      await fetch(`/api/teams/${team.id}/members`, {
        method: team.isMember ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: team.isMember ? undefined : JSON.stringify({ role: "Full-Stack Developer" }),
      });
      await loadTeams();
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || !taskTitle.trim()) return;
    setBusyAction(true);
    try {
      const res = await fetch(`/api/teams/${activeTeam.id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle.trim(),
          prUrl: taskPrUrl.trim() || undefined,
          status: "todo",
        }),
      });
      const json = await res.json();
      if (json.success) {
        setTaskTitle("");
        setTaskPrUrl("");
        await Promise.all([loadTeamDetail(activeTeam.id), loadTeams()]);
      } else {
        setError(json.error || "Could not create task");
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleMoveTaskStatus = async (task: TeamTaskItem) => {
    if (!activeTeam) return;
    const order: TeamTaskItem["status"][] = ["todo", "in_progress", "in_review", "done"];
    const nextStatus = order[(order.indexOf(task.status) + 1) % order.length];
    await fetch(`/api/teams/${activeTeam.id}/tasks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId: task.id, status: nextStatus }),
    });
    await Promise.all([loadTeamDetail(activeTeam.id), loadTeams()]);
  };

  const handleSubmitPeerReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam || reviewComment.trim().length < 5) return;
    setBusyAction(true);
    try {
      const res = await fetch(`/api/teams/${activeTeam.id}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetSubmissionUrl: reviewPrUrl.trim() || undefined,
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setReviewComment("");
        setReviewPrUrl("");
        await Promise.all([loadTeamDetail(activeTeam.id), loadTeams()]);
      }
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return <div className="h-56 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  return (
    <section
      aria-label="Collaborative Project Workspace"
      className="rounded-3xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2 font-heading">
            <Users className="h-5 w-5 text-sky-500" />
            <span>Collaborative Engineering Squads</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Work with peers on capstone sprint boards, PR links, and structured code peer reviews.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTeams()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold hover:bg-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Squad</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
          {error}
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreateTeam}
          className="p-4 rounded-2xl border border-sky-500/20 bg-sky-500/5 grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Squad Name (e.g. Team Buriganga)"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs"
          />
          <input
            type="text"
            required
            placeholder="Capstone Project Title"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs"
          />
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="GitHub Repo URL (optional)"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              className="flex-1 px-3.5 py-2 rounded-xl bg-background border border-border text-xs"
            />
            <button
              type="submit"
              disabled={busyAction}
              className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-extrabold shrink-0"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {/* Squad Selector Strip */}
      {teams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center space-y-3">
          <p className="text-xs text-muted-foreground">
            You have not joined an engineering squad yet. Start a squad or join an open capstone cohort.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Your First Squad</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {teams.map((t) => {
            const isSelected = t.id === selectedTeamId;
            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-4 transition-all space-y-2.5 ${
                  isSelected ? "border-sky-500 bg-sky-500/[0.05]" : "border-border bg-background/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTeamId(t.id)}
                    className="text-left space-y-0.5 flex-1"
                  >
                    <div className="text-sm font-extrabold">{t.name}</div>
                    <div className="text-xs text-muted-foreground line-clamp-1">{t.projectTitle}</div>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleJoinOrLeave(t)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold shrink-0 ${
                      t.isMember
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-sky-600 text-white"
                    }`}
                  >
                    {t.isMember ? "Member (Leave)" : "Join Squad"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>
                    {t.members.length}/5 members • {t.sprintStage}
                  </span>
                  <span className="font-bold text-sky-500">{t.progressPercent}% Sprint Complete</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Team Sprint Tasks & Peer Reviews */}
      {activeTeam && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 pt-2 border-t border-border">
          {/* Kanban / Sprint Tasks */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <GitPullRequest className="h-4 w-4 text-sky-500" />
                <span>Sprint Task Board ({tasks.length})</span>
              </h3>
              {activeTeam.repoUrl && (
                <a
                  href={activeTeam.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-500 hover:underline"
                >
                  <span>Repo</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {activeTeam.isMember && (
              <form onSubmit={handleCreateTask} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  placeholder="Add sprint task (e.g. Add Zod schema test)"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-background border border-border text-xs"
                />
                <input
                  type="url"
                  placeholder="PR URL (optional)"
                  value={taskPrUrl}
                  onChange={(e) => setTaskPrUrl(e.target.value)}
                  className="sm:w-44 px-3 py-2 rounded-xl bg-background border border-border text-xs"
                />
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-extrabold shrink-0"
                >
                  Add Task
                </button>
              </form>
            )}

            <div className="space-y-2">
              {tasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No sprint tasks logged yet.</p>
              ) : (
                tasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-3 rounded-xl border border-border bg-background/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{task.title}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                        <span>{task.assigneeName || "Unassigned"}</span>
                        {task.prUrl && (
                          <a
                            href={task.prUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-500 hover:underline"
                          >
                            PR Link
                          </a>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleMoveTaskStatus(task)}
                      title="Click to advance task status"
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                        task.status === "done"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : task.status === "in_review"
                          ? "bg-purple-500/15 text-purple-600 dark:text-purple-400"
                          : task.status === "in_progress"
                          ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {task.status.replace("_", " ")}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Peer Code Reviews */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-emerald-500" />
              <span>Peer Code Reviews ({reviews.length})</span>
            </h3>

            <form onSubmit={handleSubmitPeerReview} className="space-y-2 p-3.5 rounded-2xl border border-border bg-background/60">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="url"
                  placeholder="Teammate PR URL (optional)"
                  value={reviewPrUrl}
                  onChange={(e) => setReviewPrUrl(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-background border border-border text-xs"
                />
                <select
                  aria-label="Peer review rating"
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-xl bg-background border border-border text-xs font-bold"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r}/5 Stars
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                required
                placeholder="Write constructive feedback on architecture, tests, or edge cases..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-background border border-border text-xs resize-none"
              />
              <button
                type="submit"
                disabled={busyAction || reviewComment.trim().length < 5}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Submit Peer Review</span>
              </button>
            </form>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {reviews.map((rev) => (
                <div key={rev.id} className="p-3 rounded-xl border border-border bg-background/70 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{rev.reviewerName}</span>
                    <span className="inline-flex items-center gap-1 text-amber-500">
                      <Star className="h-3 w-3 fill-current" />
                      <span>{rev.rating}/5</span>
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
