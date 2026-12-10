import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, lt } from "drizzle-orm";
import { JobScheduler } from "@/services/automation/JobScheduler";
import { dispatchAutomationEvent } from "@/services/automation/AutomationPersistence";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    await requireAdmin();
    const [dbJobs, schedules] = await Promise.all([
      db.select().from(schema.automationJobs).orderBy(desc(schema.automationJobs.createdAt)).limit(30),
      Promise.resolve(JobScheduler.getJobs()),
    ]);

    return NextResponse.json({
      success: true,
      data: dbJobs,
      schedules,
    });
  } catch (error) {
    return handleApiError(error, "/api/automation/jobs");
  }
}

export async function POST() {
  try {
    const adminCtx = await requireAdmin();

    // Execute recurring check: find enrollments below 45% progress for early intervention tracking
    const lowProgress = await db
      .select({
        userId: schema.enrollments.userId,
        courseId: schema.enrollments.courseId,
        progressPercent: schema.enrollments.progressPercent,
      })
      .from(schema.enrollments)
      .where(lt(schema.enrollments.progressPercent, 45))
      .limit(5);

    const triggeredJobs = [];
    for (const enr of lowProgress) {
      const jobs = await dispatchAutomationEvent({
        eventType: "student.inactive",
        actorId: adminCtx.user.id,
        targetUserId: enr.userId,
        targetType: "enrollment",
        targetId: enr.courseId,
        payload: { progressPercent: enr.progressPercent, source: "batch_scheduler" },
      });
      triggeredJobs.push(...jobs);
    }

    const schedulerResult = await JobScheduler.runScheduledJobs();

    return NextResponse.json({
      success: true,
      data: {
        executedCount: schedulerResult.executedCount + triggeredJobs.length,
        triggeredJobs,
        results: schedulerResult.results,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/automation/jobs");
  }
}
