import { NextRequest, NextResponse } from "next/server";
import { getServerSession, requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq, asc } from "drizzle-orm";
import { z } from "zod";
import { extractYouTubeId } from "@/components/workspace/YouTubeVideoPlayer";
import { handleApiError } from "@/server/http/api-error";
import { requireCourseOwnership } from "@/server/auth/course-ownership";

const createLessonSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2, "Lesson title must be at least 2 characters").max(200),
  courseId: z.string().min(1, "Course ID is required"),
  moduleId: z.string().min(1, "Module ID is required"),
  lessonType: z.enum(["video", "reading", "quiz", "coding_lab"]).default("video"),
  youtubeVideoId: z.string().optional().nullable().or(z.literal("")),
  durationMinutes: z.number().int().min(1).default(15),
  orderIndex: z.number().int().default(0),
  description: z.string().optional(),
  contentMarkdown: z.string().optional(),
  starterCode: z.string().optional(),
  solutionCode: z.string().optional(),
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
  isPublished: z.boolean().default(true),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const moduleId = searchParams.get("moduleId");
    const lessonId = searchParams.get("id");
    const session = await getServerSession();
    const isStaff =
      session?.user?.role === "mentor" ||
      session?.user?.role === "admin" ||
      session?.user?.role === "super_admin";

    if (lessonId) {
      const dbLessons = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.id, lessonId))
        .limit(1);

      const lesson = dbLessons[0];
      if (!lesson || (!lesson.isPublished && !isStaff)) {
        return NextResponse.json({ success: false, error: "Lesson not found or access denied" }, { status: 404 });
      }
      return NextResponse.json({ success: true, data: lesson });
    }

    if (moduleId) {
      const rows = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.moduleId, moduleId))
        .orderBy(asc(schema.lessons.orderIndex));

      const filtered = isStaff
        ? rows
        : rows.filter((l: typeof schema.lessons.$inferSelect) => l.isPublished);
      return NextResponse.json({ success: true, count: filtered.length, data: filtered });
    }

    return NextResponse.json({ success: false, error: "Must specify moduleId or id" }, { status: 400 });
  } catch (error) {
    return handleApiError(error, "/api/content/lessons GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const body = await request.json();
    const data = createLessonSchema.parse(body);

    const ownedCourse = await requireCourseOwnership(data.courseId, user);

    let cleanYoutubeId: string | null = null;
    if (data.youtubeVideoId && data.youtubeVideoId.trim().length > 0) {
      cleanYoutubeId = extractYouTubeId(data.youtubeVideoId);
      if (!cleanYoutubeId) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid YouTube URL or Video ID. Provide a valid 11-character YouTube video ID or URL.",
          },
          { status: 400 }
        );
      }
    }

    const existingInMod = await db
      .select({ id: schema.lessons.id })
      .from(schema.lessons)
      .where(eq(schema.lessons.moduleId, data.moduleId));

    const lessonId = data.id || `les-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const [lesson] = await db
      .insert(schema.lessons)
      .values({
        id: lessonId,
        courseId: ownedCourse.id,
        moduleId: data.moduleId,
        title: data.title,
        description: data.description || null,
        lessonType: data.lessonType,
        youtubeVideoId: cleanYoutubeId,
        durationMinutes: data.durationMinutes,
        orderIndex: data.orderIndex || existingInMod.length + 1,
        contentMarkdown: data.contentMarkdown || null,
        starterCode: data.starterCode || null,
        solutionCode: data.solutionCode || null,
        testCases: data.testCases || [],
        isPublished: data.isPublished,
      })
      .returning();

    await db.insert(schema.auditLogs).values({
      id: `audit-les-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      actionType: "LESSON_CREATED",
      action: "LESSON_CREATED",
      targetId: lesson.id,
      targetType: "lesson",
      details: { title: lesson.title, courseId: lesson.courseId, moduleId: lesson.moduleId },
    });

    return NextResponse.json({ success: true, data: lesson }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/content/lessons POST");
  }
}
