import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { handleApiError } from "@/server/http/api-error";

const feedbackSchema = z.object({
  messageId: z.string().min(1),
  feedback: z.enum(["liked", "disliked"]).nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const { messageId, feedback } = feedbackSchema.parse(body);

    const rows = await db
      .select({
        id: schema.aiMessages.id,
        metadata: schema.aiMessages.metadata,
        ownerId: schema.aiConversations.userId,
      })
      .from(schema.aiMessages)
      .innerJoin(
        schema.aiConversations,
        eq(schema.aiMessages.conversationId, schema.aiConversations.id)
      )
      .where(
        and(eq(schema.aiMessages.id, messageId), eq(schema.aiConversations.userId, user.id))
      )
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: "Message not found" }, { status: 404 });
    }

    const nextMeta = {
      ...(rows[0].metadata || {}),
      feedback,
    };

    await db
      .update(schema.aiMessages)
      .set({ metadata: nextMeta })
      .where(eq(schema.aiMessages.id, messageId));

    return NextResponse.json({
      success: true,
      data: { messageId, feedback },
    });
  } catch (error) {
    return handleApiError(error, "/api/ai/feedback POST");
  }
}
