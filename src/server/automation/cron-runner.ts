import { db, schema } from "@/server/db";
import { and, asc, eq, gte, isNotNull, isNull, lt, lte, or } from "drizzle-orm";
import { sendTransactionalEmail } from "@/server/email";
import { logger } from "@/server/observability/logger";

export interface CronRunResult {
  id: string;
  jobName: string;
  triggerSource: string;
  status: string;
  processedJobs: number;
  interventionsCreated: number;
  remindersSent: number;
  tokensPruned: number;
  summary: string;
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
}

export async function runScheduledMaintenance(params: {
  triggerSource: "cron" | "admin_manual" | "api";
  actorId?: string;
  actorName?: string;
  maxDurationMs?: number;
}): Promise<CronRunResult> {
  const startedAt = new Date();
  const maxDurationMs = params.maxDurationMs ?? 20_000;
  const deadline = startedAt.getTime() + maxDurationMs;

  let processedJobs = 0;
  let interventionsCreated = 0;
  let remindersSent = 0;
  let tokensPruned = 0;

  try {
    // 1. Claim and process pending/queued automation jobs
    const queuedJobs = await db
      .select()
      .from(schema.automationJobs)
      .where(
        or(
          eq(schema.automationJobs.status, "queued"),
          eq(schema.automationJobs.status, "pending")
        )
      )
      .orderBy(asc(schema.automationJobs.createdAt))
      .limit(25);

    for (const job of queuedJobs) {
      if (Date.now() > deadline) break;
      const nextAttempts = (job.attempts || 0) + 1;
      const shouldFail = Boolean(
        job.payload &&
          typeof job.payload === "object" &&
          (job.payload as Record<string, unknown>).simulateFailure === true
      );

      await db
        .update(schema.automationJobs)
        .set({
          status: shouldFail ? "failed" : "completed",
          attempts: nextAttempts,
          executedAt: new Date(),
          resultSummary: shouldFail
            ? `Job failed cleanly during maintenance run (attempt ${nextAttempts})`
            : `Processed cleanly by scheduled maintenance worker (attempt ${nextAttempts})`,
        })
        .where(eq(schema.automationJobs.id, job.id));

      await db.insert(schema.automationLogs).values({
        id: `alog-cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        jobId: job.id,
        eventType: job.eventType,
        actorId: params.actorId || null,
        action: shouldFail ? "cron.job_failed" : "cron.job_completed",
        status: shouldFail ? "failed" : "success",
        details: `Scheduled worker processed rule "${job.ruleName}"`,
      });

      processedJobs += 1;
    }

    // 2. Idempotent inactivity / early intervention scan for stalled enrollments
    if (Date.now() < deadline) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const lowProgressEnrollments = await db
        .select({
          userId: schema.enrollments.userId,
          courseId: schema.enrollments.courseId,
          progressPercent: schema.enrollments.progressPercent,
          enrolledAt: schema.enrollments.enrolledAt,
          userName: schema.users.name,
          userStatus: schema.users.status,
          courseTitle: schema.courses.title,
          instructorId: schema.courses.instructorId,
        })
        .from(schema.enrollments)
        .innerJoin(schema.users, eq(schema.enrollments.userId, schema.users.id))
        .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
        .where(
          and(
            eq(schema.users.status, "active"),
            lt(schema.enrollments.progressPercent, 35)
          )
        )
        .limit(15);

      const intervenedStudentsThisRun = new Set<string>();

      for (const enr of lowProgressEnrollments) {
        if (Date.now() > deadline) break;
        if (intervenedStudentsThisRun.has(enr.userId)) continue;

        const existingRecent = await db
          .select({ id: schema.studentInterventions.id })
          .from(schema.studentInterventions)
          .where(
            and(
              eq(schema.studentInterventions.studentId, enr.userId),
              gte(schema.studentInterventions.createdAt, sevenDaysAgo)
            )
          )
          .limit(1);

        if (existingRecent.length > 0) {
          continue;
        }

        intervenedStudentsThisRun.add(enr.userId);
        const interventionId = `intv-cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        await db.insert(schema.studentInterventions).values({
          id: interventionId,
          studentId: enr.userId,
          studentName: enr.userName,
          mentorId: enr.instructorId || null,
          riskLevel: enr.progressPercent < 15 ? "high" : "medium",
          reason: `Course "${enr.courseTitle}" progress at ${enr.progressPercent}%`,
          actionTaken: "Automated study reminder & mentor review queued",
          status: "sent",
        });

        await db.insert(schema.notifications).values({
          id: `notif-intv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          userId: enr.userId,
          title: "Keep Your Momentum Going",
          message: `You are at ${enr.progressPercent}% in "${enr.courseTitle}". Book office hours or resume your next lesson anytime!`,
          type: "info",
          linkUrl: `/student/workspace?courseId=${enr.courseId}`,
        });

        interventionsCreated += 1;
      }
    }

    // 3. Idempotent 24-hour office hour reminders
    if (Date.now() < deadline) {
      const now = new Date();
      const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const upcomingSessions = await db
        .select()
        .from(schema.officeHourSessions)
        .where(
          and(
            isNull(schema.officeHourSessions.reminderSentAt),
            isNotNull(schema.officeHourSessions.bookedByStudentId),
            gte(schema.officeHourSessions.startTime, now),
            lte(schema.officeHourSessions.startTime, in24Hours)
          )
        )
        .limit(25);

      for (const session of upcomingSessions) {
        if (Date.now() > deadline) break;
        if (!session.bookedByStudentId) continue;

        const studentRows = await db
          .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name })
          .from(schema.users)
          .where(eq(schema.users.id, session.bookedByStudentId))
          .limit(1);

        const student = studentRows[0];
        if (!student) continue;

        await db.insert(schema.notifications).values({
          id: `notif-rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          userId: student.id,
          title: "Upcoming Mentorship Session Reminder",
          message: `Reminder: "${session.title}" with ${session.mentorName} starts at ${session.startTime.toLocaleString()}.`,
          type: "info",
          linkUrl: session.meetingUrl || "/student/dashboard",
        });

        await sendTransactionalEmail({
          to: student.email,
          subject: `Reminder: Upcoming Office Hours — ${session.title}`,
          html: `<p>Hi ${student.name},</p><p>Your mentorship session <strong>${session.title}</strong> with <strong>${session.mentorName}</strong> is scheduled for ${session.startTime.toUTCString()}.</p><p>Meeting Link: ${session.meetingUrl || "Available in Student Dashboard"}</p>`,
          text: `Reminder: Your mentorship session "${session.title}" with ${session.mentorName} starts at ${session.startTime.toUTCString()}.`,
        });

        await db
          .update(schema.officeHourSessions)
          .set({ reminderSentAt: new Date(), updatedAt: new Date() })
          .where(eq(schema.officeHourSessions.id, session.id));

        remindersSent += 1;
      }
    }

    // 4. Hygiene cleanup: remove expired sessions & verification tokens
    if (Date.now() < deadline) {
      const now = new Date();
      const [prunedVerifications, prunedSessions] = await Promise.all([
        db
          .delete(schema.verifications)
          .where(lt(schema.verifications.expiresAt, now))
          .returning({ id: schema.verifications.id }),
        db
          .delete(schema.sessions)
          .where(lt(schema.sessions.expiresAt, now))
          .returning({ id: schema.sessions.id }),
      ]);
      tokensPruned = prunedVerifications.length + prunedSessions.length;
    }

    const finishedAt = new Date();
    const runId = `cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const summary = `Maintenance complete: ${processedJobs} jobs processed, ${interventionsCreated} interventions created, ${remindersSent} session reminders sent, ${tokensPruned} expired tokens/sessions pruned.`;

    await db.insert(schema.cronRuns).values({
      id: runId,
      jobName: "platform-maintenance",
      triggerSource: params.triggerSource,
      status: "completed",
      processedJobs,
      interventionsCreated,
      remindersSent,
      tokensPruned,
      summary,
      details: {
        actorId: params.actorId || null,
        maxDurationMs,
      },
      startedAt,
      finishedAt,
    });

    await db.insert(schema.auditLogs).values({
      id: `audit-cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actorId: params.actorId || null,
      actorName: params.actorName || "QbitX Cron Worker",
      actorRole: params.actorId ? "admin" : "system",
      actionType: "CRON_MAINTENANCE_RUN",
      targetType: "cron_run",
      targetId: runId,
      details: summary,
    });

    logger.info("Scheduled maintenance run completed", {
      route: "/api/cron/run",
      runId,
      triggerSource: params.triggerSource,
      processedJobs,
      interventionsCreated,
      remindersSent,
      tokensPruned,
    });

    return {
      id: runId,
      jobName: "platform-maintenance",
      triggerSource: params.triggerSource,
      status: "completed",
      processedJobs,
      interventionsCreated,
      remindersSent,
      tokensPruned,
      summary,
      startedAt,
      finishedAt,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
    };
  } catch (err) {
    logger.error("Scheduled maintenance run failed", {
      route: "/api/cron/run",
      triggerSource: params.triggerSource,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
