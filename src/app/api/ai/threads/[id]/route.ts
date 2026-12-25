import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { handleApiError } from "@/server/http/api-error";

const patchThreadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z.enum(["standard", "agent"]).optional(),
  contextTitle: z.string().trim().max(120).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id } = await params;

    const convRows = await db
      .select()
      .from(schema.aiConversations)
      .where(
        and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, user.id))
      )
      .limit(1);

    if (convRows.length === 0) {
      return NextResponse.json({ success: false, error: "Thread not found" }, { status: 404 });
    }

    const conv = convRows[0];
    const [messages, memoryRows] = await Promise.all([
      db
        .select()
        .from(schema.aiMessages)
        .where(eq(schema.aiMessages.conversationId, id))
        .orderBy(asc(schema.aiMessages.createdAt)),
      db
        .select()
        .from(schema.aiSessionMemories)
        .where(eq(schema.aiSessionMemories.conversationId, id))
        .limit(1),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        thread: {
          id: conv.id,
          title: conv.title,
          mode: (conv.mode === "agent" ? "agent" : "standard") as "standard" | "agent",
          courseId: conv.courseId,
          lessonId: conv.lessonId,
          contextTitle: conv.contextTitle || null,
          createdAt: conv.createdAt.toISOString(),
          updatedAt: conv.updatedAt.toISOString(),
        },
        messages: messages.map((m) => ({
          id: m.id,
          conversationId: m.conversationId,
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
          metadata: m.metadata || null,
          createdAt: m.createdAt.toISOString(),
        })),
        memory: memoryRows[0]
          ? {
              id: memoryRows[0].id,
              summaryText: memoryRows[0].summaryText,
              condensedTurnsCount: memoryRows[0].condensedTurnsCount,
              tokenEstimate: memoryRows[0].tokenEstimate,
              updatedAt: memoryRows[0].updatedAt.toISOString(),
            }
          : null,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/ai/threads/[id] GET");
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id } = await params;
    const body = await request.json();
    const validated = patchThreadSchema.parse(body);

    const existing = await db
      .select({ id: schema.aiConversations.id })
      .from(schema.aiConversations)
      .where(
        and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, user.id))
      )
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Thread not found" }, { status: 404 });
    }

    const [updated] = await db
      .update(schema.aiConversations)
      .set({
        ...(validated.title !== undefined ? { title: validated.title } : {}),
        ...(validated.mode !== undefined ? { mode: validated.mode } : {}),
        ...(validated.contextTitle !== undefined
          ? { contextTitle: validated.contextTitle }
          : {}),
        updatedAt: new Date(),
      })
      .where(
        and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, user.id))
      )
      .returning();

    return NextResponse.json({
      success: true,
      data: {
        id: updated.id,
        title: updated.title,
        mode: (updated.mode === "agent" ? "agent" : "standard") as "standard" | "agent",
        contextTitle: updated.contextTitle || null,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/ai/threads/[id] PATCH");
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireUser();
    const { id } = await params;

    const deleted = await db
      .delete(schema.aiConversations)
      .where(
        and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, user.id))
      )
      .returning({ id: schema.aiConversations.id });

    if (deleted.length === 0) {
      return NextResponse.json({ success: false, error: "Thread not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return handleApiError(error, "/api/ai/threads/[id] DELETE");
  }
}
