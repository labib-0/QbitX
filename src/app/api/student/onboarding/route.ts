import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { db, schema } from "@/server/db";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  ACADEMIC_CS_SUBJECTS,
  DEFAULT_CAREER_BLUEPRINTS,
  generateStudentRoadmapAndGapAnalysis,
  getDiagnosticQuestions,
  scoreDiagnosticAnswers,
} from "@/server/career/roadmap-engine";

const onboardingSchema = z.object({
  university: z.string().optional(),
  department: z.string().optional(),
  studentId: z.string().optional(),
  academicYear: z.string().optional(),
  experienceLevel: z.string().optional(),
  track: z.string().optional(),
  targetRoleSlug: z.string().optional(),
  academicSubjects: z.array(z.string()).optional(),
  diagnosticAnswers: z.record(z.string(), z.number()).optional(),
  learningGoals: z.array(z.string()).optional(),
  selectedSkills: z.array(z.string()).optional(),
  careerInterests: z.array(z.string()).optional(),
  weeklyHours: z.string().optional(),
  bio: z.string().optional(),
  githubUrl: z.string().url().optional().or(z.literal("")),
  linkedinUrl: z.string().url().optional().or(z.literal("")),
  portfolioUrl: z.string().url().optional().or(z.literal("")),
  autoEnrollRecommendedCourse: z.boolean().optional(),
  initialSetupOnly: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const data = onboardingSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, user.id));

    if (data.initialSetupOnly) {
      const baseProfilePayload = {
        university: data.university,
        department: data.department,
        studentId: data.studentId,
        academicYear: data.academicYear,
        experienceLevel: data.experienceLevel,
        track: data.track,
      };
      if (existing.length > 0) {
        await db
          .update(schema.studentProfiles)
          .set({
            ...baseProfilePayload,
            updatedAt: new Date(),
          })
          .where(eq(schema.studentProfiles.userId, user.id));
      } else {
        await db.insert(schema.studentProfiles).values({
          id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          userId: user.id,
          ...baseProfilePayload,
          onboardingCompleted: false,
        });
      }
      return NextResponse.json({
        success: true,
        message: "Initial student profile created; career diagnostic pending.",
        data: null,
      });
    }

    const targetRoleSlug = data.targetRoleSlug || "fullstack-engineer";
    const diagnosticAnswers = data.diagnosticAnswers || {};
    const { correctCount, totalQuestions, diagnosticScore } = scoreDiagnosticAnswers(
      targetRoleSlug,
      diagnosticAnswers
    );

    const profilePayload = {
      university: data.university,
      department: data.department,
      studentId: data.studentId,
      academicYear: data.academicYear,
      experienceLevel: data.experienceLevel,
      track: data.track,
      targetRoleSlug,
      academicSubjects: data.academicSubjects || [],
      diagnosticScore,
      diagnosticAnswers: {
        ...diagnosticAnswers,
        focusArea: targetRoleSlug,
        correctCount,
        totalQuestions,
        completedAt: new Date().toISOString(),
      },
      learningGoals: data.learningGoals,
      selectedSkills: data.selectedSkills,
      careerInterests: data.careerInterests,
      weeklyHours: data.weeklyHours,
      bio: data.bio,
      githubUrl: data.githubUrl,
      linkedinUrl: data.linkedinUrl,
      portfolioUrl: data.portfolioUrl,
    };

    if (existing.length > 0) {
      await db
        .update(schema.studentProfiles)
        .set({
          ...profilePayload,
          onboardingCompleted: true,
          updatedAt: new Date(),
        })
        .where(eq(schema.studentProfiles.userId, user.id));
    } else {
      await db.insert(schema.studentProfiles).values({
        id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        userId: user.id,
        ...profilePayload,
        onboardingCompleted: true,
      });
    }

    const journeySummary = await generateStudentRoadmapAndGapAnalysis({
      userId: user.id,
      targetRoleSlug,
      academicSubjects: data.academicSubjects,
      selectedSkills: data.selectedSkills,
      diagnosticAnswers,
      experienceLevel: data.experienceLevel,
      autoEnrollRecommendedCourse: data.autoEnrollRecommendedCourse,
    });

    return NextResponse.json({
      success: true,
      message: "Diagnostic completed & career roadmap generated.",
      data: journeySummary,
    });
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/onboarding POST");
  }
}

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const roleSlug = new URL(request.url).searchParams.get("roleSlug");

    const [profiles, blueprintRows] = await Promise.all([
      db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, user.id)),
      db
        .select()
        .from(schema.careerRoleBlueprints)
        .where(eq(schema.careerRoleBlueprints.isActive, true))
        .orderBy(asc(schema.careerRoleBlueprints.title)),
    ]);

    const blueprints = blueprintRows.length > 0 ? blueprintRows : DEFAULT_CAREER_BLUEPRINTS;
    const activeRoleSlug = roleSlug || profiles[0]?.targetRoleSlug || "fullstack-engineer";

    return NextResponse.json({
      success: true,
      data: profiles[0] || null,
      blueprints: blueprints.map((b) => ({
        slug: b.slug,
        title: b.title,
        description: b.description,
        trackSlug: b.trackSlug,
        requiredSkills: b.requiredSkills,
        academicPrerequisites: b.academicPrerequisites,
      })),
      academicSubjectsCatalog: ACADEMIC_CS_SUBJECTS,
      diagnosticQuestions: getDiagnosticQuestions(activeRoleSlug),
    });
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/onboarding GET");
  }
}
