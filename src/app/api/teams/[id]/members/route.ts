import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const joinTeamSchema = z.object({
  role: z.string().max(60).optional().default("Developer"),
});

async function syncTeamMembersCache(teamId: string) {
  const rows = await db
    .select({
      userId: schema.capstoneTeamMembers.userId,
      role: schema.capstoneTeamMembers.role,
      name: schema.users.name,
      avatar: schema.users.image,
    })
    .from(schema.capstoneTeamMembers)
    .innerJoin(schema.users, eq(schema.capstoneTeamMembers.userId, schema.users.id))
    .where(eq(schema.capstoneTeamMembers.teamId, teamId));

  const membersJson = rows.map((r) => ({
    userId: r.userId,
    name: r.name,
    role: r.role,
    ...(r.avatar ? { avatar: r.avatar } : {}),
  }));

  await db
    .update(schema.capstoneTeams)
    .set({
      members: membersJson,
      lastActivityAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(schema.capstoneTeams.id, teamId));

  return membersJson;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id: teamId } = await params;

    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const validated = joinTeamSchema.parse(body);

    const team = await db
      .select()
      .from(schema.capstoneTeams)
      .where(eq(schema.capstoneTeams.id, teamId))
      .limit(1);

    if (team.length === 0) {
      return NextResponse.json({ success: false, error: "Team not found" }, { status: 404 });
    }

    const currentMembers = await db
      .select()
      .from(schema.capstoneTeamMembers)
      .where(eq(schema.capstoneTeamMembers.teamId, teamId));

    const alreadyMember = currentMembers.some((m) => m.userId === user.id);
    if (!alreadyMember && currentMembers.length >= 5) {
      return NextResponse.json(
        { success: false, error: "This engineering squad is already at max capacity (5 members)." },
        { status: 400 }
      );
    }

    if (!alreadyMember) {
      await db.insert(schema.capstoneTeamMembers).values({
        id: `ctm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        teamId,
        userId: user.id,
        role: validated.role,
      });
    }

    const synced = await syncTeamMembersCache(teamId);
    return NextResponse.json({ success: true, data: { teamId, members: synced } });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/members POST");
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id: teamId } = await params;

    await db
      .delete(schema.capstoneTeamMembers)
      .where(
        and(
          eq(schema.capstoneTeamMembers.teamId, teamId),
          eq(schema.capstoneTeamMembers.userId, user.id)
        )
      );

    const synced = await syncTeamMembersCache(teamId);
    return NextResponse.json({ success: true, data: { teamId, members: synced } });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/members DELETE");
  }
}
