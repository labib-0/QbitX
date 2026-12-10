"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GraduationCap, CheckCircle2, ArrowRight, Layers, Sparkles } from "lucide-react";

interface AcademicBridgeRow {
  subject: string;
  completed: boolean;
  industryBridge: string;
}

interface AcademicProfileState {
  university?: string | null;
  department?: string | null;
  academicYear?: string | null;
  gpa?: string | null;
  weeklyHours?: string | null;
  academicSubjects?: string[] | null;
}

export function AcademicEngine() {
  const [profile, setProfile] = useState<AcademicProfileState | null>(null);
  const [bridge, setBridge] = useState<AcademicBridgeRow[]>([]);
  const [targetRoleTitle, setTargetRoleTitle] = useState<string>("Full-Stack Software Engineer");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/student/dashboard").then((r) => r.json()).catch(() => null),
      fetch("/api/student/journey").then((r) => r.json()).catch(() => null),
    ])
      .then(([dashJson, journeyJson]) => {
        if (!active) return;
        if (dashJson?.success && dashJson.data?.profile) {
          setProfile(dashJson.data.profile);
        }
        if (journeyJson?.success && journeyJson.data) {
          setBridge(journeyJson.data.academicBridge || []);
          if (journeyJson.data.targetRole?.title) {
            setTargetRoleTitle(journeyJson.data.targetRole.title);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="h-44 rounded-3xl bg-muted/40 animate-pulse border border-border" />;
  }

  const mappedSubjects = profile?.academicSubjects || [];

  return (
    <div className="rounded-3xl border border-border bg-card p-5 space-y-4 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-foreground tracking-tight font-heading flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-purple-500" />
            <span>Academic-to-Industry Bridge</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            {profile?.university || "Bangladesh CS/SWE Cohort"} •{" "}
            {profile?.department || "Computer Science & Engineering"}
            {profile?.academicYear ? ` • ${profile.academicYear}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {profile?.gpa && (
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
              CGPA {profile.gpa}
            </span>
          )}
          <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 bg-purple-500/10 px-3 py-1 rounded-full border border-purple-500/20">
            {mappedSubjects.length} CS Courses Mapped
          </span>
        </div>
      </div>

      {bridge.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Map your completed university CS coursework directly to {targetRoleTitle} industry skills.
          </span>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold shrink-0"
          >
            <span>Map CS Coursework</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {bridge.map((item) => (
            <div
              key={item.subject}
              className={`rounded-2xl border p-4 space-y-2 ${
                item.completed
                  ? "border-emerald-500/30 bg-emerald-500/[0.04]"
                  : "border-border bg-background/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                  <span>{item.subject}</span>
                </span>
                {item.completed ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Completed</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                    <Sparkles className="h-3 w-3" />
                    <span>Core Focus</span>
                  </span>
                )}
              </div>

              <div className="flex items-start gap-1.5 text-[11px] text-muted-foreground leading-relaxed">
                <ArrowRight className="h-3.5 w-3.5 text-sky-500 shrink-0 mt-0.5" />
                <span>{item.industryBridge}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
