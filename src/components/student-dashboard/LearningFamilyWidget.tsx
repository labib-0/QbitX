"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Users,
  Sparkles,
  MessageSquare,
  Calendar,
  ExternalLink,
  CheckCircle2,
  Send,
  Trash2,
  RefreshCw,
} from "lucide-react";

interface FamilyMentor {
  id: string;
  userId: string;
  fullName: string | null;
  name: string;
  headline: string;
  expertise: string[];
  company: string | null;
  companyOrUniversity: string | null;
  meetingLink: string | null;
}

interface FamilyPeer {
  id: string;
  name: string;
  university: string | null;
  track: string | null;
  xp: number | null;
  level: string | null;
}

interface FamilyCheckin {
  id: string;
  userId: string;
  userName: string;
  track: string;
  message: string;
  mood: string;
  createdAt: string;
}

export function LearningFamilyWidget() {
  const [track, setTrack] = useState("Full-Stack Web & AI Engineering");
  const [mentors, setMentors] = useState<FamilyMentor[]>([]);
  const [peers, setPeers] = useState<FamilyPeer[]>([]);
  const [checkins, setCheckins] = useState<FamilyCheckin[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [mood, setMood] = useState<"focused" | "energized" | "debugging" | "celebrating">("focused");
  const [submitting, setSubmitting] = useState(false);

  const loadFamily = useCallback(async () => {
    try {
      const res = await fetch("/api/community/family", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setTrack(json.data.track || "Full-Stack Web & AI Engineering");
        setMentors(json.data.mentors || []);
        setPeers(json.data.peers || []);
        setCheckins(json.data.checkins || []);
        setErrorMsg("");
      } else {
        setErrorMsg(json.error || "Unable to load cohort family data.");
      }
    } catch {
      setErrorMsg("Network error loading cohort family.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadFamily();
    });
    return () => {
      active = false;
    };
  }, [loadFamily]);

  const handlePostCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (messageInput.trim().length < 3) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/community/family", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageInput.trim(),
          mood,
          track,
        }),
      });
      if (res.ok) {
        setMessageInput("");
        await loadFamily();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCheckin = async (id: string) => {
    const res = await fetch(`/api/community/family?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadFamily();
    }
  };

  const leadMentor = mentors[0];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-sky-300 text-[10px] font-black uppercase tracking-widest border border-white/10">
              <Users className="h-3 w-3" /> Learning Family & Cohort Circle
            </span>
            <h2 className="text-2xl font-extrabold font-heading tracking-tight">
              {track} Cohort
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Connect with your assigned senior mentor, track peer milestones, and post daily study check-ins.
            </p>
          </div>
          {leadMentor?.meetingLink && (
            <a
              href={leadMentor.meetingLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl bg-sky-500 hover:bg-sky-400 px-4 py-2.5 text-xs font-extrabold text-white shrink-0 transition-colors"
            >
              <Calendar className="h-4 w-4" />
              <span>Join Office Hours</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs font-semibold text-amber-600 dark:text-amber-400">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Assigned Senior Mentors */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-foreground font-heading flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-500" /> Approved Cohort Mentors ({mentors.length})
            </h3>
            {mentors.length === 0 ? (
              <p className="text-xs text-muted-foreground">No mentors assigned to your track yet.</p>
            ) : (
              <div className="space-y-3">
                {mentors.map((mentor) => (
                  <div key={mentor.id} className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-foreground">
                        {mentor.fullName || mentor.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center gap-1">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Verified
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                      {mentor.headline}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {mentor.company || mentor.companyOrUniversity || "QbitX Faculty"}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Cohort Peers */}
            <div className="pt-3 border-t border-border space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                Cohort Peers ({peers.length})
              </h4>
              <div className="space-y-2">
                {peers.map((peer) => (
                  <div key={peer.id} className="flex items-center justify-between text-xs py-1.5 border-b border-border/50 last:border-0">
                    <div>
                      <p className="font-bold text-foreground">{peer.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {peer.university || "Partner University"}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                      {peer.xp ?? 0} XP
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Study Check-Ins Feed */}
          <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 space-y-5">
            <h3 className="text-sm font-extrabold text-foreground font-heading flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-sky-500" /> Cohort Study Check-ins
            </h3>

            <form onSubmit={handlePostCheckin} className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Study mood"
                  value={mood}
                  onChange={(e) =>
                    setMood(e.target.value as "focused" | "energized" | "debugging" | "celebrating")
                  }
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-foreground"
                >
                  <option value="focused">Focused</option>
                  <option value="energized">Energized</option>
                  <option value="debugging">Debugging</option>
                  <option value="celebrating">Celebrating</option>
                </select>
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Share today's study milestone or blocker with your family..."
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
                <button
                  type="submit"
                  disabled={submitting || messageInput.trim().length < 3}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                >
                  {submitting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  <span>Check In</span>
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {checkins.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  No check-ins posted yet. Share your first milestone above!
                </p>
              ) : (
                checkins.map((item) => (
                  <div key={item.id} className="rounded-xl border border-border bg-background p-3.5 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-foreground">{item.userName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[10px] font-bold uppercase">
                          {item.mood}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{item.track}</span>
                      </div>
                      <p className="text-xs text-foreground/90 leading-relaxed">{item.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCheckin(item.id)}
                      aria-label="Delete check-in"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-muted transition-colors shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
