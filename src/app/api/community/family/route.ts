import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createCheckinSchema = z.object({
  message: z.string().min(3).max(600),
  mood: z.enum(["focused", "energized", "debugging", "celebrating"]).default("focused"),
  track: z.string().max(120).optional(),
});

const patchCheckinSchema = z.object({
  id: z.string().min(1),
  message: z.string().min(3).max(600).optional(),
  mood: z.enum(["focused", "energized", "debugging", "celebrating"]).optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const [myProfiles, mentors, peers, checkins] = await Promise.all([
      db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, user.id)).limit(1),
      db
        .select({
          id: schema.mentorProfiles.id,
          userId: schema.mentorProfiles.userId,
          fullName: schema.mentorProfiles.fullName,
          name: schema.users.name,
          headline: schema.mentorProfiles.headline,
          expertise: schema.mentorProfiles.expertise,
          company: schema.mentorProfiles.company,
          companyOrUniversity: schema.mentorProfiles.companyOrUniversity,
          meetingLink: schema.mentorProfiles.meetingLink,
          image: schema.users.image,
        })
        .from(schema.mentorProfiles)
        .innerJoin(schema.users, eq(schema.mentorProfiles.userId, schema.users.id))
        .where(eq(schema.mentorProfiles.isApproved, true)),
      db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          image: schema.users.image,
          university: schema.studentProfiles.university,
          track: schema.studentProfiles.track,
          xp: schema.studentProfiles.xp,
          level: schema.studentProfiles.level,
        })
        .from(schema.users)
        .leftJoin(schema.studentProfiles, eq(schema.users.id, schema.studentProfiles.userId))
        .where(eq(schema.users.role, "student"))
        .limit(12),
      db
        .select()
        .from(schema.familyCheckins)
        .orderBy(desc(schema.familyCheckins.createdAt))
        .limit(25),
    ]);

    const myTrack = myProfiles[0]?.track || "Full-Stack Web & AI Engineering";

    return NextResponse.json({
      success: true,
      data: {
        track: myTrack,
        mentors,
        peers: peers.filter((p: { id: string }) => p.id !== user.id).slice(0, 8),
        checkins,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/community/family GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = createCheckinSchema.parse(body);

    const profiles = await db
      .select({ track: schema.studentProfiles.track })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, user.id))
      .limit(1);

    const track = validated.track || profiles[0]?.track || "Full-Stack Web & AI Engineering";

    const [created] = await db
      .insert(schema.familyCheckins)
      .values({
        id: `fchk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        userName: user.name,
        track,
        message: validated.message.trim(),
        mood: validated.mood,
      })
      .returning();

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/community/family POST");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = patchCheckinSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.familyCheckins)
      .where(eq(schema.familyCheckins.id, validated.id))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Check-in not found" }, { status: 404 });
    }
    if (existing[0].userId !== user.id && !["admin", "super_admin"].includes(user.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [updated] = await db
      .update(schema.familyCheckins)
      .set({
        ...(validated.message ? { message: validated.message.trim() } : {}),
        ...(validated.mood ? { mood: validated.mood } : {}),
      })
      .where(eq(schema.familyCheckins.id, validated.id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/community/family PATCH");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Check-in id is required" }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(schema.familyCheckins)
      .where(eq(schema.familyCheckins.id, id))
      .limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Check-in not found" }, { status: 404 });
    }
    if (existing[0].userId !== user.id && !["admin", "super_admin"].includes(user.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    await db.delete(schema.familyCheckins).where(eq(schema.familyCheckins.id, id));
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return handleApiError(error, "/api/community/family DELETE");
  }
}
