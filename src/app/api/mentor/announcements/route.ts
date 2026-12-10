import { NextRequest, NextResponse } from "next/server";
import { requireMentor, requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { publishRealtimeEvent } from "@/server/realtime/broker";

const createAnnouncementSchema = z.object({
  title: z.string().min(3).max(160),
  message: z.string().min(5).max(2000),
  courseId: z.string().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  audience: z.enum(["all", "students", "mentors", "cohort"]).default("students"),
  isPinned: z.boolean().default(false),
});

const patchAnnouncementSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(3).max(160).optional(),
  message: z.string().min(5).max(2000).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  isPinned: z.boolean().optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const rows =
      user.role === "student"
        ? await db
            .select()
            .from(schema.announcements)
            .where(inArray(schema.announcements.audience, ["all", "students", "cohort"]))
            .orderBy(desc(schema.announcements.isPinned), desc(schema.announcements.createdAt))
        : await db
            .select()
            .from(schema.announcements)
            .orderBy(desc(schema.announcements.isPinned), desc(schema.announcements.createdAt));

    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    return handleApiError(error, "/api/mentor/announcements");
  }
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = createAnnouncementSchema.parse(body);

    const now = new Date();
    const [created] = await db
      .insert(schema.announcements)
      .values({
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: mentorCtx.user.id,
        authorName: mentorCtx.user.name,
        authorRole: mentorCtx.user.role,
        courseId: validated.courseId || null,
        title: validated.title.trim(),
        message: validated.message.trim(),
        priority: validated.priority,
        audience: validated.audience,
        isPinned: validated.isPinned,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    // Fan out notifications to matching students/cohort
    let targetUserIds: string[] = [];
    if (validated.courseId) {
      const enrolled = await db
        .select({ userId: schema.enrollments.userId })
        .from(schema.enrollments)
        .where(eq(schema.enrollments.courseId, validated.courseId));
      targetUserIds = enrolled.map((e: { userId: string }) => e.userId);
    } else {
      const roleFilter =
        validated.audience === "mentors"
          ? inArray(schema.users.role, ["mentor"])
          : validated.audience === "all"
          ? inArray(schema.users.role, ["student", "mentor"])
          : eq(schema.users.role, "student");
      const usersList = await db.select({ id: schema.users.id }).from(schema.users).where(roleFilter);
      targetUserIds = usersList.map((u: { id: string }) => u.id);
    }

    if (targetUserIds.length > 0) {
      const notifRows = await db
        .insert(schema.notifications)
        .values(
          targetUserIds.map((uId) => ({
            id: `notif-ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            userId: uId,
            title: `Announcement: ${created.title}`,
            message: created.message.slice(0, 180),
            type: validated.priority === "urgent" || validated.priority === "high" ? "warning" : "info",
            linkUrl: "/student/dashboard",
            isRead: false,
          }))
        )
        .returning();

      for (const n of notifRows) {
        publishRealtimeEvent({
          type: "notification:new",
          targetUserId: n.userId,
          payload: {
            id: n.id,
            title: n.title,
            description: n.message,
            type: n.type,
            read: n.isRead,
            time: n.createdAt.toISOString(),
          },
        });
      }
    }

    publishRealtimeEvent({
      type: "announcement:new",
      targetRole: validated.audience,
      payload: created,
    });

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: mentorCtx.user.id,
      actorName: mentorCtx.user.name,
      actorRole: mentorCtx.user.role,
      actionType: "ANNOUNCEMENT_PUBLISHED",
      action: "ANNOUNCEMENT_PUBLISHED",
      targetId: created.id,
      targetType: "announcement",
      details: `Published '${created.title}' to ${validated.audience} (${targetUserIds.length} notified)`,
      createdAt: now,
    });

    return NextResponse.json(
      { success: true, data: created, notifiedCount: targetUserIds.length },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "/api/mentor/announcements");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = patchAnnouncementSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.announcements)
      .where(eq(schema.announcements.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Announcement not found" }, { status: 404 });
    }

    if (
      existing[0].authorId !== mentorCtx.user.id &&
      mentorCtx.user.role !== "admin" &&
      mentorCtx.user.role !== "super_admin"
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [updated] = await db
      .update(schema.announcements)
      .set({
        ...(validated.title ? { title: validated.title.trim() } : {}),
        ...(validated.message ? { message: validated.message.trim() } : {}),
        ...(validated.priority ? { priority: validated.priority } : {}),
        ...(validated.isPinned !== undefined ? { isPinned: validated.isPinned } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.announcements.id, validated.id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/mentor/announcements");
  }
}
