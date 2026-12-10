"use client";

import { useState } from "react";
import { Target, Plus, ShieldCheck, Award, CheckCircle2 } from "lucide-react";

interface SkillMatrixItem {
  id?: string;
  skillName: string;
  category: string;
  source: string;
  proficiencyScore: number;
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

interface SkillMatrixWidgetProps {
  portfolio: { skills?: SkillMatrixItem[] } | null;
  onRefresh?: () => Promise<void> | void;
}

export function SkillMatrixWidget({ portfolio, onRefresh }: SkillMatrixWidgetProps) {
  const skills = portfolio?.skills || [];
  const [skillName, setSkillName] = useState("");
  const [category] = useState("Full-Stack");
  const [score, setScore] = useState(80);
  const [saving, setSaving] = useState(false);

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim()) return;
    setSaving(true);
    try {
      await fetch("/api/career", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "skill",
          skillName: skillName.trim(),
          category,
          score: Number(score),
          targetScore: 95,
        }),
      });
      setSkillName("");
      await onRefresh?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAddSkill} className="p-4 rounded-3xl bg-card border border-border grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          type="text"
          required
          value={skillName}
          onChange={(e) => setSkillName(e.target.value)}
          placeholder="Skill Name (e.g. Redis Caching)"
          className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-medium sm:col-span-2"
        />
        <input
          type="number"
          min={10}
          max={100}
          value={score}
          onChange={(e) => setScore(Number(e.target.value))}
          className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-bold"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{saving ? "Saving..." : "Track Skill"}</span>
        </button>
      </form>

      {skills.length === 0 ? (
        <div className="p-8 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No skill assessments recorded yet. Add your core skills above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {skills.map((sk, idx) => (
            <div key={sk.id || idx} className="p-4 rounded-3xl bg-card border border-border space-y-2.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Target className="h-4 w-4 text-sky-500 shrink-0" />
                    <span className="text-sm font-extrabold">{sk.skillName}</span>
                    {(() => {
                      const badge = getVerificationBadge(sk.verificationStatus);
                      const BadgeIcon = badge.Icon;
                      return (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.className}`}
                        >
                          <BadgeIcon className="h-3 w-3" />
                          <span>{badge.label}</span>
                        </span>
                      );
                    })()}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {sk.category} • {sk.source}
                  </div>
                </div>
                <span className="text-sm font-extrabold text-sky-500">{sk.proficiencyScore}%</span>
              </div>

              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                  style={{ width: `${Math.min(100, sk.proficiencyScore || 0)}%` }}
                />
              </div>

              {sk.evidenceSummary && (
                <p className="text-[11px] text-muted-foreground leading-relaxed">{sk.evidenceSummary}</p>
              )}

              {sk.endorsedBy && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Endorsed by {sk.endorsedBy}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
