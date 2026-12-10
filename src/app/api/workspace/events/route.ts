import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { asc, desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const postEventSchema = z.object({
  courseId: z.string().optional().nullable(),
  lessonId: z.string().optional().nullable(),
  eventType: z.string().min(2).max(80),
  durationSeconds: z.number().int().min(0).default(0),
  payload: z.record(z.any()).optional(),
  metadata: z.record(z.any()).optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const [officeHours, recentEvents] = await Promise.all([
      db
        .select()
        .from(schema.officeHourSessions)
        .where(
          or(
            eq(schema.officeHourSessions.status, "available"),
            eq(schema.officeHourSessions.bookedByStudentId, user.id),
            eq(schema.officeHourSessions.mentorId, user.id)
          )
        )
        .orderBy(asc(schema.officeHourSessions.startTime))
        .limit(10),
      db
        .select()
        .from(schema.learningEvents)
        .where(eq(schema.learningEvents.userId, user.id))
        .orderBy(desc(schema.learningEvents.createdAt))
        .limit(20),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        upcomingEvents: officeHours,
        recentEvents,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/workspace/events");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = postEventSchema.parse(body);

    const [created] = await db
      .insert(schema.learningEvents)
      .values({
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        courseId: validated.courseId || null,
        lessonId: validated.lessonId || null,
        eventType: validated.eventType,
        durationSeconds: validated.durationSeconds,
        metadata: validated.metadata || validated.payload || {},
      })
      .returning();

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/workspace/events");
  }
}
