import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq, sql, desc } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    await requireAdmin();

    // 1. Total Students
    const studentCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.users)
      .where(eq(schema.users.role, "student"));

    // 2. Total Mentors
    const mentorCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.users)
      .where(eq(schema.users.role, "mentor"));

    // 3. Total Courses
    const courseCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.courses);

    // 4. Total Enrollments
    const enrollmentCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.enrollments);

    // 5. Total Project Submissions
    const submissionCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.projectSubmissions);

    // 6. Pending Project Reviews
    const pendingReviews = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.projectSubmissions)
      .where(eq(schema.projectSubmissions.status, "pending_review"));

    // 7. Recent Audit Logs
    const recentLogs = await db
      .select()
      .from(schema.auditLogs)
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(8);

    const safeRecentLogs = recentLogs.map((log: typeof schema.auditLogs.$inferSelect) => {
      let detailsStr = "";
      if (typeof log.details === "string") {
        detailsStr = log.details;
      } else if (log.details && typeof log.details === "object") {
        const d = log.details as Record<string, unknown>;
        if ("score" in d && "studentName" in d) {
          detailsStr = `Graded capstone for ${d.studentName} with score ${d.score}/100.`;
        } else if ("location" in d) {
          detailsStr = `Location: ${d.location}`;
        } else if ("domain" in d) {
          detailsStr = `Domain: ${d.domain} (${d.status || "active"})`;
        } else if ("message" in d) {
          detailsStr = String(d.message);
        } else {
          try {
            detailsStr = JSON.stringify(d);
          } catch {
            detailsStr = log.action || "Platform event recorded";
          }
        }
      } else {
        detailsStr = log.action || "Platform event recorded";
      }

      return {
        ...log,
        details: detailsStr,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        totalStudents: Number(studentCount[0]?.count || 0),
        totalMentors: Number(mentorCount[0]?.count || 0),
        totalCourses: Number(courseCount[0]?.count || 0),
        totalEnrollments: Number(enrollmentCount[0]?.count || 0),
        totalSubmissions: Number(submissionCount[0]?.count || 0),
        pendingReviews: Number(pendingReviews[0]?.count || 0),
        recentActivity: safeRecentLogs,
      },
    });
  } catch (error: unknown) {
    return handleApiError(error, "/api/admin/stats");
  }
}
