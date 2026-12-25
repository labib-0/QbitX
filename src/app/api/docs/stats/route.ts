import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { LiveSystemMetrics } from "@/types/docs";

export const dynamic = "force-dynamic";

export async function GET() {
  const startTime = performance.now();
  try {
    const [
      studentsResult,
      mentorsResult,
      coursesResult,
      submissionsResult,
      enrollmentsResult,
      aiConvsResult,
      memoriesResult,
    ] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.users)
        .where(eq(schema.users.role, "student")),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.users)
        .where(eq(schema.users.role, "mentor")),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.courses),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.projectSubmissions),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.enrollments),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.aiConversations),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.aiSessionMemories),
    ]);

    const latencyMs = Math.max(1, Math.round(performance.now() - startTime));

    const metrics: LiveSystemMetrics = {
      totalStudents: Number(studentsResult[0]?.count ?? 0),
      totalMentors: Number(mentorsResult[0]?.count ?? 0),
      totalCourses: Number(coursesResult[0]?.count ?? 0),
      totalSubmissions: Number(submissionsResult[0]?.count ?? 0),
      totalEnrollments: Number(enrollmentsResult[0]?.count ?? 0),
      totalAiConversations: Number(aiConvsResult[0]?.count ?? 0),
      totalMemorySessions: Number(memoriesResult[0]?.count ?? 0),
      tableCount: 74,
      migrationCount: 13,
      systemStatus: "Operational",
      status: "operational",
      databaseLatencyMs: latencyMs,
      dbLatencyMs: latencyMs,
      version: "v2.0.0",
      lastSyncedAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { success: true, data: metrics, metrics },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    const unavailableMetrics: LiveSystemMetrics = {
      totalStudents: 0,
      totalMentors: 0,
      totalCourses: 0,
      totalSubmissions: 0,
      totalEnrollments: 0,
      totalAiConversations: 0,
      totalMemorySessions: 0,
      tableCount: 74,
      migrationCount: 13,
      systemStatus: "Degraded",
      status: "degraded",
      databaseLatencyMs: 0,
      dbLatencyMs: 0,
      version: "v2.0.0",
      lastSyncedAt: new Date().toISOString(),
    };

    return NextResponse.json(
      {
        success: false,
        data: unavailableMetrics,
        metrics: unavailableMetrics,
        warning: "Database metrics temporarily unavailable",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
