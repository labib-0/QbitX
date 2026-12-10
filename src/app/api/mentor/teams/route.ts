import { NextRequest, NextResponse } from "next/server";
import { requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const patchTeamSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["on_track", "at_risk", "blocked", "completed"]).optional(),
  progressPercent: z.number().int().min(0).max(100).optional(),
  sprintStage: z.string().min(2).max(80).optional(),
  mentorFeedback: z.string().max(1000).optional(),
});

export async function GET() {
  try {
    await requireMentor();

    const [teams, taskRows, reviewRows, memberRows] = await Promise.all([
      db.select().from(schema.capstoneTeams).orderBy(desc(schema.capstoneTeams.updatedAt)),
      db.select({ teamId: schema.capstoneTeamTasks.teamId, status: schema.capstoneTeamTasks.status }).from(schema.capstoneTeamTasks),
      db.select({ teamId: schema.peerReviews.teamId }).from(schema.peerReviews),
      db
        .select({
          teamId: schema.capstoneTeamMembers.teamId,
          userId: schema.capstoneTeamMembers.userId,
          role: schema.capstoneTeamMembers.role,
          name: schema.users.name,
        })
        .from(schema.capstoneTeamMembers)
        .innerJoin(schema.users, eq(schema.capstoneTeamMembers.userId, schema.users.id)),
    ]);

    const enriched = teams.map((t) => {
      const teamTasks = taskRows.filter((task) => task.teamId === t.id);
      const relMembers = memberRows.filter((m) => m.teamId === t.id);
      return {
        ...t,
        members:
          relMembers.length > 0
            ? relMembers.map((m) => ({ userId: m.userId, name: m.name, role: m.role }))
            : t.members,
        taskCount: teamTasks.length,
        doneTaskCount: teamTasks.filter((task) => task.status === "done").length,
        peerReviewsCount: reviewRows.filter((r) => r.teamId === t.id).length,
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (error) {
    return handleApiError(error, "/api/mentor/teams");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = patchTeamSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.capstoneTeams)
      .where(eq(schema.capstoneTeams.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Team not found" }, { status: 404 });
    }

    const now = new Date();
    const [updated] = await db
      .update(schema.capstoneTeams)
      .set({
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.progressPercent !== undefined ? { progressPercent: validated.progressPercent } : {}),
        ...(validated.sprintStage ? { sprintStage: validated.sprintStage } : {}),
        ...(validated.mentorFeedback !== undefined ? { mentorFeedback: validated.mentorFeedback } : {}),
        lastActivityAt: now,
        updatedAt: now,
      })
      .where(eq(schema.capstoneTeams.id, validated.id))
      .returning();

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: mentorCtx.user.id,
      actorName: mentorCtx.user.name,
      actorRole: mentorCtx.user.role,
      actionType: "TEAM_SUPERVISION_UPDATED",
      action: "TEAM_SUPERVISION_UPDATED",
      targetId: updated.id,
      targetType: "capstone_team",
      details: `Mentor updated '${updated.name}' status=${updated.status}, progress=${updated.progressPercent}%`,
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/mentor/teams");
  }
}
