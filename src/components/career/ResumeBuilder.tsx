"use client";

import { useState, useEffect, useCallback } from "react";
import { StudentPortfolio } from "@/types/career";
import {
  FileText,
  Printer,
  CheckCircle2,
  Sparkles,
  Download,
  Save,
  Plus,
  Trash2,
  RefreshCw,
} from "lucide-react";

type ResumeTemplateId = "software_engineer" | "ats" | "modern" | "academic" | "internship";

interface ExperienceEntry {
  id: string;
  role: string;
  company: string;
  period: string;
  highlights: string;
}

interface EducationEntry {
  id: string;
  degree: string;
  institution: string;
  period: string;
  gpa?: string;
}

interface HydratedResumeData {
  user: { id: string; name: string; email: string };
  resume: {
    template: ResumeTemplateId;
    headline: string;
    summary: string;
    experienceJson: ExperienceEntry[];
    educationJson: EducationEntry[];
  };
  skills: Array<{ id: string; skillName: string; score: number; verificationStatus?: string | null }>;
  certificates: Array<{ id: string; title: string; grade: string; verificationCode: string }>;
  portfolioItems: Array<{ id: string; title: string; description: string | null; techStack: string[] }>;
  enrollments: Array<{ courseId: string; title: string; status: string; progressPercent: number }>;
  githubUsername: string | null;
  teamContributions?: Array<{ teamName: string; projectTitle: string; role: string }>;
  verifiedMilestonesCount?: number;
}

type PortfolioInput = StudentPortfolio & {
  fullName?: string;
  username?: string;
  track?: string;
  certificates?: Array<{ id: string; title: string; verificationCode: string }>;
};

export function ResumeBuilder({ portfolio }: { portfolio?: PortfolioInput }) {
  const [template, setTemplate] = useState<ResumeTemplateId>("software_engineer");
  const [headline, setHeadline] = useState(
    portfolio?.track || portfolio?.title || "Full-Stack Software Engineer"
  );
  const [summary, setSummary] = useState(portfolio?.bio || "");
  const [experience, setExperience] = useState<ExperienceEntry[]>([]);
  const [education, setEducation] = useState<EducationEntry[]>([]);
  const [hydrated, setHydrated] = useState<HydratedResumeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const loadResume = useCallback(async () => {
    try {
      const res = await fetch("/api/career/resume", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const d = json.data as HydratedResumeData;
        setHydrated(d);
        setTemplate((d.resume.template as ResumeTemplateId) || "software_engineer");
        setHeadline(
          d.resume.headline || portfolio?.track || portfolio?.title || "Full-Stack Software Engineer"
        );
        setSummary(d.resume.summary || portfolio?.bio || "");
        setExperience(Array.isArray(d.resume.experienceJson) ? d.resume.experienceJson : []);
        setEducation(Array.isArray(d.resume.educationJson) ? d.resume.educationJson : []);
      }
    } finally {
      setLoading(false);
    }
  }, [portfolio?.bio, portfolio?.title, portfolio?.track]);

  useEffect(() => {
    void loadResume();
  }, [loadResume]);

  const handleSaveResume = async () => {
    setSaving(true);
    setStatusMessage("");
    try {
      const res = await fetch("/api/career/resume", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template,
          headline,
          summary,
          experienceJson: experience.filter((e) => e.role.trim() && e.company.trim()),
          educationJson: education.filter((ed) => ed.degree.trim() && ed.institution.trim()),
        }),
      });
      if (res.ok) {
        setStatusMessage("Resume profile saved to database.");
        setTimeout(() => setStatusMessage(""), 2500);
      } else {
        setStatusMessage("Failed to save resume profile.");
      }
    } finally {
      setSaving(false);
    }
  };

  const addExperience = () => {
    setExperience((prev) => [
      ...prev,
      {
        id: `exp-${Date.now()}`,
        role: "Software Engineering Intern",
        company: "QbitX Capstone Lab",
        period: "2026 - Present",
        highlights: "Built Next.js + PostgreSQL modules with Drizzle ORM and Vitest tests.",
      },
    ]);
  };

  const fullName = hydrated?.user.name || portfolio?.fullName || portfolio?.name || "QbitX Student";
  const email = hydrated?.user.email || `${portfolio?.username || "student"}@qbitx.com`;
  const skillNames =
    hydrated?.skills && hydrated.skills.length > 0
      ? hydrated.skills.map((s) => {
          const badge =
            s.verificationStatus === "mentor_endorsed"
              ? " [Mentor-Endorsed]"
              : s.verificationStatus === "project_verified"
              ? " [Project-Verified]"
              : s.verificationStatus === "quiz_verified"
              ? " [Quiz-Verified]"
              : "";
          return `${s.skillName} (${s.score}%${badge})`;
        })
      : portfolio?.skills.map((s) => `${s.skillName} (${s.proficiencyScore}%)`) || [];
  const projects =
    hydrated?.portfolioItems && hydrated.portfolioItems.length > 0
      ? [
          ...hydrated.portfolioItems,
          ...(hydrated.teamContributions || []).map((tc, i) => ({
            id: `team-contrib-${i}`,
            title: `${tc.projectTitle} (${tc.role} — ${tc.teamName})`,
            description: `Collaborative team capstone deliverable (${tc.teamName}).`,
            techStack: ["Team Collaboration", "Peer Review"],
          })),
        ]
      : (portfolio?.projects || []).map((p) => ({
          id: p.id,
          title: p.title,
          description: p.description,
          techStack: p.technologies,
        }));
  const certificates =
    hydrated?.certificates && hydrated.certificates.length > 0
      ? hydrated.certificates
      : (portfolio?.certificates || []).map(
          (c: { id: string; title: string; verificationCode: string }) => ({
            id: c.id,
            title: c.title,
            grade: "Verified",
            verificationCode: c.verificationCode,
          })
        );

  if (loading) {
    return <div className="h-72 rounded-3xl border border-border bg-card animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="print:hidden bg-card rounded-3xl border border-border p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <h3 className="text-lg font-extrabold text-foreground font-heading flex items-center gap-2">
              <FileText className="h-5 w-5 text-sky-500" /> Interactive ATS &amp; LaTeX Resume Builder
            </h3>
            <p className="text-xs text-muted-foreground">
              Hydrated from your live courses, issued certificates, verified skills, and imported GitHub projects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveResume()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl border border-border bg-muted/50 hover:bg-muted text-foreground text-xs font-extrabold flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>

            <a
              href="/api/portfolio/cv/latex"
              download
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export .tex</span>
            </a>
          </div>
        </div>

        {statusMessage && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {statusMessage}
          </div>
        )}

        {/* Template Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(
            [
              { id: "software_engineer", label: "Software Eng" },
              { id: "ats", label: "ATS Standard" },
              { id: "modern", label: "Modern Clean" },
              { id: "academic", label: "Academic CV" },
              { id: "internship", label: "Internship" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTemplate(t.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                template === t.id
                  ? "bg-sky-500/10 border-sky-500/40 text-sky-600 dark:text-sky-400"
                  : "bg-background border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Inline Editors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-muted-foreground">Target Headline</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-muted-foreground">GitHub Handle</label>
            <input
              type="text"
              readOnly
              value={hydrated?.githubUsername ? `@${hydrated.githubUsername}` : "Not connected yet"}
              className="w-full rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-muted-foreground">Professional Summary</label>
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground"
          />
        </div>

        {/* Experience Editor */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-foreground">Experience Highlights ({experience.length})</span>
            <button
              type="button"
              onClick={addExperience}
              className="inline-flex items-center gap-1 rounded-lg bg-muted hover:bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-600 dark:text-sky-400"
            >
              <Plus className="h-3.5 w-3.5" /> Add Role
            </button>
          </div>
          {experience.map((exp, idx) => (
            <div key={exp.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-border bg-background p-3">
              <input
                type="text"
                value={exp.role}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...exp, role: e.target.value };
                  setExperience(next);
                }}
                placeholder="Role"
                className="sm:col-span-4 rounded-lg border border-border px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={exp.company}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...exp, company: e.target.value };
                  setExperience(next);
                }}
                placeholder="Company"
                className="sm:col-span-4 rounded-lg border border-border px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={exp.period}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...exp, period: e.target.value };
                  setExperience(next);
                }}
                placeholder="Period"
                className="sm:col-span-3 rounded-lg border border-border px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                aria-label="Remove experience"
                onClick={() => setExperience((prev) => prev.filter((item) => item.id !== exp.id))}
                className="sm:col-span-1 flex items-center justify-center rounded-lg text-muted-foreground hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <input
                type="text"
                value={exp.highlights}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...exp, highlights: e.target.value };
                  setExperience(next);
                }}
                placeholder="Impact & technical highlights"
                className="sm:col-span-12 rounded-lg border border-border px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Live Print-Ready Document Preview */}
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-2xl p-8 sm:p-10 space-y-6 font-sans text-xs max-w-4xl mx-auto">
        <div
          className={`pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2 ${
            template === "modern" ? "border-b-4 border-sky-600" : "border-b-2 border-slate-900"
          }`}
        >
          <div>
            <h1 className="text-2xl font-black text-slate-950 uppercase tracking-tight">{fullName}</h1>
            <p className="text-sm font-bold text-slate-700 mt-0.5">{headline}</p>
          </div>
          <div className="text-right text-[11px] text-slate-600 space-y-0.5">
            <div className="font-semibold">{email}</div>
            {hydrated?.githubUsername && <div>github.com/{hydrated.githubUsername}</div>}
          </div>
        </div>

        <div className="space-y-1">
          <h4 className="font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-0.5 text-[11px]">
            Professional Summary
          </h4>
          <p className="text-slate-700 leading-relaxed">{summary}</p>
        </div>

        <div className="space-y-1.5">
          <h4 className="font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-0.5 text-[11px]">
            Verified Technical Skills
          </h4>
          <p className="text-slate-700 leading-relaxed">
            {skillNames.length > 0 ? skillNames.join(" • ") : "TypeScript • Next.js • PostgreSQL • Algorithms"}
          </p>
        </div>

        {experience.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-0.5 text-[11px]">
              Engineering Experience
            </h4>
            {experience.map((exp) => (
              <div key={exp.id} className="space-y-0.5">
                <div className="flex items-center justify-between font-bold text-slate-950">
                  <span>
                    {exp.role} — {exp.company}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">{exp.period}</span>
                </div>
                <p className="text-slate-700 leading-relaxed">• {exp.highlights}</p>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <h4 className="font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-0.5 text-[11px]">
            Verified Software Projects
          </h4>
          {projects.length === 0 ? (
            <p className="text-slate-600">Import GitHub repositories or complete capstone projects to feature them here.</p>
          ) : (
            projects.map((proj) => (
              <div key={proj.id} className="space-y-0.5">
                <div className="flex items-center justify-between font-bold text-slate-950">
                  <span>{proj.title}</span>
                  <span className="text-[10px] font-medium text-slate-600">
                    {(proj.techStack || []).slice(0, 4).join(", ")}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">• {proj.description || "Verified capstone deliverable."}</p>
              </div>
            ))
          )}
        </div>

        <div className="space-y-1.5">
          <h4 className="font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-0.5 text-[11px]">
            Education &amp; Credentials
          </h4>
          {education.map((edu) => (
            <div key={edu.id} className="flex items-center justify-between text-slate-800">
              <span>
                <strong>{edu.institution}</strong> — {edu.degree}
              </span>
              <span className="text-[11px] text-slate-600">{edu.period}</span>
            </div>
          ))}
          <ul className="space-y-1 text-slate-700 pt-1">
            {certificates.map(
              (cert: { id: string; title: string; grade: string; verificationCode: string }) => (
                <li key={cert.id} className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" /> {cert.title} ({cert.grade})
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {cert.verificationCode}
                  </span>
                </li>
              )
            )}
          </ul>
        </div>
      </div>

      <div className="print:hidden rounded-2xl bg-sky-500/10 border border-sky-500/20 p-4 text-xs flex items-center gap-3 text-sky-600 dark:text-sky-400">
        <Sparkles className="h-5 w-5 shrink-0" />
        <p className="font-medium leading-relaxed">
          All projects, certificates, and skills on this resume link back to your verifiable QbitX portfolio and certificate registry.
        </p>
      </div>
    </div>
  );
}
