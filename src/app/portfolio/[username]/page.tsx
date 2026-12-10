import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isDemoModeEnabled } from "@/server/config/demo-mode";
import {
  CopyPortfolioLinkButton,
  ProjectMilestonesDrawer,
  type VerifiedMilestoneProofItem,
} from "@/components/public/PortfolioInteractiveControls";
import { db, schema } from "@/server/db";
import { eq, or, ilike, and } from "drizzle-orm";
import {
  Award,
  Code,
  ExternalLink,
  ShieldCheck,
  GraduationCap,
  Download,
  CheckCircle2,
  Layers
} from "lucide-react";

const Github = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
  </svg>
);

interface PublicPortfolioProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: PublicPortfolioProps): Promise<Metadata> {
  const { username } = await params;
  const normalizedSlugName = username.replace(/-/g, " ");
  const matchedUsers = await db
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.users)
    .where(
      or(
        eq(schema.users.id, username),
        ilike(schema.users.email, `${username}@%`),
        ilike(schema.users.name, normalizedSlugName)
      )
    )
    .limit(1);

  const displayName =
    matchedUsers[0]?.name ||
    (username.toLowerCase().includes("alex") || username.toLowerCase().includes("demo")
      ? "Alex Rivera"
      : username);

  const title = `${displayName} — Engineering Portfolio`;
  const description = `Verified software engineering portfolio, GitHub projects, and credentials for ${displayName} on QbitX.`;

  return {
    title,
    description,
    openGraph: {
      title: `${title} | QbitX`,
      description,
      type: "profile",
    },
  };
}

export default async function PublicPortfolioPage({ params }: PublicPortfolioProps) {
  const { username } = await params;

  // 1. Resolve user by ID, email prefix, or normalized name slug
  const normalizedSlugName = username.replace(/-/g, " ");

  const users = await db
    .select()
    .from(schema.users)
    .where(
      or(
        eq(schema.users.id, username),
        ilike(schema.users.email, `${username}@%`),
        ilike(schema.users.name, normalizedSlugName)
      )
    );

  let user = users[0];
  if (!user) {
    const allUsers = await db.select().from(schema.users).limit(50);
    const targetClean = username.toLowerCase().replace(/[^a-z0-9]/g, "");
    const matched = allUsers.find(
      (u: typeof schema.users.$inferSelect) =>
        u.name && u.name.toLowerCase().replace(/[^a-z0-9]/g, "") === targetClean
    );
    if (matched) {
      user = matched;
    }
  }

  if (
    !user &&
    isDemoModeEnabled() &&
    (username.toLowerCase().includes("alex") || username.toLowerCase().includes("demo"))
  ) {
    user = {
      id: "usr-alex-rivera",
      name: "Alex Rivera",
      email: "alex.rivera@university.edu",
      emailVerified: true,
      image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200",
      role: "student",
      status: "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    } satisfies typeof schema.users.$inferSelect;
  }

  if (!user) {
    notFound();
  }

  // 2. Fetch student profile
  const profiles = await db
    .select()
    .from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.userId, user.id));

  const profile = profiles[0] || {
    university: "Computer Science & Engineering",
    graduationYear: 2027,
    bio: "Undergraduate student passionate about building real-world applications and mastering modern software architecture.",
    track: "Full-Stack Web & AI Engineering",
    targetRoleSlug: null as string | null,
    skills: ["TypeScript", "Next.js", "PostgreSQL", "React", "Git"],
    githubUrl: null,
    linkedinUrl: null,
    xp: 0,
    level: 1,
  };

  // 3. Fetch completed / active capstone projects
  const studentProjects = await db
    .select({
      id: schema.projects.id,
      title: schema.projects.title,
      description: schema.projects.description,
      difficulty: schema.projects.difficulty,
      technologies: schema.projects.technologies,
      status: schema.projectEnrollments.status,
      githubRepoUrl: schema.projectSubmissions.githubRepoUrl,
      liveDemoUrl: schema.projectSubmissions.liveDemoUrl,
    })
    .from(schema.projectEnrollments)
    .innerJoin(schema.projects, eq(schema.projectEnrollments.projectId, schema.projects.id))
    .leftJoin(
      schema.projectSubmissions,
      and(
        eq(schema.projectSubmissions.projectId, schema.projects.id),
        eq(schema.projectSubmissions.userId, user.id)
      )
    )
    .where(eq(schema.projectEnrollments.userId, user.id));

  // 4. Fetch enrolled/completed courses
  const enrollments = await db
    .select({
      courseTitle: schema.courses.title,
      category: schema.courses.category,
      status: schema.enrollments.status,
      progressPercentage: schema.enrollments.progressPercent,
    })
    .from(schema.enrollments)
    .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
    .where(eq(schema.enrollments.userId, user.id));

  // 5. Fetch custom portfolio items, issued certificates, verified skills, team roles & verified milestones
  const [customItems, issuedCerts, skillMatrixRows, teamRoles, approvedMilestoneRows, blueprints] = await Promise.all([
    db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, user.id)),
    db
      .select()
      .from(schema.certificates)
      .where(and(eq(schema.certificates.studentId, user.id), eq(schema.certificates.status, "issued"))),
    db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, user.id)),
    db
      .select({
        teamName: schema.capstoneTeams.name,
        projectTitle: schema.capstoneTeams.projectTitle,
        role: schema.capstoneTeamMembers.role,
      })
      .from(schema.capstoneTeamMembers)
      .innerJoin(schema.capstoneTeams, eq(schema.capstoneTeamMembers.teamId, schema.capstoneTeams.id))
      .where(eq(schema.capstoneTeamMembers.userId, user.id)),
    db
      .select({
        id: schema.studentMilestoneProgress.id,
        projectId: schema.studentMilestoneProgress.projectId,
        title: schema.projectMilestones.title,
        orderIndex: schema.projectMilestones.orderIndex,
        prUrl: schema.studentMilestoneProgress.prUrl,
        reviewedBy: schema.studentMilestoneProgress.reviewedBy,
      })
      .from(schema.studentMilestoneProgress)
      .innerJoin(
        schema.projectMilestones,
        eq(schema.studentMilestoneProgress.milestoneId, schema.projectMilestones.id)
      )
      .where(
        and(
          eq(schema.studentMilestoneProgress.userId, user.id),
          eq(schema.studentMilestoneProgress.status, "approved")
        )
      ),
    profile.targetRoleSlug
      ? db
          .select({ title: schema.careerRoleBlueprints.title })
          .from(schema.careerRoleBlueprints)
          .where(eq(schema.careerRoleBlueprints.slug, profile.targetRoleSlug))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const targetRoleDisplay =
    blueprints[0]?.title || profile.track || "Full-Stack Software Engineer";

  const approvedMilestonesByProject = new Map<string, VerifiedMilestoneProofItem[]>();
  for (const row of approvedMilestoneRows) {
    const existingList = approvedMilestonesByProject.get(row.projectId) || [];
    existingList.push({
      id: row.id,
      title: row.title,
      orderIndex: row.orderIndex,
      prUrl: row.prUrl,
      reviewedBy: row.reviewedBy,
    });
    approvedMilestonesByProject.set(
      row.projectId,
      existingList.sort((a, b) => a.orderIndex - b.orderIndex)
    );
  }

  const verifiedSkillMap = new Map(
    skillMatrixRows.map((s) => [s.skillName.toLowerCase(), s])
  );

  const combinedSkills: Array<{
    label: string;
    verificationStatus: string;
    endorsedBy?: string | null;
  }> = [];

  const seenSkillNames = new Set<string>();
  for (const s of skillMatrixRows) {
    seenSkillNames.add(s.skillName.toLowerCase());
    combinedSkills.push({
      label: `${s.skillName} (${s.score}%)`,
      verificationStatus: s.verificationStatus || "self_assessed",
      endorsedBy: s.endorsedBy,
    });
  }
  for (const rawSkill of Array.isArray(profile.skills) ? profile.skills : []) {
    if (!seenSkillNames.has(rawSkill.toLowerCase()) && !verifiedSkillMap.has(rawSkill.toLowerCase())) {
      combinedSkills.push({
        label: rawSkill,
        verificationStatus: "self_assessed",
      });
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground py-10 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <Link href="/" className="flex items-center gap-2 group">
            <span className="font-heading font-black text-2xl tracking-tighter text-foreground group-hover:text-sky-500 transition-colors">
              Qbit<span className="text-sky-500">X</span>
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <CopyPortfolioLinkButton />
            <a
              href={`/api/portfolio/cv/latex?userId=${user.id}`}
              download
              className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-muted hover:bg-sky-500 hover:text-white text-foreground text-xs font-bold border border-border transition-all shadow-sm"
              title="Download verified LaTeX Resume source code"
            >
              <Download className="h-3.5 w-3.5" />
              <span>LaTeX Resume</span>
            </a>

            <span className="text-xs font-extrabold bg-sky-500/10 text-sky-600 dark:text-sky-400 px-3.5 py-1.5 rounded-full border border-sky-500/20 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-sky-500" />
              <span>Verified Student Profile</span>
            </span>
          </div>
        </div>

        {/* Profile Card */}
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 space-y-4 shadow-sm flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="h-24 w-24 rounded-3xl bg-gradient-to-tr from-sky-500 to-indigo-600 text-white font-black text-3xl flex items-center justify-center shrink-0 shadow-lg shadow-sky-500/20">
            {user.name.charAt(0).toUpperCase()}
          </div>

          <div className="space-y-2 text-center sm:text-left flex-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground font-heading">
                {user.name}
              </h1>
              <span className="text-xs font-extrabold bg-purple-500/10 text-purple-600 dark:text-purple-300 px-3 py-1 rounded-full border border-purple-500/20 self-center sm:self-auto">
                {profile.xp || 0} XP • Level {profile.level || 1}
              </span>
            </div>

            <p className="text-xs font-bold text-sky-600 dark:text-sky-400 flex items-center justify-center sm:justify-start gap-1.5">
              <GraduationCap className="h-4 w-4" />
              <span>{profile.university}</span>
              {profile.graduationYear && <span>• Class of {profile.graduationYear}</span>}
            </p>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <span className="text-[11px] font-extrabold bg-sky-500/15 text-sky-600 dark:text-sky-400 px-3 py-1 rounded-xl border border-sky-500/20">
                {targetRoleDisplay}
              </span>
              {teamRoles.slice(0, 2).map((tr, i) => (
                <span
                  key={i}
                  className="text-[11px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-3 py-1 rounded-xl border border-indigo-500/20"
                >
                  {tr.role} • {tr.teamName}
                </span>
              ))}
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed pt-1">
              {profile.bio}
            </p>

            {/* Links */}
            {(profile.githubUrl || profile.linkedinUrl) && (
              <div className="flex items-center justify-center sm:justify-start gap-3 pt-2">
                {profile.githubUrl && (
                  <a
                    href={profile.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-bold"
                  >
                    <Github className="h-3.5 w-3.5" />
                    <span>GitHub</span>
                  </a>
                )}
                {profile.linkedinUrl && (
                  <a
                    href={profile.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-sky-500 font-bold"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>LinkedIn</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Verified Skills */}
        <div className="rounded-3xl border border-border bg-card p-6 space-y-4 shadow-sm">
          <h3 className="font-extrabold text-base text-foreground font-heading flex items-center gap-2">
            <Code className="h-5 w-5 text-sky-500" />
            <span>Technical Proficiencies & Skills</span>
          </h3>

          <div className="flex flex-wrap gap-2">
            {combinedSkills.length > 0 ? (
              combinedSkills.map((skill, idx: number) => {
                const badgeLabel =
                  skill.verificationStatus === "mentor_endorsed"
                    ? "Mentor-Endorsed"
                    : skill.verificationStatus === "project_verified"
                    ? "Project-Verified"
                    : skill.verificationStatus === "quiz_verified"
                    ? "Quiz-Verified"
                    : null;
                return (
                  <span
                    key={idx}
                    className="px-3 py-1.5 rounded-xl bg-muted text-foreground text-xs font-bold border border-border flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-sky-500" />
                    <span>{skill.label}</span>
                    {badgeLabel && (
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        {badgeLabel}
                      </span>
                    )}
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-muted-foreground">General Software Engineering</span>
            )}
          </div>
        </div>

        {/* Capstone Projects Section */}
        <div className="space-y-4">
          <h3 className="font-extrabold text-xl text-foreground font-heading flex items-center gap-2">
            <Layers className="h-5 w-5 text-purple-500" />
            <span>Verified Capstone Projects</span>
          </h3>

          {studentProjects.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No public capstone projects completed yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {studentProjects.map(
                (p: {
                  id: string;
                  title: string;
                  description: string | null;
                  difficulty: string;
                  technologies: string[] | null;
                  status: string;
                  githubRepoUrl: string | null;
                  liveDemoUrl: string | null;
                }) => (
                <div
                  key={p.id}
                  className="rounded-3xl border border-border bg-card p-6 space-y-3 shadow-sm hover:border-sky-500/40 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-sky-500/10 text-sky-500">
                        {p.difficulty}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(approvedMilestonesByProject.get(p.id)?.length || 0) > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-400">
                            {approvedMilestonesByProject.get(p.id)?.length} Verified Milestones
                          </span>
                        )}
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500">
                          {p.status}
                        </span>
                      </div>
                    </div>

                    <h4 className="font-extrabold text-base text-foreground font-heading">
                      {p.title}
                    </h4>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {p.description}
                    </p>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {p.technologies?.map((tech: string, i: number) => (
                        <span
                          key={i}
                          className="text-[10px] font-bold bg-muted text-muted-foreground px-2 py-0.5 rounded"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>

                    <ProjectMilestonesDrawer
                      milestones={approvedMilestonesByProject.get(p.id) || []}
                    />
                  </div>

                  {p.githubRepoUrl && (
                    <div className="pt-3 border-t border-border flex items-center justify-between">
                      <a
                        href={p.githubRepoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-sky-500 hover:underline font-bold"
                      >
                        <Github className="h-3.5 w-3.5" />
                        <span>View Repository</span>
                      </a>
                      {p.liveDemoUrl && (
                        <a
                          href={p.liveDemoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-semibold"
                        >
                          <span>Live Demo</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {customItems.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="font-extrabold text-sm text-muted-foreground uppercase tracking-wider">
                Synced GitHub &amp; Showcase Repositories ({customItems.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {customItems.map((item: typeof schema.portfolioItems.$inferSelect) => (
                  <div
                    key={item.id}
                    className="rounded-3xl border border-border bg-card p-5 space-y-2.5 shadow-sm hover:border-sky-500/40 transition-all"
                  >
                    <h5 className="font-extrabold text-sm text-foreground">{item.title}</h5>
                    {item.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{item.description}</p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {(item.techStack || []).map((t: string, i: number) => (
                        <span key={i} className="text-[10px] font-bold bg-muted text-muted-foreground px-2 py-0.5 rounded">
                          {t}
                        </span>
                      ))}
                    </div>
                    {item.githubUrl && (
                      <a
                        href={item.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-sky-500 hover:underline font-bold pt-1"
                      >
                        <Github className="h-3.5 w-3.5" />
                        <span>View GitHub Repo</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Issued Verifiable Certificates */}
        {issuedCerts.length > 0 && (
          <div className="rounded-3xl border border-emerald-500/25 bg-card p-6 space-y-4 shadow-sm">
            <h3 className="font-extrabold text-base text-foreground font-heading flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
              <span>Verified Credentials &amp; Certificates</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {issuedCerts.map((cert: typeof schema.certificates.$inferSelect) => (
                <Link
                  key={cert.id}
                  href={`/verify-certificate?code=${encodeURIComponent(cert.verificationCode)}`}
                  className="p-4 rounded-2xl bg-muted/40 border border-border hover:border-emerald-500/40 transition-all space-y-1"
                >
                  <div className="text-xs font-extrabold text-foreground">{cert.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {cert.grade} • Issued by {cert.issuerName}
                  </div>
                  <div className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {cert.verificationCode}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Coursework & Verified Learning */}
        {enrollments.length > 0 && (
          <div className="rounded-3xl border border-border bg-card p-6 space-y-4 shadow-sm">
            <h3 className="font-extrabold text-base text-foreground font-heading flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-500" />
              <span>Academic Curriculum & Certifications</span>
            </h3>

            <div className="space-y-2.5">
              {enrollments.map(
                (
                  e: {
                    courseTitle: string;
                    category: string;
                    status: string;
                    progressPercentage: number;
                  },
                  idx: number
                ) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-2xl bg-muted/40 border border-border text-xs"
                >
                  <span className="font-bold text-foreground">{e.courseTitle}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">{e.category}</span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                        e.status === "completed"
                          ? "bg-emerald-500/10 text-emerald-500"
                          : "bg-sky-500/10 text-sky-500"
                      }`}
                    >
                      {e.progressPercentage}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
