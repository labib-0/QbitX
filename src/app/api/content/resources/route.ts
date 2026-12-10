import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireMentor } from "@/server/auth/session";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";

const createResourceSchema = z.object({
  lessonId: z.string().min(1),
  title: z.string().min(2).max(180),
  url: z
    .string()
    .min(1)
    .max(2000)
    .refine(
      (val) => val.startsWith("/") || val.startsWith("https://") || val.startsWith("http://"),
      "URL must start with /, http://, or https://"
    ),
  resourceType: z.enum(["pdf", "github", "link", "slides"]).default("link"),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const lessonId = searchParams.get("lessonId");
    const courseId = searchParams.get("courseId");

    if (id) {
      const [resource] = await db
        .select()
        .from(schema.learningResources)
        .where(eq(schema.learningResources.id, id))
        .limit(1);

      if (!resource) {
        return NextResponse.json({ success: false, error: "Resource not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, data: resource });
    }

    if (courseId) {
      const courseLessons = await db
        .select({ id: schema.lessons.id })
        .from(schema.lessons)
        .where(eq(schema.lessons.courseId, courseId));

      const lessonIds = courseLessons.map((l: { id: string }) => l.id);
      if (lessonIds.length === 0) {
        return NextResponse.json({ success: true, count: 0, data: [] });
      }

      const rows = await db
        .select()
        .from(schema.learningResources)
        .where(
          lessonId
            ? and(
                inArray(schema.learningResources.lessonId, lessonIds),
                eq(schema.learningResources.lessonId, lessonId)
              )
            : inArray(schema.learningResources.lessonId, lessonIds)
        )
        .orderBy(desc(schema.learningResources.createdAt));

      return NextResponse.json({ success: true, count: rows.length, data: rows });
    }

    const rows = lessonId
      ? await db
          .select()
          .from(schema.learningResources)
          .where(eq(schema.learningResources.lessonId, lessonId))
          .orderBy(desc(schema.learningResources.createdAt))
      : await db
          .select()
          .from(schema.learningResources)
          .orderBy(desc(schema.learningResources.createdAt))
          .limit(100);

    return NextResponse.json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    return handleApiError(error, "/api/content/resources GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = createResourceSchema.parse(body);

    const [lesson] = await db
      .select()
      .from(schema.lessons)
      .where(eq(schema.lessons.id, validated.lessonId))
      .limit(1);

    if (!lesson) {
      return NextResponse.json({ success: false, error: "Lesson not found" }, { status: 404 });
    }

    await requireCourseOwnership(lesson.courseId, mentorCtx.user);

    const [created] = await db
      .insert(schema.learningResources)
      .values({
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        lessonId: lesson.id,
        title: validated.title.trim(),
        url: validated.url.trim(),
        resourceType: validated.resourceType,
        createdAt: new Date(),
      })
      .returning();

    return NextResponse.json(
      {
        success: true,
        message: "Resource attached successfully",
        data: created,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "/api/content/resources POST");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id");
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = typeof body.id === "string" ? body.id : null;
    }

    if (!id) {
      return NextResponse.json({ success: false, error: "Resource id is required" }, { status: 400 });
    }

    const [resource] = await db
      .select()
      .from(schema.learningResources)
      .where(eq(schema.learningResources.id, id))
      .limit(1);

    if (!resource) {
      return NextResponse.json({ success: false, error: "Resource not found" }, { status: 404 });
    }

    const [lesson] = await db
      .select({ courseId: schema.lessons.courseId })
      .from(schema.lessons)
      .where(eq(schema.lessons.id, resource.lessonId))
      .limit(1);

    if (lesson) {
      await requireCourseOwnership(lesson.courseId, mentorCtx.user);
    }

    await db.delete(schema.learningResources).where(eq(schema.learningResources.id, resource.id));

    return NextResponse.json({ success: true, message: "Resource removed" });
  } catch (error) {
    return handleApiError(error, "/api/content/resources DELETE");
  }
}
