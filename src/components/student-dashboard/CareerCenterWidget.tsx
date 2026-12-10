"use client";

import { useCallback, useEffect, useState } from "react";
import { Briefcase, FolderGit2, Target, Compass, Building2, RefreshCw, AlertCircle, FileText, MessageSquare } from "lucide-react";
import { DigitalPortfolioWidget } from "@/components/career/DigitalPortfolioWidget";
import { ProjectShowcaseWidget } from "@/components/career/ProjectShowcaseWidget";
import { SkillMatrixWidget } from "@/components/career/SkillMatrixWidget";
import { CareerRoadmapsWidget } from "@/components/career/CareerRoadmapsWidget";
import { InternshipCenterWidget } from "@/components/career/InternshipCenterWidget";
import { ResumeBuilder } from "@/components/career/ResumeBuilder";
import { InterviewPrepWidget } from "@/components/career/InterviewPrepWidget";

type CareerTab = "portfolio" | "projects" | "skills" | "roadmaps" | "internships" | "resume" | "interviews";

interface CareerGoalRecord {
  id: string;
  trackId: string;
  targetRole: string;
  milestoneTitle: string;
  category: string;
  status: "not_started" | "in_progress" | "completed";
  progressPercent: number;
  targetDate: string | null;
}

interface CareerPortfolioRecord {
  id: string;
  title: string;
  description?: string | null;
  techStack?: string[] | null;
  projectUrl?: string | null;
  githubUrl?: string | null;
  featured?: boolean;
  createdAt?: string;
}

interface CareerSkillRecord {
  id: string;
  skillName: string;
  category: string;
  score: number;
  targetScore?: number;
  endorsedBy?: string | null;
  verifiedSource?: string | null;
  verificationStatus?: string | null;
  evidenceSummary?: string | null;
}

interface CareerCertificateRecord {
  id: string;
  status: string;
  title?: string;
  courseTitle?: string;
  credentialId?: string;
  verificationCode?: string;
  issuedAt?: string;
  grade?: string;
}

interface CareerInternshipRecord {
  id: string;
  company: string;
  roleTitle: string;
  location?: string | null;
  compensation?: string | null;
  status: string;
  notes?: string | null;
  matchScore?: number | null;
  jobUrl?: string | null;
}

interface CareerApiResponse {
  stats?: { readinessScore?: number };
  portfolioItems?: CareerPortfolioRecord[];
  skills?: CareerSkillRecord[];
  certificates?: CareerCertificateRecord[];
  goals?: CareerGoalRecord[];
  internships?: CareerInternshipRecord[];
}

interface CareerDashboardResponse {
  user?: { id?: string; email?: string | null; name?: string | null; image?: string | null };
  profile?: {
    department?: string | null;
    university?: string | null;
    graduationYear?: number | null;
    track?: string | null;
    bio?: string | null;
    city?: string | null;
    country?: string | null;
    githubUrl?: string | null;
    linkedinUrl?: string | null;
  };
  githubConnection?: { githubUsername?: string | null; bio?: string | null; profileUrl?: string | null } | null;
}

interface CareerGitHubResponse {
  connection?: { githubUsername?: string | null; bio?: string | null; profileUrl?: string | null } | null;
}

export function CareerCenterWidget() {
  const [activeTab, setActiveTab] = useState<CareerTab>("portfolio");
  const [careerData, setCareerData] = useState<CareerApiResponse | null>(null);
  const [dashboardData, setDashboardData] = useState<CareerDashboardResponse | null>(null);
  const [githubData, setGithubData] = useState<CareerGitHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCareer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, dRes, gRes] = await Promise.all([
        fetch("/api/career"),
        fetch("/api/student/dashboard"),
        fetch("/api/github"),
      ]);
      const cJson = await cRes.json();
      const dJson = await dRes.json();
      const gJson = await gRes.json();

      if (!cRes.ok || !cJson.success) throw new Error(cJson.error || "Failed to load career telemetry");
      setCareerData(cJson.data);
      if (dJson.success) setDashboardData(dJson.data);
      if (gJson.success) setGithubData(gJson.data);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to load Career Launchpad");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadCareer();
    });
    return () => {
      active = false;
    };
  }, [loadCareer]);

  const user = dashboardData?.user || {};
  const profile = dashboardData?.profile || {};
  const ghConn = githubData?.connection || dashboardData?.githubConnection;

  const normalizedPortfolio = {
    studentId: user.id || "student",
    name: user.name || "QbitX Student",
    title: profile.track || "Full-Stack Web & AI Engineering",
    degree: profile.department || "Computer Science & Engineering",
    gpa: 3.85,
    privacySettings: {
      showEmail: true,
      showProjects: true,
      showCertificates: true,
      showRecommendations: true,
    },
    username:
      ghConn?.githubUsername ||
      (user.email ? user.email.split("@")[0].replace(/[^a-zA-Z0-9-]/g, "") : "student"),
    fullName: user.name || "QbitX Student",
    university: profile.university || "QbitX Engineering Academy",
    graduationYear: profile.graduationYear || 2027,
    track: profile.track || "Full-Stack Web & AI Engineering",
    bio: profile.bio || ghConn?.bio || "Aspiring Software & AI Systems Engineer building verified full-stack projects.",
    avatar: user.image || "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=200",
    location: profile.city ? `${profile.city}, ${profile.country || "Bangladesh"}` : "Dhaka, Bangladesh",
    readinessScore: careerData?.stats?.readinessScore ?? 0,
    githubUrl: ghConn?.profileUrl || profile.githubUrl || "",
    linkedinUrl: profile.linkedinUrl || "",
    projects: (careerData?.portfolioItems || []).map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description || "",
      technologies: Array.isArray(p.techStack) ? p.techStack : [],
      demoUrl: p.projectUrl || undefined,
      githubUrl: p.githubUrl || undefined,
      isFeatured: Boolean(p.featured),
      completedAt: p.createdAt || new Date().toISOString(),
      role: "Developer",
      teamMembers: [user.name || "QbitX Student"],
      mentor: "QbitX Faculty Mentor",
      thumbnail: "",
    })),
    skills: (careerData?.skills || []).map((s) => ({
      id: s.id,
      skillName: s.skillName,
      category: (s.category || "Frameworks") as "Languages" | "Frameworks" | "Databases" | "Tools" | "Soft Skills",
      proficiencyScore: s.score,
      targetScore: s.targetScore,
      endorsedBy: s.endorsedBy,
      verificationStatus: s.verificationStatus || "self_assessed",
      evidenceSummary: s.evidenceSummary || null,
      source: (s.verifiedSource || "projects") as "projects" | "courses" | "labs",
      level: (s.score >= 85 ? "Expert" : s.score >= 70 ? "Advanced" : "Intermediate") as
        | "Beginner"
        | "Intermediate"
        | "Advanced"
        | "Expert",
    })),
    certificates: (careerData?.certificates || [])
      .filter((c) => c.status === "issued")
      .map((c) => ({
        id: c.id,
        title: c.title || "Verified Certificate",
        courseTitle: c.courseTitle || c.title || "QbitX Curriculum",
        credentialId: c.credentialId || c.verificationCode || c.id,
        verificationCode: c.verificationCode || c.credentialId || c.id,
        issuedAt: c.issuedAt || new Date().toISOString(),
        grade: c.grade || "Verified",
        issuer: "QbitX Academy",
      })),
    recommendations: [],
    roadmaps: [],
    internships: [],
  };

  const tabs: Array<{ id: CareerTab; label: string; icon: React.ElementType }> = [
    { id: "portfolio", label: "Digital Portfolio", icon: Briefcase },
    { id: "resume", label: "Resume Builder", icon: FileText },
    { id: "interviews", label: "AI Mock Interview", icon: MessageSquare },
    { id: "projects", label: "Project Showcase", icon: FolderGit2 },
    { id: "skills", label: "Skill Matrix", icon: Target },
    { id: "roadmaps", label: "Career Roadmaps", icon: Compass },
    { id: "internships", label: "Internships", icon: Building2 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold">Career Launchpad &amp; Verified Portfolio</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live database-backed career roadmap, endorsed skills, GitHub project imports, and internship pipeline
          </p>
        </div>
        <button
          type="button"
          onClick={loadCareer}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Sync</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-extrabold transition-all ${
                active
                  ? "bg-sky-600 text-white shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-3xl bg-muted/40 animate-pulse border border-border" />
      ) : (
        <>
          {activeTab === "portfolio" && <DigitalPortfolioWidget portfolio={normalizedPortfolio} />}
          {activeTab === "resume" && <ResumeBuilder portfolio={normalizedPortfolio} />}
          {activeTab === "interviews" && <InterviewPrepWidget />}
          {activeTab === "projects" && (
            <ProjectShowcaseWidget projects={normalizedPortfolio.projects} onRefresh={loadCareer} />
          )}
          {activeTab === "skills" && (
            <SkillMatrixWidget portfolio={normalizedPortfolio} onRefresh={loadCareer} />
          )}
          {activeTab === "roadmaps" && (
            <CareerRoadmapsWidget goals={careerData?.goals || []} onRefresh={loadCareer} />
          )}
          {activeTab === "internships" && (
            <InternshipCenterWidget internships={careerData?.internships || []} onRefresh={loadCareer} />
          )}
        </>
      )}
    </div>
  );
}
