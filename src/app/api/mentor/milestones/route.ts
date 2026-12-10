import { NextRequest, NextResponse } from "next/server";
import { requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq, ne } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET(request: NextRequest) {
  try {
    await requireMentor();
    const statusFilter = new URL(request.url).searchParams.get("status") || "all";

    const rows = await db
      .select({
        id: schema.studentMilestoneProgress.id,
        projectId: schema.projects.id,
        projectTitle: schema.projects.title,
        milestoneId: schema.projectMilestones.id,
        milestoneTitle: schema.projectMilestones.title,
        orderIndex: schema.projectMilestones.orderIndex,
        studentId: schema.users.id,
        studentName: schema.users.name,
        studentEmail: schema.users.email,
        studentImage: schema.users.image,
        status: schema.studentMilestoneProgress.status,
        checklistCompleted: schema.studentMilestoneProgress.checklistCompleted,
        prUrl: schema.studentMilestoneProgress.prUrl,
        submissionNotes: schema.studentMilestoneProgress.submissionNotes,
        mentorFeedback: schema.studentMilestoneProgress.mentorFeedback,
        reviewedBy: schema.studentMilestoneProgress.reviewedBy,
        updatedAt: schema.studentMilestoneProgress.updatedAt,
      })
      .from(schema.studentMilestoneProgress)
      .innerJoin(
        schema.projectMilestones,
        eq(schema.studentMilestoneProgress.milestoneId, schema.projectMilestones.id)
      )
      .innerJoin(schema.projects, eq(schema.studentMilestoneProgress.projectId, schema.projects.id))
      .innerJoin(schema.users, eq(schema.studentMilestoneProgress.userId, schema.users.id))
      .where(
        statusFilter !== "all"
          ? eq(schema.studentMilestoneProgress.status, statusFilter)
          : ne(schema.studentMilestoneProgress.status, "not_started")
      )
      .orderBy(desc(schema.studentMilestoneProgress.updatedAt));

    const statusOrder: Record<string, number> = {
      submitted: 0,
      changes_requested: 1,
      in_progress: 2,
      approved: 3,
    };

    rows.sort((a, b) => {
      const rankDiff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return NextResponse.json({
      success: true,
      data: rows,
      counts: {
        submitted: rows.filter((r) => r.status === "submitted").length,
        approved: rows.filter((r) => r.status === "approved").length,
        changesRequested: rows.filter((r) => r.status === "changes_requested").length,
      },
    });
  } catch (error: unknown) {
    return handleApiError(error, "/api/mentor/milestones GET");
  }
}
