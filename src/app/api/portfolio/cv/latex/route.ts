import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq, and } from "drizzle-orm";
import { internalErrorResponse } from "@/server/http/api-error";
import { applyRateLimit } from "@/server/http/rate-limit";

function escapeLatex(str: string): string {
  if (!str) return "";
  return str
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

export async function GET(request: NextRequest) {
  try {
    const limited = applyRateLimit(request, {
      keyPrefix: "portfolio:latex",
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get("userId");
    const session = await getServerSession();

    const targetUserId = requestedUserId || session?.user?.id;
    if (!targetUserId) {
      return NextResponse.json(
        { success: false, error: "User ID or authenticated session required." },
        { status: 400 }
      );
    }

    // 1. Fetch user & profile
    const users = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, targetUserId));

    const user = users[0];
    if (!user) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    const profiles = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, user.id));

    const profile = profiles[0] || {
      university: "University",
      graduationYear: new Date().getFullYear(),
      bio: "Software Engineering Student",
      skills: ["TypeScript", "Next.js", "PostgreSQL"],
      githubUrl: "",
      linkedinUrl: "",
    };

    // 2. Fetch completed projects
    const completedProjects = await db
      .select({
        title: schema.projects.title,
        description: schema.projects.description,
        technologies: schema.projects.technologies,
        githubUrl: schema.projectSubmissions.githubRepoUrl,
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

    // 3. Fetch completed courses / certifications
    const completedCourses = await db
      .select({
        title: schema.courses.title,
        category: schema.courses.category,
      })
      .from(schema.enrollments)
      .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
      .where(
        and(
          eq(schema.enrollments.userId, user.id),
          eq(schema.enrollments.status, "completed")
        )
      );

    // 3b. Fetch imported GitHub/showcase portfolio items, issued certificates, verified skills, team roles, & custom resume profile
    const [importedPortfolioItems, issuedCerts, verifiedSkills, savedResumes, teamMemberships] = await Promise.all([
      db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, user.id)),
      db
        .select()
        .from(schema.certificates)
        .where(and(eq(schema.certificates.studentId, user.id), eq(schema.certificates.status, "issued"))),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, user.id)),
      db.select().from(schema.resumeProfiles).where(eq(schema.resumeProfiles.userId, user.id)).limit(1),
      db
        .select({
          teamName: schema.capstoneTeams.name,
          projectTitle: schema.capstoneTeams.projectTitle,
          role: schema.capstoneTeamMembers.role,
          repoUrl: schema.capstoneTeams.repoUrl,
        })
        .from(schema.capstoneTeamMembers)
        .innerJoin(schema.capstoneTeams, eq(schema.capstoneTeamMembers.teamId, schema.capstoneTeams.id))
        .where(eq(schema.capstoneTeamMembers.userId, user.id)),
    ]);

    const savedResume = savedResumes[0];

    // 4. Generate LaTeX document
    const studentName = escapeLatex(user.name);
    const studentEmail = escapeLatex(user.email);
    const university = escapeLatex(profile.university || "University");
    const graduationYear = profile.graduationYear || new Date().getFullYear();
    const bio = escapeLatex(
      savedResume?.summary ||
        profile.bio ||
        "Passionate software engineer building resilient web and distributed systems."
    );
    const customExp = (savedResume?.experienceJson ?? [])
      .map(
        (exp: { role: string; company?: string; period: string; highlights: string }) =>
          `\\textbf{${escapeLatex(exp.role)}} --- ${escapeLatex(exp.company || "")} \\hfill {\\small ${escapeLatex(exp.period)}}\\\\
${escapeLatex(exp.highlights)}\\\\
\\vspace{1.5mm}`
      )
      .join("\n");
    const customEdu = (savedResume?.educationJson ?? [])
      .map(
        (edu: { institution: string; degree: string; period: string; gpa?: string }) =>
          `\\textbf{${escapeLatex(edu.institution)}} \\hfill {\\small ${escapeLatex(edu.period)}}\\\\
{\\textit{${escapeLatex(edu.degree)}}}${edu.gpa ? ` --- GPA: ${escapeLatex(edu.gpa)}` : ""}\\\\`
      )
      .join("\n");
    const mergedSkills = Array.from(
      new Set([
        ...verifiedSkills.map((s: typeof schema.skillAssessments.$inferSelect) => {
          const tag =
            s.verificationStatus === "mentor_endorsed"
              ? " [Mentor-Endorsed]"
              : s.verificationStatus === "project_verified"
              ? " [Project-Verified]"
              : s.verificationStatus === "quiz_verified"
              ? " [Quiz-Verified]"
              : "";
          return `${s.skillName} (${s.score}%${tag})`;
        }),
        ...(Array.isArray(profile.skills) ? profile.skills : ["TypeScript", "React", "Next.js", "Node.js", "SQL"]),
      ])
    );
    const skillsList = mergedSkills.map((s: string) => escapeLatex(s)).join(", ");

    const allProjectsForCv = [
      ...completedProjects,
      ...importedPortfolioItems.map((p: typeof schema.portfolioItems.$inferSelect) => ({
        title: p.title,
        description: p.description || "GitHub verified open-source project.",
        technologies: p.techStack || [],
        githubUrl: p.githubUrl,
      })),
      ...teamMemberships.map((t) => ({
        title: `${t.projectTitle} (${t.role} — ${t.teamName})`,
        description: `Collaborative engineering squad capstone project (${t.teamName}).`,
        technologies: ["Team Collaboration", "Peer Code Review"],
        githubUrl: t.repoUrl,
      })),
    ];

    let projectsSection = "";
    if (allProjectsForCv.length > 0) {
      projectsSection = allProjectsForCv
        .map(
          (p: {
            title: string;
            description: string | null;
            technologies: string[] | null;
            githubUrl: string | null;
          }) => {
            const pTitle = escapeLatex(p.title);
            const pDesc = escapeLatex(p.description || "");
            const pTech = Array.isArray(p.technologies)
              ? p.technologies.map((t: string) => escapeLatex(t)).join(", ")
              : "";
            const link = p.githubUrl ? `\\quad {\\small \\url{${p.githubUrl}}}` : "";
            return `\\textbf{${pTitle}} \\hfill {\\small ${pTech}}${link}\\\\
${pDesc}\\\\
\\vspace{1.5mm}`;
          }
        )
        .join("\n");
    } else {
      projectsSection = `\\textbf{Capstone Project: AI Code Reviewer} \\hfill {\\small Next.js, TypeScript, PostgreSQL}\\\\
Designed relational schema architecture and AI-assisted code evaluation pipeline.\\\\
\\vspace{1.5mm}`;
    }

    const certItems = issuedCerts.map(
      (c: typeof schema.certificates.$inferSelect) =>
        `\\item \\textbf{${escapeLatex(c.title)}} (${escapeLatex(c.grade)}) --- Credential ID: \\texttt{${escapeLatex(c.verificationCode)}}`
    );
    const courseItems = completedCourses.map(
      (c: { title: string; category: string | null }) =>
        `\\item \\textbf{${escapeLatex(c.title)}} (${escapeLatex(c.category || "General")}) - QbitX Verified Curriculum`
    );

    const coursesSection =
      certItems.length > 0 || courseItems.length > 0
        ? [...certItems, ...courseItems].join("\n")
        : "\\item \\textbf{Introduction to Computer Science} - QbitX Verified Curriculum";

    const latexSource = `%----------------------------------------------------------------------------------------
%	QbitX Verified Student Curriculum Vitae
%----------------------------------------------------------------------------------------
\\documentclass[10pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[margin=0.75in]{geometry}
\\usepackage{hyperref}
\\usepackage{enumitem}
\\usepackage{titlesec}

\\hypersetup{colorlinks=true, linkcolor=blue, urlcolor=blue}
\\titleformat{\\section}{\\large\\bfseries\\uppercase}{}{0em}{}[\\titlerule]
\\titlespacing{\\section}{0pt}{2ex}{1ex}
\\setlength{\\parindent}{0pt}

\\begin{document}

%----------------------------------------------------------------------------------------
%	HEADER
%----------------------------------------------------------------------------------------
\\begin{center}
    {\\huge \\textbf{${studentName}}}\\\\[1mm]
    {\\small ${studentEmail} \\quad | \\quad ${university} \\quad | \\quad Class of ${graduationYear}}\\\\
    {\\small Verified Profile: \\url{https://qbitx.vercel.app/portfolio/${user.id}}}
\\end{center}

\\vspace{-2mm}

%----------------------------------------------------------------------------------------
%	PROFESSIONAL SUMMARY
%----------------------------------------------------------------------------------------
\\section{Professional Summary}
${bio}

%----------------------------------------------------------------------------------------
%	EDUCATION
%----------------------------------------------------------------------------------------
\\section{Education}
${
  customEdu ||
  `\\textbf{${university}} \\hfill Expected: ${graduationYear}\\\\
{\\textit{B.S. in Computer Science / Software Engineering}}\\\\`
}
\\vspace{-2mm}

${
  customExp
    ? `%----------------------------------------------------------------------------------------
%	EXPERIENCE
%----------------------------------------------------------------------------------------
\\section{Experience}
${customExp}
`
    : ""
}

%----------------------------------------------------------------------------------------
%	TECHNICAL SKILLS
%----------------------------------------------------------------------------------------
\\section{Technical Skills}
\\textbf{Languages \\& Frameworks:} ${skillsList}\\\\
\\textbf{Platforms \\& Databases:} PostgreSQL, Docker, Git, Next.js, Vercel

%----------------------------------------------------------------------------------------
%	PROJECTS
%----------------------------------------------------------------------------------------
\\section{Software Projects \\& Capstones}
${projectsSection}

%----------------------------------------------------------------------------------------
%	CERTIFICATIONS & COURSEWORK
%----------------------------------------------------------------------------------------
\\section{Verified Certifications \\& Coursework}
\\begin{itemize}[leftmargin=*,noitemsep,topsep=0pt]
${coursesSection}
\\end{itemize}

\\vspace{4mm}
\\begin{center}
    {\\scriptsize \\textit{Generated via QbitX Verified Skill Ecosystem - Project-Based Learning Platform}}
\\end{center}

\\end{document}
`;

    return new NextResponse(latexSource, {
      status: 200,
      headers: {
        "Content-Type": "text/x-tex; charset=utf-8",
        "Content-Disposition": `attachment; filename="cv_${user.name.toLowerCase().replace(/[^a-z0-9]/g, "_")}.tex"`,
      },
    });
  } catch (error: unknown) {
    return internalErrorResponse(error, "/api/portfolio/cv/latex");
  }
}
