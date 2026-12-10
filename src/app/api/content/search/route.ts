import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { getServerSession } from "@/server/auth/session";
import { resolveContentRole } from "@/server/auth/content-role";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimit } from "@/server/http/rate-limit";

export async function GET(request: NextRequest) {
  try {
    const limited = applyRateLimit(request, {
      keyPrefix: "search:content",
      maxRequests: 60,
      windowMs: 60_000,
    });
    if (limited) return limited;
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("category")?.trim() || undefined;
    const difficulty = searchParams.get("difficulty")?.trim() || undefined;
    const limitParam = parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 50) : 20;

    const session = await getServerSession();
    const role = resolveContentRole(session);
    const pattern = query ? `%${query}%` : null;

    // 1. Search courses respecting RBAC visibility
    const courseConditions = [];
    if (role === "admin") {
      // admins see all courses
    } else if (role === "mentor" && session?.user?.id) {
      courseConditions.push(
        or(eq(schema.courses.isPublished, true), eq(schema.courses.instructorId, session.user.id))
      );
    } else {
      courseConditions.push(eq(schema.courses.isPublished, true));
    }

    if (category) courseConditions.push(ilike(schema.courses.category, `%${category}%`));
    if (difficulty) courseConditions.push(eq(schema.courses.difficulty, difficulty));
    if (pattern) {
      courseConditions.push(
        or(
          ilike(schema.courses.title, pattern),
          ilike(schema.courses.description, pattern),
          ilike(schema.courses.category, pattern)
        )
      );
    }

    const matchedCourses = await db
      .select()
      .from(schema.courses)
      .where(courseConditions.length > 0 ? and(...courseConditions) : undefined)
      .orderBy(desc(schema.courses.updatedAt))
      .limit(limit);

    // 2. Search lessons
    const lessonConditions = [];
    if (role !== "admin" && role !== "mentor") {
      lessonConditions.push(eq(schema.lessons.isPublished, true));
    }
    if (pattern) {
      lessonConditions.push(
        or(ilike(schema.lessons.title, pattern), ilike(schema.lessons.contentMarkdown, pattern))
      );
    }

    const matchedLessons = await db
      .select()
      .from(schema.lessons)
      .where(lessonConditions.length > 0 ? and(...lessonConditions) : undefined)
      .limit(limit);

    // 3. Search tracks
    const matchedTracks = pattern
      ? await db
          .select()
          .from(schema.tracks)
          .where(or(ilike(schema.tracks.title, pattern), ilike(schema.tracks.description, pattern)))
          .limit(10)
      : await db.select().from(schema.tracks).limit(10);

    const results = [
      ...matchedCourses.map((c: typeof schema.courses.$inferSelect) => ({
        entityType: "course" as const,
        id: c.id,
        slug: c.slug,
        title: c.title,
        subtitle: `${c.category} • ${c.difficulty}`,
        description: c.description,
        isPublished: c.isPublished,
        url: `/student/workspace?courseId=${c.id}`,
      })),
      ...matchedLessons.map((l: typeof schema.lessons.$inferSelect) => ({
        entityType: "lesson" as const,
        id: l.id,
        courseId: l.courseId,
        title: l.title,
        subtitle: l.lessonType.replace("_", " "),
        description: l.contentMarkdown?.slice(0, 140) || "",
        isPublished: l.isPublished,
        url: `/student/workspace?courseId=${l.courseId}&lessonId=${l.id}`,
      })),
      ...matchedTracks.map((t: typeof schema.tracks.$inferSelect) => ({
        entityType: "track" as const,
        id: t.id,
        slug: t.slug,
        title: t.title,
        subtitle: `Learning track`,
        description: t.description || "",
        isPublished: t.isPublished,
        url: `/student/dashboard`,
      })),
    ].slice(0, limit);

    return NextResponse.json({
      success: true,
      query,
      count: results.length,
      data: results,
    });
  } catch (error) {
    return handleApiError(error, "/api/content/search GET");
  }
}
