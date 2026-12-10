"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Terminal,
  Shield,
  Brain,
  Database,
  Code2,
  Users,
  Calendar,
  Sparkles,
  Check,
  MessageSquare,
  Send,
  Flag,
  Trash2,
  Plus,
  RefreshCw,
} from "lucide-react";

interface GuildItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  captainName: string;
  weeklyEvent: string;
  iconName: string;
  gradient: string;
  memberCount: number;
}

interface GuildReplyItem {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

interface GuildPostItem {
  id: string;
  guildId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  title: string;
  content: string;
  replyCount: number;
  isReported: boolean;
  createdAt: string;
  replies: GuildReplyItem[];
}

function renderGuildIcon(iconName: string) {
  switch (iconName) {
    case "brain":
      return Brain;
    case "terminal":
      return Terminal;
    case "database":
      return Database;
    case "shield":
      return Shield;
    case "sparkles":
      return Sparkles;
    default:
      return Code2;
  }
}

export function GuildsWidget() {
  const [guilds, setGuilds] = useState<GuildItem[]>([]);
  const [joinedGuildIds, setJoinedGuildIds] = useState<string[]>([]);
  const [posts, setPosts] = useState<GuildPostItem[]>([]);
  const [selectedGuildId, setSelectedGuildId] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyGuildId, setBusyGuildId] = useState<string | null>(null);

  const [newPostGuildId, setNewPostGuildId] = useState("");
  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostContent, setNewPostContent] = useState("");
  const [posting, setPosting] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingPostId, setReplyingPostId] = useState<string | null>(null);
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("Inappropriate or off-topic content");

  const loadGuildData = useCallback(async (filterGuildId?: string) => {
    try {
      const qs =
        filterGuildId && filterGuildId !== "all"
          ? `?guildId=${encodeURIComponent(filterGuildId)}`
          : "";
      const res = await fetch(`/api/community/guilds${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setGuilds(json.data.guilds || []);
        setJoinedGuildIds(json.data.joinedGuildIds || []);
        setPosts(json.data.posts || []);
        if (json.data.guilds?.length > 0) {
          setNewPostGuildId((prev) => prev || json.data.guilds[0].id);
        }
      }
    } catch {
      setActionMessage({ type: "err", text: "Unable to load guilds from the server." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadGuildData(selectedGuildId);
    });
    return () => {
      active = false;
    };
  }, [loadGuildData, selectedGuildId]);

  const toggleJoin = async (guildId: string) => {
    const isJoined = joinedGuildIds.includes(guildId);
    setBusyGuildId(guildId);
    setActionMessage(null);
    try {
      const res = await fetch("/api/community/guilds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isJoined ? "leave" : "join",
          guildId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setActionMessage({
          type: "err",
          text: "Please sign in as a student or mentor to join or leave study guilds.",
        });
        return;
      }
      if (!res.ok || !json.success) {
        setActionMessage({ type: "err", text: json.error || "Failed to update guild membership." });
        return;
      }
      await loadGuildData(selectedGuildId);
      setActionMessage({
        type: "ok",
        text: isJoined ? "Left guild membership." : "Joined guild! You can now post in threads.",
      });
    } finally {
      setBusyGuildId(null);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetGuild = newPostGuildId || guilds[0]?.id;
    if (!targetGuild || newPostTitle.trim().length < 3 || newPostContent.trim().length < 5) {
      setActionMessage({
        type: "err",
        text: "Please enter a title (3+ chars) and discussion body (5+ chars).",
      });
      return;
    }
    setPosting(true);
    setActionMessage(null);
    try {
      const res = await fetch("/api/community/guilds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_post",
          guildId: targetGuild,
          title: newPostTitle.trim(),
          content: newPostContent.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setActionMessage({ type: "err", text: "Sign in first to create a guild discussion post." });
        return;
      }
      if (!res.ok || !json.success) {
        setActionMessage({ type: "err", text: json.error || "Failed to publish post." });
        return;
      }
      setNewPostTitle("");
      setNewPostContent("");
      setActionMessage({ type: "ok", text: "Discussion thread published to guild." });
      await loadGuildData(selectedGuildId);
    } finally {
      setPosting(false);
    }
  };

  const handleReply = async (postId: string) => {
    const content = (replyDrafts[postId] || "").trim();
    if (!content) return;
    setReplyingPostId(postId);
    setActionMessage(null);
    try {
      const res = await fetch("/api/community/guilds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reply", postId, content }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setActionMessage({ type: "err", text: "Please sign in to reply to guild discussions." });
        return;
      }
      if (!res.ok || !json.success) {
        setActionMessage({ type: "err", text: json.error || "Reply failed." });
        return;
      }
      setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
      await loadGuildData(selectedGuildId);
    } finally {
      setReplyingPostId(null);
    }
  };

  const handleReportPost = async (postId: string) => {
    setActionMessage(null);
    const res = await fetch("/api/community/guilds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "report",
        postId,
        reason: reportReason.trim() || "Flagged for community moderation review",
      }),
    });
    const json = await res.json().catch(() => ({}));
    setReportingPostId(null);
    if (res.status === 401) {
      setActionMessage({ type: "err", text: "Please sign in to report posts for moderation." });
      return;
    }
    if (res.ok && json.success) {
      setActionMessage({
        type: "ok",
        text: "Post reported to Admin Moderation queue for review.",
      });
      await loadGuildData(selectedGuildId);
    } else {
      setActionMessage({ type: "err", text: json.error || "Unable to submit moderation report." });
    }
  };

  const handleDeletePost = async (postId: string) => {
    const res = await fetch(`/api/community/guilds?postId=${encodeURIComponent(postId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setActionMessage({ type: "ok", text: "Post removed." });
      await loadGuildData(selectedGuildId);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-sky-300 text-[10px] font-black uppercase tracking-widest border border-white/10">
            <Users className="h-3 w-3" /> Technical Guilds & Peer Study
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold font-heading tracking-tight">
            Engineering Guilds & Study Circles
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Join discipline guilds led by Bangladeshi & global senior engineers, collaborate on study posts, and escalate moderation flags cleanly.
          </p>
        </div>
      </div>

      {actionMessage && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            actionMessage.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400"
          }`}
        >
          <span>{actionMessage.text}</span>
          {actionMessage.text.includes("sign in") && (
            <Link href="/login/student" className="underline font-bold shrink-0">
              Sign in
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-2xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Guild Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {guilds.map((guild) => {
              const Icon = renderGuildIcon(guild.iconName);
              const isJoined = joinedGuildIds.includes(guild.id);
              return (
                <div
                  key={guild.id}
                  className="bg-card rounded-2xl border border-border overflow-hidden flex flex-col justify-between transition-all hover:border-sky-500/40 hover:shadow-xl hover:shadow-sky-500/5"
                >
                  <div>
                    <div className={`h-24 bg-gradient-to-br ${guild.gradient} p-5 flex items-end justify-between`}>
                      <div className="h-11 w-11 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-black/25 text-white text-[10px] font-bold">
                        {guild.category}
                      </span>
                    </div>

                    <div className="p-5 space-y-2.5">
                      <h3 className="text-base font-extrabold text-foreground font-heading">
                        {guild.name}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                        {guild.description}
                      </p>

                      <div className="pt-2 space-y-1.5 border-t border-border/50 text-[11px] font-semibold">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Guild Captain:</span>
                          <span className="text-foreground font-bold">{guild.captainName}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Weekly Sync:</span>
                          <span className="text-sky-600 dark:text-sky-400 font-bold flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> {guild.weeklyEvent}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 pt-0 flex items-center justify-between gap-3">
                    <span className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" /> {guild.memberCount} Members
                    </span>

                    <button
                      type="button"
                      disabled={busyGuildId === guild.id}
                      onClick={() => void toggleJoin(guild.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                        isJoined
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                          : "bg-sky-600 hover:bg-sky-700 text-white shadow-md shadow-sky-500/20"
                      }`}
                    >
                      {busyGuildId === guild.id ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : isJoined ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Joined
                        </>
                      ) : (
                        <>Join Guild</>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Guild Discussions + Composer */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Composer */}
            <form
              onSubmit={handleCreatePost}
              className="rounded-2xl border border-border bg-card p-5 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-sky-500" />
                <h3 className="text-sm font-extrabold text-foreground font-heading">
                  Start a Guild Thread
                </h3>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground">Target Guild</label>
                <select
                  value={newPostGuildId}
                  onChange={(e) => setNewPostGuildId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground"
                >
                  {guilds.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground">Thread Title</label>
                <input
                  type="text"
                  value={newPostTitle}
                  onChange={(e) => setNewPostTitle(e.target.value)}
                  placeholder="e.g. Optimizing Drizzle joins on cohort tables"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground">Message</label>
                <textarea
                  rows={4}
                  value={newPostContent}
                  onChange={(e) => setNewPostContent(e.target.value)}
                  placeholder="Share architecture questions, study notes, or project blockers..."
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>

              <button
                type="submit"
                disabled={posting}
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {posting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>Publish Thread</span>
              </button>
            </form>

            {/* Threads Feed */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-foreground font-heading flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-sky-500" /> Active Guild Discussions ({posts.length})
                </h3>
                <select
                  aria-label="Filter discussions by guild"
                  value={selectedGuildId}
                  onChange={(e) => setSelectedGuildId(e.target.value)}
                  className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
                >
                  <option value="all">All Guilds</option>
                  {guilds.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              {posts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  No discussion threads yet in this filter. Be the first to post!
                </div>
              ) : (
                posts.map((post) => {
                  const guildName = guilds.find((g) => g.id === post.guildId)?.name || "Guild";
                  return (
                    <div key={post.id} className="rounded-2xl border border-border bg-card p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                              {guildName}
                            </span>
                            <span className="text-[11px] font-bold text-muted-foreground">
                              {post.authorName} ({post.authorRole})
                            </span>
                            {post.isReported && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 text-[10px] font-bold">
                                Flagged for Review
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-extrabold text-foreground">{post.title}</h4>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setReportingPostId(reportingPostId === post.id ? null : post.id)
                            }
                            title="Report post to Moderation"
                            aria-label="Report post"
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-amber-500 hover:bg-muted transition-colors"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post.id)}
                            title="Delete post (author/staff)"
                            aria-label="Delete post"
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-muted transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed">{post.content}</p>

                      {reportingPostId === post.id && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                            placeholder="Reason for reporting"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReportPost(post.id)}
                            className="rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Submit Report
                          </button>
                        </div>
                      )}

                      {/* Replies */}
                      {post.replies && post.replies.length > 0 && (
                        <div className="space-y-2 border-l-2 border-border pl-3.5 pt-1">
                          {post.replies.map((rep) => (
                            <div key={rep.id} className="text-xs space-y-0.5">
                              <span className="font-bold text-foreground">{rep.authorName}: </span>
                              <span className="text-muted-foreground">{rep.content}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Inline Reply Box */}
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={replyDrafts[post.id] || ""}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Write a helpful reply..."
                          className="flex-1 rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                        />
                        <button
                          type="button"
                          disabled={replyingPostId === post.id}
                          onClick={() => void handleReply(post.id)}
                          className="rounded-xl bg-muted hover:bg-sky-500 hover:text-white px-3 py-1.5 text-xs font-bold text-foreground transition-colors disabled:opacity-50"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
