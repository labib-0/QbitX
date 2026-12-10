import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { getServerSession, requireMentor } from "@/server/auth/session";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";

const updateQuestionSchema = z.object({
  id: z.string().optional(),
  questionText: z.string().min(3).max(2000),
  options: z
    .array(
      z.object({
        id: z.number().int().min(0),
        text: z.string().min(1).max(600),
      })
    )
    .min(2)
    .max(8),
  correctOptionIndex: z.number().int().min(0),
  explanation: z.string().max(1500).optional().nullable(),
  orderIndex: z.number().int().min(1).optional(),
});

const updateRubricSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1).max(160).optional(),
    criterion: z.string().min(1).max(160).optional(),
    maxPoints: z.number().int().min(1).max(1000),
    description: z.string().max(1000).default(""),
  })
  .refine((r) => Boolean(r.title?.trim() || r.criterion?.trim()), {
    message: "Rubric criterion title is required",
  });

const patchAssessmentSchema = z.object({
  title: z.string().min(2).max(180).optional(),
  description: z.string().max(2000).optional().nullable(),
  assessmentType: z.enum(["quiz", "assignment"]).optional(),
  passingScore: z.number().int().min(0).max(100).optional(),
  rubrics: z.array(updateRubricSchema).optional(),
  questions: z.array(updateQuestionSchema).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const includeAnswers = searchParams.get("includeAnswers") === "true";
    const session = await getServerSession();

    // Find assessment by id or lessonId
    const assessments = await db
      .select()
      .from(schema.assessments)
      .where(or(eq(schema.assessments.id, id), eq(schema.assessments.lessonId, id)));

    const assessment = assessments[0];
    if (!assessment) {
      return NextResponse.json({ success: false, error: "Assessment not found" }, { status: 404 });
    }

    let canSeeAnswers = false;
    if (includeAnswers && session?.user) {
      if (session.user.role === "admin") {
        canSeeAnswers = true;
      } else if (session.user.role === "mentor" && assessment.courseId) {
        const [course] = await db
          .select({ instructorId: schema.courses.instructorId })
          .from(schema.courses)
          .where(eq(schema.courses.id, assessment.courseId))
          .limit(1);
        if (course && course.instructorId === session.user.id) {
          canSeeAnswers = true;
        }
      }
    }

    const rawQuestions = await db
      .select()
      .from(schema.assessmentQuestions)
      .where(eq(schema.assessmentQuestions.assessmentId, assessment.id))
      .orderBy(asc(schema.assessmentQuestions.orderIndex));

    const questions = rawQuestions.map(
      (q: typeof schema.assessmentQuestions.$inferSelect) => ({
        id: q.id,
        assessmentId: q.assessmentId,
        questionText: q.questionText,
        options: q.options,
        orderIndex: q.orderIndex,
        ...(canSeeAnswers
          ? {
              correctOptionIndex: q.correctOptionIndex,
              explanation: q.explanation,
            }
          : {}),
      })
    );

    let previousAttempts: Array<typeof schema.assessmentAttempts.$inferSelect> = [];
    if (session?.user?.id) {
      previousAttempts = await db
        .select()
        .from(schema.assessmentAttempts)
        .where(
          and(
            eq(schema.assessmentAttempts.assessmentId, assessment.id),
            eq(schema.assessmentAttempts.userId, session.user.id)
          )
        )
        .orderBy(desc(schema.assessmentAttempts.attemptedAt))
        .limit(5);
    }

    return NextResponse.json({
      success: true,
      data: {
        id: assessment.id,
        lessonId: assessment.lessonId,
        courseId: assessment.courseId,
        title: assessment.title,
        description: assessment.description,
        assessmentType: assessment.assessmentType,
        rubrics: assessment.rubrics ?? [],
        passingScore: assessment.passingScore,
        questions,
        previousAttempts,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/content/assessments/[id] GET");
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const mentorCtx = await requireMentor();
    const { id } = await params;
    const body = await request.json();
    const validated = patchAssessmentSchema.parse(body);

    const [existing] = await db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Assessment not found" }, { status: 404 });
    }

    if (!existing.courseId) {
      if (mentorCtx.user.role !== "admin" && mentorCtx.user.role !== "super_admin") {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    } else {
      await requireCourseOwnership(existing.courseId, mentorCtx.user);
    }

    const updated = await db.transaction(async (tx: typeof db) => {
      const [row] = await tx
        .update(schema.assessments)
        .set({
          title: validated.title !== undefined ? validated.title.trim() : existing.title,
          description:
            validated.description !== undefined
              ? validated.description?.trim() ?? null
              : existing.description,
          assessmentType: validated.assessmentType ?? existing.assessmentType,
          passingScore: validated.passingScore ?? existing.passingScore,
          rubrics: validated.rubrics
            ? validated.rubrics.map((r) => ({
                id: r.id,
                title: (r.title ?? r.criterion ?? "Criterion").trim(),
                criterion: (r.criterion ?? r.title ?? "Criterion").trim(),
                maxPoints: r.maxPoints,
                description: r.description,
              }))
            : existing.rubrics,
        })
        .where(eq(schema.assessments.id, existing.id))
        .returning();

      let nextQuestions = await tx
        .select()
        .from(schema.assessmentQuestions)
        .where(eq(schema.assessmentQuestions.assessmentId, existing.id))
        .orderBy(asc(schema.assessmentQuestions.orderIndex));

      if (validated.questions !== undefined) {
        await tx
          .delete(schema.assessmentQuestions)
          .where(eq(schema.assessmentQuestions.assessmentId, existing.id));

        const inserted = [];
        for (let i = 0; i < validated.questions.length; i++) {
          const q = validated.questions[i];
          const [qRow] = await tx
            .insert(schema.assessmentQuestions)
            .values({
              id: `aq-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
              assessmentId: existing.id,
              questionText: q.questionText.trim(),
              options: q.options,
              correctOptionIndex: q.correctOptionIndex,
              explanation: q.explanation?.trim() || null,
              orderIndex: q.orderIndex ?? i + 1,
            })
            .returning();
          inserted.push(qRow);
        }
        nextQuestions = inserted;
      }

      return { ...row, questions: nextQuestions };
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/content/assessments/[id] PATCH");
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const mentorCtx = await requireMentor();
    const { id } = await params;

    const [existing] = await db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Assessment not found" }, { status: 404 });
    }

    if (!existing.courseId) {
      if (mentorCtx.user.role !== "admin" && mentorCtx.user.role !== "super_admin") {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    } else {
      await requireCourseOwnership(existing.courseId, mentorCtx.user);
    }

    await db.delete(schema.assessments).where(eq(schema.assessments.id, existing.id));

    return NextResponse.json({
      success: true,
      message: "Assessment deleted",
    });
  } catch (error) {
    return handleApiError(error, "/api/content/assessments/[id] DELETE");
  }
}
