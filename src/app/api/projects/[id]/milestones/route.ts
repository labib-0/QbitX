import { NextRequest, NextResponse } from "next/server";
import { requireUser, requireRole } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { syncProjectApprovalReadiness } from "@/server/career/readiness-sync";
import { publishRealtimeEvent } from "@/server/realtime/broker";

const postMilestoneSchema = z.object({
  milestoneId: z.string().min(1),
  checklistCompleted: z.array(z.string()).optional().default([]),
  prUrl: z.string().url("Valid PR or commit URL required").optional().or(z.literal("")),
  submissionNotes: z.string().max(1000).optional(),
  submitForReview: z.boolean().optional().default(true),
});

const patchMilestoneSchema = z.object({
  milestoneId: z.string().min(1),
  studentId: z.string().min(1),
  status: z.enum(["approved", "changes_requested"]),
  mentorFeedback: z.string().min(3).max(1000),
  endorseSkills: z.boolean().optional().default(false),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id: projectId } = await params;
    const requestedStudentId = new URL(request.url).searchParams.get("studentId");

    const isPrivileged =
      user.role === "mentor" || user.role === "admin" || user.role === "super_admin";
    const targetUserId = isPrivileged && requestedStudentId ? requestedStudentId : user.id;

    const [milestones, progressRows] = await Promise.all([
      db
        .select()
        .from(schema.projectMilestones)
        .where(eq(schema.projectMilestones.projectId, projectId))
        .orderBy(asc(schema.projectMilestones.orderIndex)),
      db
        .select()
        .from(schema.studentMilestoneProgress)
        .where(
          and(
            eq(schema.studentMilestoneProgress.projectId, projectId),
            eq(schema.studentMilestoneProgress.userId, targetUserId)
          )
        ),
    ]);

    const progressMap = new Map(progressRows.map((p) => [p.milestoneId, p]));

    const enriched = milestones.map((m) => {
      const prog = progressMap.get(m.id);
      return {
        ...m,
        progress: prog
          ? {
              status: prog.status,
              checklistCompleted: prog.checklistCompleted || [],
              prUrl: prog.prUrl,
              submissionNotes: prog.submissionNotes,
              mentorFeedback: prog.mentorFeedback,
              reviewedBy: prog.reviewedBy,
              updatedAt: prog.updatedAt,
            }
          : {
              status: "not_started",
              checklistCompleted: [],
              prUrl: null,
              submissionNotes: null,
              mentorFeedback: null,
              reviewedBy: null,
              updatedAt: null,
            },
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (error: unknown) {
    return handleApiError(error, "/api/projects/[id]/milestones GET");
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id: projectId } = await params;
    const body = await request.json();
    const validated = postMilestoneSchema.parse(body);

    const milestoneRows = await db
      .select()
      .from(schema.projectMilestones)
      .where(
        and(
          eq(schema.projectMilestones.id, validated.milestoneId),
          eq(schema.projectMilestones.projectId, projectId)
        )
      )
      .limit(1);

    if (milestoneRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Milestone not found for this project" },
        { status: 404 }
      );
    }

    // Ensure project enrollment exists
    const existingEnroll = await db
      .select()
      .from(schema.projectEnrollments)
      .where(
        and(
          eq(schema.projectEnrollments.userId, user.id),
          eq(schema.projectEnrollments.projectId, projectId)
        )
      )
      .limit(1);

    if (existingEnroll.length === 0) {
      await db
        .insert(schema.projectEnrollments)
        .values({
          id: `penr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          projectId,
          status: "in_progress",
          currentMilestone: milestoneRows[0].orderIndex || 1,
        })
        .onConflictDoNothing();
    }

    const existingProg = await db
      .select()
      .from(schema.studentMilestoneProgress)
      .where(
        and(
          eq(schema.studentMilestoneProgress.userId, user.id),
          eq(schema.studentMilestoneProgress.milestoneId, validated.milestoneId)
        )
      )
      .limit(1);

    const nextStatus = validated.submitForReview ? "submitted" : "in_progress";
    const now = new Date();
    let record;

    if (existingProg.length > 0) {
      const [updated] = await db
        .update(schema.studentMilestoneProgress)
        .set({
          status: nextStatus,
          checklistCompleted: validated.checklistCompleted,
          prUrl: validated.prUrl || null,
          submissionNotes: validated.submissionNotes || null,
          updatedAt: now,
        })
        .where(eq(schema.studentMilestoneProgress.id, existingProg[0].id))
        .returning();
      record = updated;
    } else {
      const [created] = await db
        .insert(schema.studentMilestoneProgress)
        .values({
          id: `msp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          projectId,
          milestoneId: validated.milestoneId,
          status: nextStatus,
          checklistCompleted: validated.checklistCompleted,
          prUrl: validated.prUrl || null,
          submissionNotes: validated.submissionNotes || null,
          updatedAt: now,
        })
        .returning();
      record = created;
    }

    return NextResponse.json({
      success: true,
      message: validated.submitForReview
        ? "Milestone deliverable submitted for mentor review."
        : "Milestone checklist progress saved.",
      data: record,
    });
  } catch (error: unknown) {
    return handleApiError(error, "/api/projects/[id]/milestones POST");
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const mentorCtx = await requireRole(["mentor", "admin", "super_admin"]);
    const { id: projectId } = await params;
    const body = await request.json();
    const validated = patchMilestoneSchema.parse(body);

    const existingProg = await db
      .select()
      .from(schema.studentMilestoneProgress)
      .where(
        and(
          eq(schema.studentMilestoneProgress.userId, validated.studentId),
          eq(schema.studentMilestoneProgress.projectId, projectId),
          eq(schema.studentMilestoneProgress.milestoneId, validated.milestoneId)
        )
      )
      .limit(1);

    const now = new Date();
    let updatedRecord;

    if (existingProg.length > 0) {
      const [updated] = await db
        .update(schema.studentMilestoneProgress)
        .set({
          status: validated.status,
          mentorFeedback: validated.mentorFeedback,
          reviewedBy: mentorCtx.user.name,
          updatedAt: now,
        })
        .where(eq(schema.studentMilestoneProgress.id, existingProg[0].id))
        .returning();
      updatedRecord = updated;
    } else {
      const [created] = await db
        .insert(schema.studentMilestoneProgress)
        .values({
          id: `msp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: validated.studentId,
          projectId,
          milestoneId: validated.milestoneId,
          status: validated.status,
          mentorFeedback: validated.mentorFeedback,
          reviewedBy: mentorCtx.user.name,
          updatedAt: now,
        })
        .returning();
      updatedRecord = created;
    }

    if (validated.status === "approved") {
      const [allMilestones, approvedProg] = await Promise.all([
        db
          .select({ id: schema.projectMilestones.id })
          .from(schema.projectMilestones)
          .where(eq(schema.projectMilestones.projectId, projectId)),
        db
          .select({ id: schema.studentMilestoneProgress.id })
          .from(schema.studentMilestoneProgress)
          .where(
            and(
              eq(schema.studentMilestoneProgress.userId, validated.studentId),
              eq(schema.studentMilestoneProgress.projectId, projectId),
              eq(schema.studentMilestoneProgress.status, "approved")
            )
          ),
      ]);

      const totalCount = Math.max(1, allMilestones.length);
      const nextMilestoneNum = Math.min(totalCount, approvedProg.length + 1);
      const allDone = approvedProg.length >= allMilestones.length && allMilestones.length > 0;

      await db
        .update(schema.projectEnrollments)
        .set({
          currentMilestone: nextMilestoneNum,
          ...(allDone ? { status: "completed", completedAt: now } : {}),
        })
        .where(
          and(
            eq(schema.projectEnrollments.userId, validated.studentId),
            eq(schema.projectEnrollments.projectId, projectId)
          )
        );

      if (allDone || validated.endorseSkills) {
        await syncProjectApprovalReadiness({
          userId: validated.studentId,
          projectId,
          reviewerName: mentorCtx.user.name,
          score: 92,
        });
      }
    }

    const notifId = `notif-ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const notifTitle =
      validated.status === "approved"
        ? "Project Milestone Approved"
        : "Milestone Revisions Requested";

    await db.insert(schema.notifications).values({
      id: notifId,
      userId: validated.studentId,
      title: notifTitle,
      message: validated.mentorFeedback,
      type: "assessment",
      link: `/student/dashboard?tab=Projects`,
    });

    publishRealtimeEvent({
      type: "notification:new",
      targetUserId: validated.studentId,
      payload: {
        id: notifId,
        title: notifTitle,
        message: validated.mentorFeedback,
        type: "assessment",
        link: "/student/dashboard?tab=Projects",
      },
    });

    return NextResponse.json({ success: true, data: updatedRecord });
  } catch (error: unknown) {
    return handleApiError(error, "/api/projects/[id]/milestones PATCH");
  }
}
