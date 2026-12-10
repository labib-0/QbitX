import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const saveResumeSchema = z.object({
  template: z.enum(["software_engineer", "ats", "modern", "academic", "internship"]).default("software_engineer"),
  headline: z.string().max(200).optional(),
  summary: z.string().max(2500).optional(),
  experienceJson: z
    .array(
      z.object({
        id: z.string(),
        role: z.string().min(1).max(120),
        company: z.string().min(1).max(120),
        period: z.string().min(1).max(80),
        highlights: z.string().max(1000),
      })
    )
    .optional(),
  educationJson: z
    .array(
      z.object({
        id: z.string(),
        degree: z.string().min(1).max(160),
        institution: z.string().min(1).max(160),
        period: z.string().min(1).max(80),
        gpa: z.string().max(40).optional(),
      })
    )
    .optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const [profiles, resumeRows, skills, certificates, portfolioItems, enrollments, ghConns, teamMemberships, approvedMilestones] = await Promise.all([
      db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, user.id)).limit(1),
      db.select().from(schema.resumeProfiles).where(eq(schema.resumeProfiles.userId, user.id)).limit(1),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, user.id)),
      db
        .select()
        .from(schema.certificates)
        .where(and(eq(schema.certificates.studentId, user.id), eq(schema.certificates.status, "issued")))
        .orderBy(desc(schema.certificates.issuedAt)),
      db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, user.id)),
      db
        .select({
          courseId: schema.courses.id,
          title: schema.courses.title,
          category: schema.courses.category,
          progressPercent: schema.enrollments.progressPercent,
          status: schema.enrollments.status,
        })
        .from(schema.enrollments)
        .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
        .where(eq(schema.enrollments.userId, user.id)),
      db.select().from(schema.githubConnections).where(eq(schema.githubConnections.userId, user.id)).limit(1),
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
        .select({ id: schema.studentMilestoneProgress.id })
        .from(schema.studentMilestoneProgress)
        .where(
          and(
            eq(schema.studentMilestoneProgress.userId, user.id),
            eq(schema.studentMilestoneProgress.status, "approved")
          )
        ),
    ]);

    const profile = profiles[0] || null;
    const saved = resumeRows[0] || null;

    return NextResponse.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
        profile,
        resume: saved || {
          template: "software_engineer",
          headline: profile?.track || "Full-Stack Web & AI Engineering",
          summary:
            profile?.bio ||
            "Computer Science & Engineering student shipping verified full-stack software and AI systems on QbitX.",
          experienceJson: [],
          educationJson: [
            {
              id: "edu-default",
              degree: `B.Sc. in ${profile?.department || "Computer Science & Engineering"}`,
              institution: profile?.university || "QbitX Partner University",
              period: `Expected ${profile?.graduationYear || 2027}`,
              gpa: profile?.gpa || "3.90 / 4.00",
            },
          ],
        },
        skills,
        certificates,
        portfolioItems,
        enrollments,
        githubUsername: ghConns[0]?.githubUsername || null,
        teamContributions: teamMemberships,
        verifiedMilestonesCount: approvedMilestones.length,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/career/resume GET");
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = saveResumeSchema.parse(body);
    const now = new Date();

    const existing = await db
      .select()
      .from(schema.resumeProfiles)
      .where(eq(schema.resumeProfiles.userId, user.id))
      .limit(1);

    let saved;
    if (existing.length > 0) {
      const [updated] = await db
        .update(schema.resumeProfiles)
        .set({
          template: validated.template,
          ...(validated.headline !== undefined ? { headline: validated.headline } : {}),
          ...(validated.summary !== undefined ? { summary: validated.summary } : {}),
          ...(validated.experienceJson !== undefined ? { experienceJson: validated.experienceJson } : {}),
          ...(validated.educationJson !== undefined ? { educationJson: validated.educationJson } : {}),
          updatedAt: now,
        })
        .where(eq(schema.resumeProfiles.id, existing[0].id))
        .returning();
      saved = updated;
    } else {
      const [created] = await db
        .insert(schema.resumeProfiles)
        .values({
          id: `resprof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          template: validated.template,
          headline: validated.headline || null,
          summary: validated.summary || null,
          experienceJson: validated.experienceJson || [],
          educationJson: validated.educationJson || [],
          updatedAt: now,
        })
        .returning();
      saved = created;
    }

    if (validated.summary) {
      await db
        .update(schema.studentProfiles)
        .set({ bio: validated.summary, updatedAt: now })
        .where(eq(schema.studentProfiles.userId, user.id));
    }

    return NextResponse.json({ success: true, data: saved });
  } catch (error) {
    return handleApiError(error, "/api/career/resume PUT");
  }
}

export { PUT as POST };
