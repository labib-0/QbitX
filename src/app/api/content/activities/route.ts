import { NextRequest, NextResponse } from "next/server";
import { eq, inArray, and } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireMentor } from "@/server/auth/session";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";

const activitySchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  title: z.string().min(2).max(180),
  type: z.enum(["coding_lab", "quiz", "assignment"]).default("coding_lab"),
  description: z.string().max(4000).optional(),
  testCases: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(160),
        input: z.string().max(2000),
        expected: z.string().max(2000),
      })
    )
    .optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const courseId = searchParams.get("courseId");

    if (id) {
      const [lesson] = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.id, id))
        .limit(1);

      if (lesson) {
        return NextResponse.json({
          success: true,
          data: {
            id: lesson.id,
            courseId: lesson.courseId,
            lessonId: lesson.id,
            title: lesson.title,
            type: lesson.lessonType,
            testCases: lesson.testCases ?? [],
            contentMarkdown: lesson.contentMarkdown,
          },
        });
      }

      const [assessment] = await db
        .select()
        .from(schema.assessments)
        .where(eq(schema.assessments.id, id))
        .limit(1);

      if (assessment) {
        return NextResponse.json({
          success: true,
          data: {
            id: assessment.id,
            courseId: assessment.courseId,
            lessonId: assessment.lessonId,
            title: assessment.title,
            type: assessment.assessmentType,
            passingScore: assessment.passingScore,
            rubrics: assessment.rubrics ?? [],
          },
        });
      }

      return NextResponse.json({ success: false, error: "Activity not found" }, { status: 404 });
    }

    const interactiveLessons = await db
      .select()
      .from(schema.lessons)
      .where(
        courseId
          ? and(
              eq(schema.lessons.courseId, courseId),
              inArray(schema.lessons.lessonType, ["coding_lab", "quiz"])
            )
          : inArray(schema.lessons.lessonType, ["coding_lab", "quiz"])
      );

    const assessments = courseId
      ? await db.select().from(schema.assessments).where(eq(schema.assessments.courseId, courseId))
      : await db.select().from(schema.assessments);

    const data = [
      ...interactiveLessons.map((l: typeof schema.lessons.$inferSelect) => ({
        id: l.id,
        courseId: l.courseId,
        lessonId: l.id,
        title: l.title,
        type: l.lessonType,
        testCasesCount: (l.testCases ?? []).length,
      })),
      ...assessments.map((a: typeof schema.assessments.$inferSelect) => ({
        id: a.id,
        courseId: a.courseId,
        lessonId: a.lessonId,
        title: a.title,
        type: a.assessmentType,
        passingScore: a.passingScore,
      })),
    ];

    return NextResponse.json({ success: true, count: data.length, data });
  } catch (error) {
    return handleApiError(error, "/api/content/activities GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = activitySchema.parse(body);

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
        { success: false, error: "Lesson not found for this course" },
        { status: 404 }
      );
    }

    if (validated.type === "coding_lab") {
      const [updated] = await db
        .update(schema.lessons)
        .set({
          lessonType: "coding_lab",
          title: validated.title.trim(),
          contentMarkdown: validated.description ?? lesson.contentMarkdown,
          testCases: validated.testCases ?? lesson.testCases,
        })
        .where(eq(schema.lessons.id, lesson.id))
        .returning();

      return NextResponse.json({
        success: true,
        message: "Coding lab activity updated",
        data: updated,
      });
    }

    const [assessment] = await db
      .insert(schema.assessments)
      .values({
        id: `asm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        lessonId: lesson.id,
        courseId: ownedCourse.id,
        title: validated.title.trim(),
        description: validated.description?.trim() || null,
        assessmentType: validated.type,
        passingScore: 70,
        createdAt: new Date(),
      })
      .returning();

    return NextResponse.json(
      {
        success: true,
        message: "Activity registered in lesson hierarchy",
        data: assessment,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "/api/content/activities POST");
  }
}
