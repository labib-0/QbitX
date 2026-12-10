"use client";

import { useEffect, useState } from "react";
import { Award, Flame, Rocket, ShieldCheck, BookCheck, Lock, CheckCircle2 } from "lucide-react";

interface AchievementStats {
  completedLessonsCount?: number;
  xp?: number;
  activeProjectsCount?: number;
  completedCoursesCount?: number;
  level?: number;
}

export function AchievementsWidget() {
  const [stats, setStats] = useState<AchievementStats | null>(null);
  const [certsCount, setCertsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/student/dashboard"), fetch("/api/student/certificates")])
      .then(async ([dRes, cRes]) => {
        const dJson = await dRes.json();
        const cJson = await cRes.json();
        if (!active) return;
        if (dJson.success) setStats(dJson.data?.stats || {});
        if (cJson.success) setCertsCount(cJson.count || (cJson.data || []).length || 0);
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
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-36 rounded-3xl bg-muted/40 animate-pulse border border-border" />
        ))}
      </div>
    );
  }

  const completedLessons = stats?.completedLessonsCount || 0;
  const xp = stats?.xp || 0;
  const activeProjects = stats?.activeProjectsCount || 0;
  const completedCourses = stats?.completedCoursesCount || 0;

  const badges = [
    {
      id: "bdg-lessons",
      title: "Curriculum Explorer",
      description: "Complete at least 3 interactive coding or theory lessons.",
      icon: BookCheck,
      unlocked: completedLessons >= 3,
      progress: `${Math.min(3, completedLessons)} / 3 lessons`,
      xpReward: "+150 XP",
    },
    {
      id: "bdg-xp",
      title: "High-Velocity Learner",
      description: "Accumulate 500+ total platform experience points.",
      icon: Flame,
      unlocked: xp >= 500,
      progress: `${Math.min(500, xp)} / 500 XP`,
      xpReward: "Tier Badge",
    },
    {
      id: "bdg-proj",
      title: "Capstone Builder",
      description: "Enroll and build in at least 1 real-world engineering capstone.",
      icon: Rocket,
      unlocked: activeProjects >= 1,
      progress: `${Math.min(1, activeProjects)} / 1 project`,
      xpReward: "+300 XP",
    },
    {
      id: "bdg-cert",
      title: "Cryptographically Certified",
      description: "Earn a verifiable QbitX completion certificate.",
      icon: Award,
      unlocked: certsCount >= 1 || completedCourses >= 1,
      progress: `${certsCount} issued`,
      xpReward: "Public Credential",
    },
    {
      id: "bdg-master",
      title: "Senior Track Graduate",
      description: "Reach Level 3+ and complete 100% of at least one full course.",
      icon: ShieldCheck,
      unlocked: (stats?.level || 1) >= 3 || completedCourses >= 1,
      progress: `Level ${stats?.level || 1} • ${completedCourses} completed`,
      xpReward: "Honor Roll",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold flex items-center gap-2">
          <Award className="h-5 w-5 text-amber-500" />
          <span>Earned Badges &amp; Milestones</span>
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Dynamically unlocked from your verified course lessons, projects, XP, and certificates
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {badges.map((badge) => {
          const Icon = badge.icon;
          return (
            <div
              key={badge.id}
              className={`p-5 rounded-3xl border space-y-3 transition-all ${
                badge.unlocked
                  ? "bg-card border-emerald-500/30 shadow-sm"
                  : "bg-muted/30 border-border opacity-75"
              }`}
            >
              <div className="flex items-start justify-between">
                <div
                  className={`p-3 rounded-2xl ${
                    badge.unlocked
                      ? "bg-emerald-500/15 text-emerald-500"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    badge.unlocked
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {badge.unlocked ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Unlocked
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" /> Locked
                    </>
                  )}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-extrabold">{badge.title}</h3>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{badge.description}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border text-[11px] font-bold">
                <span className="text-muted-foreground">{badge.progress}</span>
                <span className="text-sky-500">{badge.xpReward}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
