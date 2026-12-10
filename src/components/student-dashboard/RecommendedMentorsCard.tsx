"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Sparkles, Calendar, CheckCircle2, ArrowRight } from "lucide-react";

interface RecommendedMentorItem {
  mentorProfileId: string;
  userId: string;
  name: string;
  headline: string;
  companyOrUniversity?: string | null;
  expertise: string[];
  yearsOfExperience: number;
  rating?: string | null;
  matchScore: number;
  matchReasons: string[];
  openOfficeHoursCount: number;
}

export function RecommendedMentorsCard() {
  const [mentors, setMentors] = useState<RecommendedMentorItem[]>([]);
  const [targetRole, setTargetRole] = useState<string>("Your Target Track");
  const [loading, setLoading] = useState(true);
  const [requestedIds, setRequestedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    fetch("/api/mentors/recommended")
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json.success || !json.data) return;
        setMentors(json.data.recommendations || []);
        if (json.data.targetRoleTitle) setTargetRole(json.data.targetRoleTitle);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRequestMentorship = async (mentor: RecommendedMentorItem) => {
    try {
      const res = await fetch("/api/mentorship/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mentorId: mentor.userId,
          subject: `${targetRole} Guidance & Skill Review`,
          description: `Hi ${mentor.name}, QbitX matched us (${mentor.matchScore}% fit: ${mentor.matchReasons[0] || "Engineering alignment"}). I'd love to request a mentorship check-in.`,
        }),
      });
      if (res.ok) {
        setRequestedIds((prev) => ({ ...prev, [mentor.userId]: true }));
      }
    } catch {
      // Non-blocking error
    }
  };

  if (loading) {
    return <div className="h-44 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  if (mentors.length === 0) return null;

  return (
    <section
      aria-label="Recommended Mentors for Your Journey"
      className="rounded-3xl border border-border bg-card p-5 space-y-4 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2 font-heading">
            <Users className="h-5 w-5 text-indigo-500" />
            <span>Recommended Mentors for Your Journey</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Ranked by overlap with your <strong>{targetRole}</strong> goal, open skill gaps, and office hours.
          </p>
        </div>
        <Link
          href="/mentors"
          className="inline-flex items-center gap-1 text-xs font-bold text-sky-500 hover:underline self-start sm:self-auto"
        >
          <span>Browse All Mentors</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {mentors.slice(0, 3).map((m) => {
          const isRequested = Boolean(requestedIds[m.userId]);
          return (
            <div
              key={m.mentorProfileId}
              className="rounded-2xl border border-border bg-background/60 p-4 flex flex-col justify-between space-y-3 hover:border-indigo-500/40 transition-all"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold truncate">{m.name}</div>
                    <div className="text-[11px] text-muted-foreground line-clamp-1">
                      {m.headline}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[11px] font-black shrink-0">
                    <Sparkles className="h-3 w-3" />
                    <span>{m.matchScore}% Match</span>
                  </span>
                </div>

                <ul className="space-y-1 text-[11px] text-muted-foreground">
                  {m.matchReasons.slice(0, 2).map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {m.expertise.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-muted text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 text-sky-500" />
                  <span>{m.openOfficeHoursCount} open slot(s)</span>
                </span>
                <button
                  type="button"
                  disabled={isRequested}
                  onClick={() => void handleRequestMentorship(m)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-colors ${
                    isRequested
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-indigo-600 hover:bg-indigo-700 text-white"
                  }`}
                >
                  {isRequested ? "Requested ✓" : "Request Mentorship"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
