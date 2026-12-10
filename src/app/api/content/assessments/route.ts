import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { getServerSession, requireMentor } from "@/server/auth/session";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";

const questionInputSchema = z.object({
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
  explanation: z.string().max(1500).optional(),
  orderIndex: z.number().int().min(1).optional(),
});

const rubricInputSchema = z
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

const createAssessmentSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  title: z.string().min(2).max(180),
  description: z.string().max(2000).optional().default(""),
  assessmentType: z.enum(["quiz", "assignment"]).default("quiz"),
  passingScore: z.number().int().min(0).max(100).default(70),
  questions: z.array(questionInputSchema).optional().default([]),
  rubrics: z.array(rubricInputSchema).optional().default([]),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get("courseId");
    const lessonId = searchParams.get("lessonId");
    const assessmentType = searchParams.get("assessmentType");
    const includeAnswers = searchParams.get("includeAnswers") === "true";

    const conditions = [];
    if (courseId) conditions.push(eq(schema.assessments.courseId, courseId));
    if (lessonId) conditions.push(eq(schema.assessments.lessonId, lessonId));
    if (assessmentType) conditions.push(eq(schema.assessments.assessmentType, assessmentType));

    const assessments =
      conditions.length > 0
        ? await db.select().from(schema.assessments).where(and(...conditions))
        : await db.select().from(schema.assessments);

    if (assessments.length === 0) {
      return NextResponse.json({ success: true, count: 0, data: [] });
    }

    let canSeeAnswers = false;
    if (includeAnswers) {
      const session = await getServerSession();
      if (session?.user?.role === "admin" || session?.user?.role === "super_admin") {
        canSeeAnswers = true;
      } else if (session?.user?.role === "mentor" && courseId) {
        const [course] = await db
          .select({ instructorId: schema.courses.instructorId })
          .from(schema.courses)
          .where(eq(schema.courses.id, courseId))
          .limit(1);
        if (course && course.instructorId === session.user.id) {
          canSeeAnswers = true;
        }
      }
    }

    const assessmentIds = assessments.map((a: typeof schema.assessments.$inferSelect) => a.id);
    const allQuestions = await db
      .select()
      .from(schema.assessmentQuestions)
      .where(inArray(schema.assessmentQuestions.assessmentId, assessmentIds))
      .orderBy(asc(schema.assessmentQuestions.orderIndex));

    const questionsByAssessment = new Map<string, Array<typeof schema.assessmentQuestions.$inferSelect>>();
    for (const q of allQuestions) {
      const list = questionsByAssessment.get(q.assessmentId) ?? [];
      list.push(q);
      questionsByAssessment.set(q.assessmentId, list);
    }

    const data = assessments.map((a: typeof schema.assessments.$inferSelect) => {
      const qs = (questionsByAssessment.get(a.id) ?? []).map(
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
      return {
        ...a,
        questionsCount: qs.length,
        questions: qs,
      };
    });

    return NextResponse.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    return handleApiError(error, "/api/content/assessments GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = createAssessmentSchema.parse(body);

    const ownedCourse = await requireCourseOwnership(validated.courseId, mentorCtx.user);

    const [lesson] = await db
      .select()
      .from(schema.lessons)
      .where(
        and(
          eq(schema.lessons.id, validated.lessonId),
          eq(schema.lessons.courseId, ownedCourse.id)
        )
      )
      .limit(1);

    if (!lesson) {
      return NextResponse.json(
        { success: false, error: "Lesson does not belong to this course" },
        { status: 404 }
      );
    }

    const assessmentId = `asm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const created = await db.transaction(async (tx: typeof db) => {
      const [inserted] = await tx
        .insert(schema.assessments)
        .values({
          id: assessmentId,
          lessonId: lesson.id,
          courseId: ownedCourse.id,
          title: validated.title.trim(),
          description: validated.description?.trim() || null,
          assessmentType: validated.assessmentType,
          rubrics: validated.rubrics.map((r) => ({
            id: r.id,
            title: (r.title ?? r.criterion ?? "Criterion").trim(),
            criterion: (r.criterion ?? r.title ?? "Criterion").trim(),
            maxPoints: r.maxPoints,
            description: r.description,
          })),
          passingScore: validated.passingScore,
          createdAt: new Date(),
        })
        .returning();

      const insertedQuestions = [];
      for (let i = 0; i < validated.questions.length; i++) {
        const q = validated.questions[i];
        const [qRow] = await tx
          .insert(schema.assessmentQuestions)
          .values({
            id: `aq-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            assessmentId: inserted.id,
            questionText: q.questionText.trim(),
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            explanation: q.explanation?.trim() || null,
            orderIndex: q.orderIndex ?? i + 1,
          })
          .returning();
        insertedQuestions.push(qRow);
      }

      return { ...inserted, questions: insertedQuestions };
    });

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: mentorCtx.user.id,
      actorName: mentorCtx.user.name,
      actorRole: mentorCtx.user.role,
      actionType: "ASSESSMENT_CREATED",
      action: "ASSESSMENT_CREATED",
      targetId: created.id,
      targetType: "assessment",
      details: `${mentorCtx.user.name} created ${validated.assessmentType} "${created.title}" on course ${ownedCourse.id}`,
      createdAt: new Date(),
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/content/assessments POST");
  }
}
