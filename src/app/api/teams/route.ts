import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createTeamSchema = z.object({
  name: z.string().min(2).max(80),
  projectId: z.string().optional(),
  projectTitle: z.string().min(3).max(160),
  cohort: z.string().max(60).optional().default("QbitX-2026-Dhaka"),
  repoUrl: z.string().url("Valid repository URL required").optional().or(z.literal("")),
  role: z.string().max(60).optional().default("Team Lead"),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const [teams, memberRows, taskRows, reviewRows] = await Promise.all([
      db.select().from(schema.capstoneTeams).orderBy(desc(schema.capstoneTeams.updatedAt)),
      db
        .select({
          teamId: schema.capstoneTeamMembers.teamId,
          userId: schema.capstoneTeamMembers.userId,
          role: schema.capstoneTeamMembers.role,
          joinedAt: schema.capstoneTeamMembers.joinedAt,
          name: schema.users.name,
          image: schema.users.image,
        })
        .from(schema.capstoneTeamMembers)
        .innerJoin(schema.users, eq(schema.capstoneTeamMembers.userId, schema.users.id)),
      db.select().from(schema.capstoneTeamTasks),
      db.select({ id: schema.peerReviews.id, teamId: schema.peerReviews.teamId }).from(schema.peerReviews),
    ]);

    const enriched = teams.map((team) => {
      const relationalMembers = memberRows.filter((m) => m.teamId === team.id);
      const fallbackMembers = team.members || [];
      const resolvedMembers =
        relationalMembers.length > 0
          ? relationalMembers.map((m) => ({
              userId: m.userId,
              name: m.name,
              role: m.role,
              avatar: m.image || undefined,
            }))
          : fallbackMembers;

      const tasks = taskRows.filter((t) => t.teamId === team.id);
      const reviewsCount = reviewRows.filter((r) => r.teamId === team.id).length;

      return {
        ...team,
        members: resolvedMembers,
        isMember:
          relationalMembers.some((m) => m.userId === user.id) ||
          fallbackMembers.some((m) => m.userId === user.id),
        taskStats: {
          total: tasks.length,
          todo: tasks.filter((t) => t.status === "todo").length,
          inProgress: tasks.filter((t) => t.status === "in_progress").length,
          inReview: tasks.filter((t) => t.status === "in_review").length,
          done: tasks.filter((t) => t.status === "done").length,
        },
        peerReviewsCount: reviewsCount,
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = createTeamSchema.parse(body);

    const teamId = `team-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date();
    const initialMember = {
      userId: user.id,
      name: user.name,
      role: validated.role,
      avatar: user.image || undefined,
    };

    const [created] = await db
      .insert(schema.capstoneTeams)
      .values({
        id: teamId,
        name: validated.name,
        projectId: validated.projectId || null,
        projectTitle: validated.projectTitle,
        cohort: validated.cohort,
        members: [initialMember],
        progressPercent: 10,
        sprintStage: "Planning",
        status: "on_track",
        repoUrl: validated.repoUrl || null,
        lastActivityAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await db.insert(schema.capstoneTeamMembers).values({
      id: `ctm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      teamId,
      userId: user.id,
      role: validated.role,
      joinedAt: now,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams POST");
  }
}
