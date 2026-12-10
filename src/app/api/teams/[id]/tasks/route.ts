import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createTaskSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(600).optional(),
  status: z.enum(["todo", "in_progress", "in_review", "done"]).optional().default("todo"),
  assigneeName: z.string().max(100).optional(),
  prUrl: z.string().url().optional().or(z.literal("")),
  milestoneTag: z.string().max(60).optional(),
});

const patchTaskSchema = z.object({
  taskId: z.string().min(1),
  status: z.enum(["todo", "in_progress", "in_review", "done"]).optional(),
  prUrl: z.string().url().optional().or(z.literal("")),
  assigneeName: z.string().max(100).optional(),
});

async function recomputeTeamProgress(teamId: string) {
  const tasks = await db
    .select({ status: schema.capstoneTeamTasks.status })
    .from(schema.capstoneTeamTasks)
    .where(eq(schema.capstoneTeamTasks.teamId, teamId));

  if (tasks.length === 0) return;
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const progressPercent = Math.round((doneCount / tasks.length) * 100);
  await db
    .update(schema.capstoneTeams)
    .set({
      progressPercent,
      lastActivityAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(schema.capstoneTeams.id, teamId));
}

async function ensureMemberOrPrivileged(teamId: string, userId: string, role: string) {
  if (role === "mentor" || role === "admin" || role === "super_admin") return true;
  const member = await db
    .select({ id: schema.capstoneTeamMembers.id })
    .from(schema.capstoneTeamMembers)
    .where(
      and(
        eq(schema.capstoneTeamMembers.teamId, teamId),
        eq(schema.capstoneTeamMembers.userId, userId)
      )
    )
    .limit(1);
  return member.length > 0;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id: teamId } = await params;

    const tasks = await db
      .select()
      .from(schema.capstoneTeamTasks)
      .where(eq(schema.capstoneTeamTasks.teamId, teamId))
      .orderBy(desc(schema.capstoneTeamTasks.createdAt));

    return NextResponse.json({ success: true, data: tasks });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/tasks GET");
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id: teamId } = await params;
    const body = await request.json();
    const validated = createTaskSchema.parse(body);

    const allowed = await ensureMemberOrPrivileged(teamId, user.id, user.role);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Join the team before creating sprint tasks." },
        { status: 403 }
      );
    }

    const now = new Date();
    const [created] = await db
      .insert(schema.capstoneTeamTasks)
      .values({
        id: `ctt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        teamId,
        title: validated.title,
        description: validated.description || null,
        status: validated.status,
        assigneeId: user.id,
        assigneeName: validated.assigneeName || user.name,
        prUrl: validated.prUrl || null,
        milestoneTag: validated.milestoneTag || "Sprint",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await recomputeTeamProgress(teamId);
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/tasks POST");
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id: teamId } = await params;
    const body = await request.json();
    const validated = patchTaskSchema.parse(body);

    const allowed = await ensureMemberOrPrivileged(teamId, user.id, user.role);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Join the team before updating sprint tasks." },
        { status: 403 }
      );
    }

    const [updated] = await db
      .update(schema.capstoneTeamTasks)
      .set({
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.prUrl !== undefined ? { prUrl: validated.prUrl || null } : {}),
        ...(validated.assigneeName ? { assigneeName: validated.assigneeName } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.capstoneTeamTasks.id, validated.taskId),
          eq(schema.capstoneTeamTasks.teamId, teamId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    }

    await recomputeTeamProgress(teamId);
    return NextResponse.json({ success: true, data: updated });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/tasks PATCH");
  }
}
