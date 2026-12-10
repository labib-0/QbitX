import { NextRequest, NextResponse } from "next/server";
import { getServerSession, requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { extractYouTubeId } from "@/components/workspace/YouTubeVideoPlayer";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";

const patchLessonSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(1000).optional().nullable(),
  lessonType: z.enum(["video", "reading", "quiz", "coding_lab"]).optional(),
  youtubeVideoId: z.string().optional().nullable().or(z.literal("")),
  durationMinutes: z.number().int().min(1).optional(),
  orderIndex: z.number().int().min(0).optional(),
  contentMarkdown: z.string().max(30000).optional().nullable(),
  starterCode: z.string().max(20000).optional().nullable(),
  solutionCode: z.string().max(20000).optional().nullable(),
  testCases: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        input: z.string(),
        expected: z.string(),
      })
    )
    .optional(),
  isPublished: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const sessionContext = await getServerSession();

    const lessons = await db
      .select()
      .from(schema.lessons)
      .where(eq(schema.lessons.id, id));

    const lesson = lessons[0];
    if (!lesson) {
      return NextResponse.json({ success: false, error: "Lesson not found" }, { status: 404 });
    }

    const resources = await db
      .select()
      .from(schema.learningResources)
      .where(eq(schema.learningResources.lessonId, lesson.id));

    const assessments = await db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.lessonId, lesson.id));

    let userProgress = null;
    if (sessionContext?.user) {
      const progressList = await db
        .select()
        .from(schema.lessonProgress)
        .where(
          and(
            eq(schema.lessonProgress.userId, sessionContext.user.id),
            eq(schema.lessonProgress.lessonId, lesson.id)
          )
        );
      userProgress = progressList[0] || null;
    }

    return NextResponse.json({
      success: true,
      data: {
        ...lesson,
        resources,
        assessment: assessments[0] || null,
        userProgress,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/content/lessons/[id] GET");
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireMentor();
    const { id } = await params;
    const body = await request.json();
    const validated = patchLessonSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.lessons)
      .where(eq(schema.lessons.id, id))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Lesson not found" }, { status: 404 });
    }

    await requireCourseOwnership(existing[0].courseId, user);

    let youtubeVideoId = existing[0].youtubeVideoId;
    if (validated.youtubeVideoId !== undefined) {
      if (!validated.youtubeVideoId) {
        youtubeVideoId = null;
      } else {
        const cleanId = extractYouTubeId(validated.youtubeVideoId);
        if (!cleanId) {
          return NextResponse.json(
            { success: false, error: "Invalid YouTube URL or 11-char Video ID" },
            { status: 400 }
          );
        }
        youtubeVideoId = cleanId;
      }
    }

    const [updated] = await db
      .update(schema.lessons)
      .set({
        ...(validated.title !== undefined ? { title: validated.title.trim() } : {}),
        ...(validated.description !== undefined ? { description: validated.description } : {}),
        ...(validated.lessonType !== undefined ? { lessonType: validated.lessonType } : {}),
        ...(validated.youtubeVideoId !== undefined ? { youtubeVideoId } : {}),
        ...(validated.durationMinutes !== undefined ? { durationMinutes: validated.durationMinutes } : {}),
        ...(validated.orderIndex !== undefined ? { orderIndex: validated.orderIndex } : {}),
        ...(validated.contentMarkdown !== undefined ? { contentMarkdown: validated.contentMarkdown } : {}),
        ...(validated.starterCode !== undefined ? { starterCode: validated.starterCode } : {}),
        ...(validated.solutionCode !== undefined ? { solutionCode: validated.solutionCode } : {}),
        ...(validated.testCases !== undefined ? { testCases: validated.testCases } : {}),
        ...(validated.isPublished !== undefined ? { isPublished: validated.isPublished } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.lessons.id, id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/content/lessons/[id] PATCH");
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireMentor();
    const { id } = await params;

    const existing = await db
      .select()
      .from(schema.lessons)
      .where(eq(schema.lessons.id, id))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Lesson not found" }, { status: 404 });
    }

    await requireCourseOwnership(existing[0].courseId, user);
    await db.delete(schema.lessons).where(eq(schema.lessons.id, id));

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return handleApiError(error, "/api/content/lessons/[id] DELETE");
  }
}
