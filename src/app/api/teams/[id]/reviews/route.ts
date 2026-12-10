import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createReviewSchema = z.object({
  taskId: z.string().optional(),
  targetSubmissionUrl: z.string().url("Valid PR or demo URL required").optional().or(z.literal("")),
  rating: z.number().int().min(1).max(5).default(5),
  comment: z.string().min(5, "Peer review feedback must be at least 5 characters").max(1000),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id: teamId } = await params;

    const reviews = await db
      .select()
      .from(schema.peerReviews)
      .where(eq(schema.peerReviews.teamId, teamId))
      .orderBy(desc(schema.peerReviews.createdAt));

    return NextResponse.json({ success: true, data: reviews });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/reviews GET");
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
    const validated = createReviewSchema.parse(body);

    const [created] = await db
      .insert(schema.peerReviews)
      .values({
        id: `pr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        teamId,
        taskId: validated.taskId || null,
        reviewerId: user.id,
        reviewerName: user.name,
        targetSubmissionUrl: validated.targetSubmissionUrl || null,
        rating: validated.rating,
        comment: validated.comment,
        createdAt: new Date(),
      })
      .returning();

    await db
      .update(schema.capstoneTeams)
      .set({ lastActivityAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.capstoneTeams.id, teamId));

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: unknown) {
    return handleApiError(error, "/api/teams/[id]/reviews POST");
  }
}
