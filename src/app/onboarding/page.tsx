"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Stepper } from "@/components/auth/Stepper";
import { useAuth } from "@/context/authContext";
import {
  Sparkles,
  Check,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Rocket,
  GraduationCap,
  Target,
  BrainCircuit,
} from "lucide-react";

interface RoleBlueprintOption {
  slug: string;
  title: string;
  description: string;
  trackSlug: string;
}

interface DiagnosticQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  skillTag: string;
}

interface DiagnosticResultSummary {
  diagnosticScore: number;
  correctCount: number;
  totalQuestions: number;
  blueprintTitle: string;
  readinessScore: number;
  skillGaps: Array<{
    skillName: string;
    currentScore: number;
    targetScore: number;
    gap: number;
  }>;
}

const DEFAULT_BLUEPRINT_OPTIONS: RoleBlueprintOption[] = [
  {
    slug: "fullstack-engineer",
    title: "Full-Stack Software Engineer",
    description: "Next.js 16 App Router, TypeScript, Drizzle ORM, PostgreSQL, and production REST/SSE APIs.",
    trackSlug: "web-ai-engineering",
  },
  {
    slug: "backend-systems-engineer",
    title: "Backend Systems Engineer",
    description: "High-concurrency microservices, distributed KV caching, idempotent payment ledgers, and DB tuning.",
    trackSlug: "cloud-systems",
  },
  {
    slug: "ai-ml-engineer",
    title: "AI & ML Engineer",
    description: "Multi-provider LLM workflows, Bengali NLP, semantic RAG retrieval, and structured AI evaluation.",
    trackSlug: "web-ai-engineering",
  },
  {
    slug: "frontend-engineer",
    title: "Frontend Engineer",
    description: "Accessible React 19 interfaces, real-time SSE streams, state architecture, and UX engineering.",
    trackSlug: "web-ai-engineering",
  },
  {
    slug: "devops-cloud-engineer",
    title: "DevOps & Cloud Engineer",
    description: "Docker Compose, GitHub Actions PostgreSQL CI parity, cron workers, and production observability.",
    trackSlug: "cloud-systems",
  },
];

const DEFAULT_ACADEMIC_SUBJECTS = [
  "Data Structures & Algorithms",
  "Object-Oriented Programming",
  "Database Management Systems (DBMS)",
  "Operating Systems",
  "Computer Networks",
  "Software Engineering",
  "Linear Algebra & Probability",
  "Artificial Intelligence",
];

const DEFAULT_SKILLS = [
  "TypeScript & Next.js",
  "Python",
  "PostgreSQL & SQL",
  "Data Structures",
  "Docker & Linux",
  "LLM / RAG Prompting",
];

export default function OnboardingPage() {
  const [step, setStep] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [blueprints, setBlueprints] = useState<RoleBlueprintOption[]>(DEFAULT_BLUEPRINT_OPTIONS);
  const [academicSubjectsCatalog, setAcademicSubjectsCatalog] = useState<string[]>(
    DEFAULT_ACADEMIC_SUBJECTS
  );
  const [questions, setQuestions] = useState<DiagnosticQuestion[]>([]);
  const [diagnosticAnswers, setDiagnosticAnswers] = useState<Record<string, number>>({});
  const [resultSummary, setResultSummary] = useState<DiagnosticResultSummary | null>(null);

  const { user, updateUser } = useAuth();
  const router = useRouter();

  const [formState, setFormState] = useState({
    university: user?.university || "Notre Dame University Bangladesh (NDUB)",
    department: user?.department || "Computer Science & Engineering",
    academicYear: "3rd Year",
    experienceLevel: "intermediate",
    academicSubjects: ["Data Structures & Algorithms", "Database Management Systems (DBMS)"],
    targetRoleSlug: "fullstack-engineer",
    weeklyHours: "10",
    selectedSkills: ["TypeScript & Next.js", "PostgreSQL & SQL"],
  });

  useEffect(() => {
    let active = true;
    fetch(`/api/student/onboarding?roleSlug=${encodeURIComponent(formState.targetRoleSlug)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json.success) return;
        if (Array.isArray(json.blueprints) && json.blueprints.length > 0) {
          setBlueprints(json.blueprints);
        }
        if (Array.isArray(json.academicSubjectsCatalog) && json.academicSubjectsCatalog.length > 0) {
          setAcademicSubjectsCatalog(json.academicSubjectsCatalog);
        }
        if (Array.isArray(json.diagnosticQuestions)) {
          setQuestions(json.diagnosticQuestions);
        }
        if (json.data) {
          setFormState((prev) => ({
            ...prev,
            university: json.data.university || prev.university,
            department: json.data.department || prev.department,
            academicYear: json.data.academicYear || prev.academicYear,
            experienceLevel: json.data.experienceLevel || prev.experienceLevel,
            weeklyHours: json.data.weeklyHours || prev.weeklyHours,
            academicSubjects:
              Array.isArray(json.data.academicSubjects) && json.data.academicSubjects.length > 0
                ? json.data.academicSubjects
                : prev.academicSubjects,
            selectedSkills:
              Array.isArray(json.data.selectedSkills) && json.data.selectedSkills.length > 0
                ? json.data.selectedSkills
                : prev.selectedSkills,
          }));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [formState.targetRoleSlug]);

  const stepTitles = [
    "Academic Background",
    "Target Industry Role",
    "Quick Skill Diagnostic",
    "Roadmap Generated",
  ];

  const toggleAcademicSubject = (subject: string) => {
    setFormState((prev) => ({
      ...prev,
      academicSubjects: prev.academicSubjects.includes(subject)
        ? prev.academicSubjects.filter((s) => s !== subject)
        : [...prev.academicSubjects, subject],
    }));
  };

  const toggleSkill = (skill: string) => {
    setFormState((prev) => ({
      ...prev,
      selectedSkills: prev.selectedSkills.includes(skill)
        ? prev.selectedSkills.filter((s) => s !== skill)
        : [...prev.selectedSkills, skill],
    }));
  };

  const handleSubmitDiagnostic = async () => {
    setLoading(true);
    try {
      const selectedBlueprint =
        blueprints.find((b) => b.slug === formState.targetRoleSlug) || blueprints[0];

      if (user) {
        const res = await fetch("/api/student/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            university: formState.university,
            department: formState.department,
            academicYear: formState.academicYear,
            experienceLevel: formState.experienceLevel,
            track: selectedBlueprint?.title || "Full-Stack Software Engineer",
            targetRoleSlug: formState.targetRoleSlug,
            academicSubjects: formState.academicSubjects,
            diagnosticAnswers,
            selectedSkills: formState.selectedSkills,
            careerInterests: [selectedBlueprint?.title || "Software Engineer"],
            weeklyHours: formState.weeklyHours,
          }),
        });
        const json = await res.json();
        if (json.success && json.data) {
          setResultSummary(json.data);
          updateUser({ onboardingCompleted: true });
          setStep(4);
          return;
        }
      }
      router.push("/student/dashboard");
    } catch {
      router.push("/student/dashboard");
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    if (step === 1 || step === 2) {
      setStep(step + 1);
    } else if (step === 3) {
      handleSubmitDiagnostic();
    } else {
      router.push("/student/dashboard");
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-sky-500 selection:text-slate-950">
      <header className="w-full border-b border-slate-800/60 bg-slate-950/80 backdrop-blur-xl px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 font-extrabold text-white text-base shadow-lg shadow-sky-500/20">
            Q
          </div>
          <span className="text-lg font-black text-white">
            Qbit<span className="text-sky-400">X</span>
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <span>Career Diagnostic &amp; Roadmap Engine</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 flex-1 flex flex-col justify-center">
        <div className="rounded-2xl glass-panel p-6 sm:p-10 border border-slate-800 shadow-2xl space-y-8">
          <Stepper currentStep={step} totalSteps={4} stepTitles={stepTitles} />

          {step === 1 && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
                  <GraduationCap className="h-6 w-6 text-sky-400" />
                  <span>Academic Foundation &amp; CS Courses</span>
                </h1>
                <p className="text-xs text-slate-400">
                  We map your completed university subjects directly to industry engineering skills.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-300">University</label>
                  <input
                    type="text"
                    value={formState.university}
                    onChange={(e) => setFormState({ ...formState, university: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-300">Department</label>
                  <input
                    type="text"
                    value={formState.department}
                    onChange={(e) => setFormState({ ...formState, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  CS / SWE Subjects Already Completed or Currently Studying
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {academicSubjectsCatalog.map((subject) => {
                    const selected = formState.academicSubjects.includes(subject);
                    return (
                      <button
                        type="button"
                        key={subject}
                        onClick={() => toggleAcademicSubject(subject)}
                        className={`p-3 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-all ${
                          selected
                            ? "border-sky-500 bg-sky-500/15 text-white"
                            : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        <span>{subject}</span>
                        {selected && <Check className="h-4 w-4 text-sky-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
                  <Target className="h-6 w-6 text-sky-400" />
                  <span>Choose Your Target Industry Role</span>
                </h1>
                <p className="text-xs text-slate-400">
                  Select a structured QbitX Career Blueprint and weekly commitment.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {blueprints.map((bp) => {
                  const selected = formState.targetRoleSlug === bp.slug;
                  return (
                    <button
                      type="button"
                      key={bp.slug}
                      onClick={() => setFormState({ ...formState, targetRoleSlug: bp.slug })}
                      className={`p-4 rounded-xl border text-left space-y-1.5 transition-all ${
                        selected
                          ? "border-sky-500 bg-sky-500/15 text-white shadow-lg shadow-sky-500/10"
                          : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">{bp.title}</span>
                        {selected && <CheckCircle2 className="h-4 w-4 text-sky-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{bp.description}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">Experience Level</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["beginner", "intermediate", "advanced"] as const).map((lvl) => (
                      <button
                        type="button"
                        key={lvl}
                        onClick={() => setFormState({ ...formState, experienceLevel: lvl })}
                        className={`py-2 rounded-xl border text-xs font-bold capitalize ${
                          formState.experienceLevel === lvl
                            ? "border-sky-500 bg-sky-500/15 text-white"
                            : "border-slate-800 bg-slate-900 text-slate-400"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">Weekly Commitment</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(["5", "10", "20", "30"] as const).map((hrs) => (
                      <button
                        type="button"
                        key={hrs}
                        onClick={() => setFormState({ ...formState, weeklyHours: hrs })}
                        className={`py-2 rounded-xl border text-xs font-bold ${
                          formState.weeklyHours === hrs
                            ? "border-sky-500 bg-sky-500/15 text-white"
                            : "border-slate-800 bg-slate-900 text-slate-400"
                        }`}
                      >
                        {hrs}h/wk
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
                  <BrainCircuit className="h-6 w-6 text-sky-400" />
                  <span>Quick Role Skill Diagnostic</span>
                </h1>
                <p className="text-xs text-slate-400">
                  Answer these baseline questions to calibrate your starting Industry Readiness Score.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {DEFAULT_SKILLS.map((sk) => {
                  const selected = formState.selectedSkills.includes(sk);
                  return (
                    <button
                      type="button"
                      key={sk}
                      onClick={() => toggleSkill(sk)}
                      className={`px-3 py-1.5 rounded-full border text-[11px] font-bold transition-all ${
                        selected
                          ? "border-sky-500 bg-sky-500/20 text-sky-300"
                          : "border-slate-800 bg-slate-900 text-slate-400"
                      }`}
                    >
                      {sk}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4">
                {questions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-white">
                      {qIdx + 1}. {q.question}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const chosen = diagnosticAnswers[q.id] === optIdx;
                        return (
                          <button
                            type="button"
                            key={opt}
                            onClick={() =>
                              setDiagnosticAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`p-2.5 rounded-lg border text-left text-[11px] transition-all ${
                              chosen
                                ? "border-sky-500 bg-sky-500/20 text-white font-bold"
                                : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 4 && resultSummary && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="p-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                    Roadmap Personalized
                  </span>
                  <span className="text-2xl font-black text-white">
                    {resultSummary.readinessScore}% Ready
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-white">
                  {resultSummary.blueprintTitle}
                </h2>
                <p className="text-xs text-slate-300">
                  Diagnostic score: {resultSummary.diagnosticScore}% ({resultSummary.correctCount}/
                  {resultSummary.totalQuestions} correct). We created your tailored milestones and enrolled you in the primary skill-gap course.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Priority Skill Gaps Identified
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {resultSummary.skillGaps.map((g) => (
                    <div
                      key={g.skillName}
                      className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/70 space-y-1"
                    >
                      <div className="text-xs font-bold text-white">{g.skillName}</div>
                      <div className="text-[11px] text-amber-400 font-semibold">
                        {g.currentScore}% / {g.targetScore}% target
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            {step > 1 && step < 4 ? (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={handleNext}
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-extrabold shadow-lg shadow-sky-500/20 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Generating Roadmap...</span>
                </>
              ) : step === 3 ? (
                <>
                  <span>Generate My Career Roadmap</span>
                  <Rocket className="h-4 w-4" />
                </>
              ) : step === 4 ? (
                <>
                  <span>Enter Student Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
