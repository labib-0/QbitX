import { NextRequest, NextResponse } from "next/server";
import { getServerSession, requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { asc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { requireCourseOwnership } from "@/server/auth/course-ownership";

const createTrackSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().max(1500).optional(),
  icon: z.string().max(40).default("Code"),
  isPublished: z.boolean().default(true),
  courseIds: z.array(z.string()).optional(),
});

const patchTrackSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(3).max(160).optional(),
  description: z.string().max(1500).optional(),
  icon: z.string().max(40).optional(),
  orderIndex: z.number().int().min(0).optional(),
  isPublished: z.boolean().optional(),
  courseIds: z.array(z.string()).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const idOrSlug = searchParams.get("id") || searchParams.get("slug");
    const session = await getServerSession();
    const isStaff =
      session?.user?.role === "mentor" ||
      session?.user?.role === "admin" ||
      session?.user?.role === "super_admin";

    if (idOrSlug) {
      const tracks = await db
        .select()
        .from(schema.tracks)
        .where(or(eq(schema.tracks.id, idOrSlug), eq(schema.tracks.slug, idOrSlug)))
        .limit(1);

      const track = tracks[0];
      if (!track || (!track.isPublished && !isStaff)) {
        return NextResponse.json({ success: false, error: "Track not found" }, { status: 404 });
      }

      const trackCourses = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.trackId, track.id));

      return NextResponse.json({
        success: true,
        data: {
          ...track,
          courses: isStaff
            ? trackCourses
            : trackCourses.filter((c: typeof schema.courses.$inferSelect) => c.isPublished),
        },
      });
    }

    const trackRows = isStaff
      ? await db.select().from(schema.tracks).orderBy(asc(schema.tracks.orderIndex))
      : await db
          .select()
          .from(schema.tracks)
          .where(eq(schema.tracks.isPublished, true))
          .orderBy(asc(schema.tracks.orderIndex));

    const allCourses = await db.select().from(schema.courses);
    const enriched = trackRows.map((trk: typeof schema.tracks.$inferSelect) => {
      const matching = allCourses.filter(
        (c: typeof schema.courses.$inferSelect) => c.trackId === trk.id && (isStaff || c.isPublished)
      );
      return {
        ...trk,
        courses: matching,
        courseIds: matching.map((c: typeof schema.courses.$inferSelect) => c.id),
      };
    });

    return NextResponse.json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    return handleApiError(error, "/api/content/tracks GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const body = await request.json();
    const validated = createTrackSchema.parse(body);

    const existingTracks = await db.select({ id: schema.tracks.id }).from(schema.tracks);
    const slug =
      validated.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") + `-${Date.now().toString(36).slice(-4)}`;

    const [created] = await db
      .insert(schema.tracks)
      .values({
        id: `trk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        slug,
        title: validated.title.trim(),
        description: validated.description?.trim() || null,
        icon: validated.icon,
        orderIndex: existingTracks.length + 1,
        isPublished: validated.isPublished,
      })
      .returning();

    if (validated.courseIds && validated.courseIds.length > 0) {
      for (const cId of validated.courseIds) {
        await requireCourseOwnership(cId, user);
      }
      await db
        .update(schema.courses)
        .set({ trackId: created.id, updatedAt: new Date() })
        .where(inArray(schema.courses.id, validated.courseIds));
    }

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/content/tracks POST");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const body = await request.json();
    const validated = patchTrackSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.tracks)
      .where(eq(schema.tracks.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Track not found" }, { status: 404 });
    }

    const [updated] = await db
      .update(schema.tracks)
      .set({
        ...(validated.title ? { title: validated.title.trim() } : {}),
        ...(validated.description !== undefined ? { description: validated.description } : {}),
        ...(validated.icon ? { icon: validated.icon } : {}),
        ...(validated.orderIndex !== undefined ? { orderIndex: validated.orderIndex } : {}),
        ...(validated.isPublished !== undefined ? { isPublished: validated.isPublished } : {}),
      })
      .where(eq(schema.tracks.id, validated.id))
      .returning();

    if (validated.courseIds) {
      for (const cId of validated.courseIds) {
        await requireCourseOwnership(cId, user);
      }
      if (validated.courseIds.length > 0) {
        await db
          .update(schema.courses)
          .set({ trackId: updated.id, updatedAt: new Date() })
          .where(inArray(schema.courses.id, validated.courseIds));
      }
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/content/tracks PATCH");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    if (!["mentor", "admin", "super_admin"].includes(user.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Track id is required" }, { status: 400 });
    }

    const deleted = await db
      .delete(schema.tracks)
      .where(eq(schema.tracks.id, id))
      .returning();
    if (deleted.length === 0) {
      return NextResponse.json({ success: false, error: "Track not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return handleApiError(error, "/api/content/tracks DELETE");
  }
}
