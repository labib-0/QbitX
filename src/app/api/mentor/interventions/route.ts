import { NextRequest, NextResponse } from "next/server";
import { requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { dispatchAutomationEvent } from "@/services/automation/AutomationPersistence";

const createInterventionSchema = z.object({
  studentId: z.string().min(1),
  riskLevel: z.enum(["low", "medium", "high"]).default("medium"),
  reason: z.string().min(3).max(500),
  actionTaken: z.string().min(3).max(500),
});

const patchInterventionSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["open", "sent", "acknowledged", "resolved"]),
});

export async function GET() {
  try {
    await requireMentor();

    const interventions = await db
      .select()
      .from(schema.studentInterventions)
      .orderBy(desc(schema.studentInterventions.createdAt));

    // Also compute real at-risk roster signals from enrollments
    const studentEnrollments = await db
      .select({
        userId: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avgProgress: sql<number>`coalesce(avg(${schema.enrollments.progressPercent})::int, 0)`,
        coursesCount: sql<number>`count(${schema.enrollments.id})::int`,
      })
      .from(schema.users)
      .leftJoin(schema.enrollments, eq(schema.users.id, schema.enrollments.userId))
      .where(eq(schema.users.role, "student"))
      .groupBy(schema.users.id, schema.users.name, schema.users.email);

    const flaggedStudents = studentEnrollments
      .filter((s: { avgProgress: number; coursesCount: number }) => s.avgProgress < 75 || s.coursesCount === 0)
      .map((s: { userId: string; name: string; email: string; avgProgress: number; coursesCount: number }) => ({
        studentId: s.userId,
        studentName: s.name,
        email: s.email,
        avgProgress: s.avgProgress,
        riskLevel: s.avgProgress < 40 ? "high" : "medium",
        detectedReason:
          s.coursesCount === 0
            ? "No active course enrollments recorded"
            : `Average course progress (${s.avgProgress}%) behind cohort milestone`,
      }));

    return NextResponse.json({
      success: true,
      data: {
        interventions,
        flaggedStudents,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/mentor/interventions");
  }
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = createInterventionSchema.parse(body);

    const students = await db
      .select({ id: schema.users.id, name: schema.users.name })
      .from(schema.users)
      .where(eq(schema.users.id, validated.studentId))
      .limit(1);

    if (students.length === 0) {
      return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
    }

    const student = students[0];
    const now = new Date();
    const intId = `int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const [created] = await db
      .insert(schema.studentInterventions)
      .values({
        id: intId,
        studentId: student.id,
        studentName: student.name,
        mentorId: mentorCtx.user.id,
        riskLevel: validated.riskLevel,
        reason: validated.reason.trim(),
        actionTaken: validated.actionTaken.trim(),
        status: "sent",
        createdAt: now,
      })
      .returning();

    await db.insert(schema.notifications).values({
      id: `notif-int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: student.id,
      title: `Mentor Check-in from ${mentorCtx.user.name}`,
      message: `${validated.actionTaken.trim()} (${validated.reason.trim()})`,
      type: validated.riskLevel === "high" ? "alert" : "warning",
      linkUrl: "/student/dashboard",
      isRead: false,
    });

    await dispatchAutomationEvent({
      eventType: "student.inactive",
      actorId: mentorCtx.user.id,
      targetUserId: student.id,
      targetType: "intervention",
      targetId: created.id,
      payload: { riskLevel: validated.riskLevel, reason: validated.reason, actionTaken: validated.actionTaken },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/mentor/interventions");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireMentor();
    const body = await request.json();
    const validated = patchInterventionSchema.parse(body);

    const [updated] = await db
      .update(schema.studentInterventions)
      .set({ status: validated.status })
      .where(eq(schema.studentInterventions.id, validated.id))
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Intervention not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/mentor/interventions");
  }
}
