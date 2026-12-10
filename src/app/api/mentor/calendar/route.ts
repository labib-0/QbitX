import { NextRequest, NextResponse } from "next/server";
import { requireMentor, requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { asc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createSessionSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().max(500).optional(),
  topic: z.string().max(120).default("Architecture & Code Review"),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  meetingUrl: z.string().max(300).optional(),
  maxSeats: z.number().int().min(1).max(50).default(1),
});

const patchSessionSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["book", "cancel_booking", "complete", "cancel_session", "update"]).default("update"),
  title: z.string().min(3).max(160).optional(),
  notes: z.string().max(1000).optional(),
  status: z.enum(["available", "booked", "completed", "cancelled"]).optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const rows =
      user.role === "student"
        ? await db
            .select()
            .from(schema.officeHourSessions)
            .where(
              or(
                eq(schema.officeHourSessions.status, "available"),
                eq(schema.officeHourSessions.bookedByStudentId, user.id)
              )
            )
            .orderBy(asc(schema.officeHourSessions.startTime))
        : await db
            .select()
            .from(schema.officeHourSessions)
            .orderBy(asc(schema.officeHourSessions.startTime));

    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    return handleApiError(error, "/api/mentor/calendar");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const body = await request.json();
    const validated = createSessionSchema.parse(body);

    const start = new Date(validated.startTime);
    const end = new Date(validated.endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return NextResponse.json(
        { success: false, error: "endTime must be a valid timestamp after startTime" },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(schema.officeHourSessions)
      .values({
        id: `oh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mentorId: user.id,
        mentorName: user.name,
        title: validated.title.trim(),
        description: validated.description?.trim() || null,
        topic: validated.topic.trim(),
        startTime: start,
        endTime: end,
        meetingUrl: validated.meetingUrl?.trim() || "https://meet.qbitx.edu/office-hours",
        maxSeats: validated.maxSeats,
        status: "available",
      })
      .returning();

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/mentor/calendar");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = patchSessionSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.officeHourSessions)
      .where(eq(schema.officeHourSessions.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });
    }

    const session = existing[0];
    const isStaff = ["mentor", "admin", "super_admin"].includes(user.role);

    if (validated.action === "book") {
      if (session.status !== "available") {
        return NextResponse.json({ success: false, error: "Session is no longer available" }, { status: 409 });
      }
      const [booked] = await db
        .update(schema.officeHourSessions)
        .set({
          status: "booked",
          bookedByStudentId: user.id,
          bookedByStudentName: user.name,
          notes: validated.notes || session.notes,
          updatedAt: new Date(),
        })
        .where(eq(schema.officeHourSessions.id, session.id))
        .returning();

      await db.insert(schema.notifications).values({
        id: `notif-oh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: session.mentorId,
        title: `Office Hour Booked by ${user.name}`,
        message: `${session.title} reserved by ${user.name}.`,
        type: "info",
        linkUrl: "/mentor/dashboard",
        isRead: false,
      });

      return NextResponse.json({ success: true, data: booked });
    }

    if (validated.action === "cancel_booking") {
      if (!isStaff && session.bookedByStudentId !== user.id) {
        return NextResponse.json({ success: false, error: "You can only cancel your own booking" }, { status: 403 });
      }
      const [released] = await db
        .update(schema.officeHourSessions)
        .set({
          status: "available",
          bookedByStudentId: null,
          bookedByStudentName: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.officeHourSessions.id, session.id))
        .returning();

      return NextResponse.json({ success: true, data: released });
    }

    if (!isStaff) {
      return NextResponse.json({ success: false, error: "Only mentors or admins can modify session details" }, { status: 403 });
    }

    const nextStatus =
      validated.action === "complete"
        ? "completed"
        : validated.action === "cancel_session"
        ? "cancelled"
        : validated.status || session.status;

    const [updated] = await db
      .update(schema.officeHourSessions)
      .set({
        status: nextStatus,
        ...(validated.title ? { title: validated.title } : {}),
        ...(validated.notes !== undefined ? { notes: validated.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.officeHourSessions.id, session.id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/mentor/calendar");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireMentor();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Session id is required" }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(schema.officeHourSessions)
      .where(eq(schema.officeHourSessions.id, id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });
    }

    if (
      existing[0].mentorId !== user.id &&
      user.role !== "admin" &&
      user.role !== "super_admin"
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    await db.delete(schema.officeHourSessions).where(eq(schema.officeHourSessions.id, id));
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return handleApiError(error, "/api/mentor/calendar");
  }
}
