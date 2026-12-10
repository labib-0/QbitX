import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const courseActionSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["publish", "unpublish", "feature", "unfeature", "archive"]),
});

export async function GET() {
  try {
    await requireAdmin();

    const courseRows = await db
      .select()
      .from(schema.courses)
      .orderBy(desc(schema.courses.updatedAt));

    const enrollmentCounts = await db
      .select({
        courseId: schema.enrollments.courseId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.enrollments)
      .groupBy(schema.enrollments.courseId);

    const lessonCounts = await db
      .select({
        courseId: schema.lessons.courseId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.lessons)
      .groupBy(schema.lessons.courseId);

    const enrMap = new Map<string, number>(
      enrollmentCounts.map((e: { courseId: string; count: number }) => [e.courseId, e.count])
    );
    const lesMap = new Map<string, number>(
      lessonCounts.map((l: { courseId: string; count: number }) => [l.courseId, l.count])
    );

    const enriched = courseRows.map((c: typeof schema.courses.$inferSelect) => ({
      ...c,
      enrollmentsCount: enrMap.get(c.id) || 0,
      lessonsCount: lesMap.get(c.id) || 0,
    }));

    return NextResponse.json({ success: true, data: enriched });
  } catch (error) {
    return handleApiError(error, "/api/admin/courses");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const adminCtx = await requireAdmin();
    const body = await request.json();
    const validated = courseActionSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.courses)
      .where(eq(schema.courses.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Course not found" }, { status: 404 });
    }

    const updates: Partial<typeof schema.courses.$inferInsert> = {
      updatedAt: new Date(),
    };

    switch (validated.action) {
      case "publish":
        updates.isPublished = true;
        updates.status = "published";
        break;
      case "unpublish":
        updates.isPublished = false;
        updates.status = "draft";
        break;
      case "feature":
        updates.isFeatured = true;
        break;
      case "unfeature":
        updates.isFeatured = false;
        break;
      case "archive":
        updates.isPublished = false;
        updates.isFeatured = false;
        updates.status = "archived";
        break;
    }

    const [updated] = await db
      .update(schema.courses)
      .set(updates)
      .where(eq(schema.courses.id, validated.id))
      .returning();

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: adminCtx.user.id,
      actorName: adminCtx.user.name,
      actorRole: adminCtx.user.role,
      actionType: `COURSE_${validated.action.toUpperCase()}`,
      action: `COURSE_${validated.action.toUpperCase()}`,
      targetId: updated.id,
      targetType: "course",
      details: `Course '${updated.title}' action=${validated.action} (published=${updated.isPublished}, featured=${updated.isFeatured}, status=${updated.status})`,
      ipAddress: request.headers.get("x-forwarded-for") || "internal",
      createdAt: new Date(),
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/admin/courses");
  }
}
