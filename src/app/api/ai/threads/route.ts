import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { handleApiError } from "@/server/http/api-error";

const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z.enum(["standard", "agent"]).optional().default("standard"),
  courseId: z.string().optional(),
  lessonId: z.string().optional(),
  contextTitle: z.string().trim().max(120).optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const conversations = await db
      .select()
      .from(schema.aiConversations)
      .where(eq(schema.aiConversations.userId, user.id))
      .orderBy(desc(schema.aiConversations.updatedAt))
      .limit(60);

    if (conversations.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const ids = conversations.map((c) => c.id);
    const messages = await db
      .select({
        conversationId: schema.aiMessages.conversationId,
        content: schema.aiMessages.content,
        role: schema.aiMessages.role,
        createdAt: schema.aiMessages.createdAt,
      })
      .from(schema.aiMessages)
      .where(inArray(schema.aiMessages.conversationId, ids))
      .orderBy(desc(schema.aiMessages.createdAt));

    const statsByConv = new Map<
      string,
      { count: number; lastPreview: string; lastRole: string }
    >();

    for (const m of messages) {
      const existing = statsByConv.get(m.conversationId);
      if (existing) {
        existing.count += 1;
      } else {
        const preview = m.content.replace(/\s+/g, " ").trim().slice(0, 110);
        statsByConv.set(m.conversationId, {
          count: 1,
          lastPreview: preview,
          lastRole: m.role,
        });
      }
    }

    const data = conversations.map((c) => {
      const st = statsByConv.get(c.id);
      return {
        id: c.id,
        title: c.title,
        mode: (c.mode === "agent" ? "agent" : "standard") as "standard" | "agent",
        courseId: c.courseId,
        lessonId: c.lessonId,
        contextTitle: c.contextTitle || null,
        messageCount: st?.count ?? 0,
        lastMessagePreview: st?.lastPreview || "",
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, "/api/ai/threads GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const raw = await request.json().catch(() => ({}));
    const validated = createThreadSchema.parse(raw);
    const now = new Date();
    const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const [created] = await db
      .insert(schema.aiConversations)
      .values({
        id,
        userId: user.id,
        title: validated.title || "New Conversation",
        mode: validated.mode,
        contextTitle: validated.contextTitle || null,
        courseId: validated.courseId || null,
        lessonId: validated.lessonId || null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json(
      {
        success: true,
        data: {
          id: created.id,
          title: created.title,
          mode: (created.mode === "agent" ? "agent" : "standard") as "standard" | "agent",
          courseId: created.courseId,
          lessonId: created.lessonId,
          contextTitle: created.contextTitle || null,
          messageCount: 0,
          lastMessagePreview: "",
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "/api/ai/threads POST");
  }
}
