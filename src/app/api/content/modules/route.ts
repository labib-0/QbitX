import { NextRequest, NextResponse } from "next/server";
import { getServerSession, requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { requireCourseOwnership } from "@/server/auth/course-ownership";

const createModuleSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().min(2).max(160),
  description: z.string().max(1000).optional(),
  orderIndex: z.number().int().min(0).optional(),
  isPublished: z.boolean().default(true),
});

const patchModuleSchema = z.union([
  z.object({
    courseId: z.string().min(1),
    orderedIds: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    id: z.string().min(1),
    title: z.string().min(2).max(160).optional(),
    description: z.string().max(1000).optional(),
    orderIndex: z.number().int().min(0).optional(),
    isPublished: z.boolean().optional(),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get("courseId")?.trim();
    if (!courseId) {
      return NextResponse.json({ success: false, error: "courseId parameter is required" }, { status: 400 });
    }

    const session = await getServerSession();
    const isStaff =
      session?.user?.role === "mentor" ||
      session?.user?.role === "admin" ||
      session?.user?.role === "super_admin";

    const mods = await db
      .select()
      .from(schema.modules)
      .where(eq(schema.modules.courseId, courseId))
      .orderBy(asc(schema.modules.orderIndex));

    const lessons = await db
      .select()
      .from(schema.lessons)
      .where(eq(schema.lessons.courseId, courseId))
      .orderBy(asc(schema.lessons.orderIndex));

    const enriched = mods
      .filter((m: typeof schema.modules.$inferSelect) => isStaff || m.isPublished)
      .map((m: typeof schema.modules.$inferSelect) => ({
        ...m,
        lessons: lessons.filter(
          (l: typeof schema.lessons.$inferSelect) => l.moduleId === m.id && (isStaff || l.isPublished)
        ),
      }));

    return NextResponse.json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    return handleApiError(error, "/api/content/modules GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const body = await request.json();
    const validated = createModuleSchema.parse(body);

    const ownedCourse = await requireCourseOwnership(validated.courseId, user);
    const existing = await db
      .select({ id: schema.modules.id })
      .from(schema.modules)
      .where(eq(schema.modules.courseId, ownedCourse.id));

    const now = new Date();
    const [created] = await db
      .insert(schema.modules)
      .values({
        id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        courseId: ownedCourse.id,
        title: validated.title.trim(),
        description: validated.description?.trim() || null,
        orderIndex: validated.orderIndex ?? existing.length + 1,
        isPublished: validated.isPublished,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json({ success: true, data: { ...created, lessons: [] } }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/content/modules POST");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const body = await request.json();
    const validated = patchModuleSchema.parse(body);
    const now = new Date();

    if ("orderedIds" in validated) {
      const ownedCourse = await requireCourseOwnership(validated.courseId, user);
      await db.transaction(async (tx: typeof db) => {
        for (let idx = 0; idx < validated.orderedIds.length; idx++) {
          await tx
            .update(schema.modules)
            .set({ orderIndex: idx + 1, updatedAt: now })
            .where(eq(schema.modules.id, validated.orderedIds[idx]));
        }
      });
      const updated = await db
        .select()
        .from(schema.modules)
        .where(eq(schema.modules.courseId, ownedCourse.id))
        .orderBy(asc(schema.modules.orderIndex));

      return NextResponse.json({ success: true, data: updated });
    }

    const existing = await db
      .select()
      .from(schema.modules)
      .where(eq(schema.modules.id, validated.id))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Module not found" }, { status: 404 });
    }

    await requireCourseOwnership(existing[0].courseId, user);

    const [updated] = await db
      .update(schema.modules)
      .set({
        ...(validated.title ? { title: validated.title.trim() } : {}),
        ...(validated.description !== undefined ? { description: validated.description } : {}),
        ...(validated.orderIndex !== undefined ? { orderIndex: validated.orderIndex } : {}),
        ...(validated.isPublished !== undefined ? { isPublished: validated.isPublished } : {}),
        updatedAt: now,
      })
      .where(eq(schema.modules.id, validated.id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/content/modules PATCH");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Module id is required" }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(schema.modules)
      .where(eq(schema.modules.id, id))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Module not found" }, { status: 404 });
    }

    await requireCourseOwnership(existing[0].courseId, user);
    await db.delete(schema.modules).where(eq(schema.modules.id, id));

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return handleApiError(error, "/api/content/modules DELETE");
  }
}
