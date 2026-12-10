"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Target, ShieldCheck, Award, CheckCircle2 } from "lucide-react";

interface VerifiedSkillItem {
  id: string;
  skillName: string;
  score: number;
  targetScore?: number;
  endorsedBy?: string | null;
  verificationStatus?: string | null;
  evidenceSummary?: string | null;
}

function getVerificationBadge(status?: string | null) {
  switch (status) {
    case "mentor_endorsed":
      return {
        label: "Mentor-Endorsed",
        className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        Icon: Award,
      };
    case "project_verified":
      return {
        label: "Project-Verified",
        className: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        Icon: ShieldCheck,
      };
    case "quiz_verified":
      return {
        label: "Quiz-Verified",
        className: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
        Icon: CheckCircle2,
      };
    default:
      return {
        label: "Self-Assessed",
        className: "bg-muted text-muted-foreground",
        Icon: Target,
      };
  }
}

export function SkillEngine() {
  const [skills, setSkills] = useState<VerifiedSkillItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/career")
      .then((res) => res.json())
      .then((json) => {
        if (active && json.success && Array.isArray(json.data?.skills)) {
          setSkills(json.data.skills);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="h-40 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  return (
    <div className="rounded-3xl bg-card border border-border p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          <Target className="h-4 w-4 text-sky-500" />
          <span>Verified Skill Engine</span>
        </div>
        <span className="text-[11px] font-bold text-sky-500">{skills.length} tracked</span>
      </div>

      {skills.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-4 space-y-2.5 text-xs text-muted-foreground">
          <p>Complete your Career Diagnostic or finish a coding lab to populate verified skills.</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/onboarding"
              className="inline-flex items-center px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold"
            >
              Take Career Diagnostic
            </Link>
            <Link
              href="/courses"
              className="inline-flex items-center px-3 py-1.5 rounded-xl border border-border hover:bg-muted font-bold text-foreground"
            >
              Browse Courses
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {skills.slice(0, 5).map((sk) => {
            const badge = getVerificationBadge(sk.verificationStatus);
            const BadgeIcon = badge.Icon;
            return (
              <div key={sk.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{sk.skillName}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badge.className}`}
                    >
                      <BadgeIcon className="h-3 w-3" />
                      <span>{badge.label}</span>
                    </span>
                  </span>
                  <span className="text-sky-500 shrink-0">{sk.score}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                    style={{ width: `${Math.min(100, sk.score)}%` }}
                  />
                </div>
                {sk.evidenceSummary && (
                  <p className="text-[10px] text-muted-foreground line-clamp-1">{sk.evidenceSummary}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
