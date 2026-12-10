"use client";

import { useEffect, useState } from "react";
import { Target, ShieldCheck } from "lucide-react";

interface VerifiedSkillItem {
  id: string;
  skillName: string;
  score: number;
  endorsedBy?: string | null;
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
        <p className="text-xs text-muted-foreground">
          Complete lessons, assessments, or add skills in Career Center to populate your verified skill matrix.
        </p>
      ) : (
        <div className="space-y-3">
          {skills.slice(0, 5).map((sk) => (
            <div key={sk.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5">
                  <span>{sk.skillName}</span>
                  {sk.endorsedBy && <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />}
                </span>
                <span className="text-sky-500">{sk.score}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                  style={{ width: `${Math.min(100, sk.score)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
