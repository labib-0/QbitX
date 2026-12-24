import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { RouterChatMessage } from "@/lib/ai/types";

export interface PreparedConversation {
  conversationId: string;
  history: RouterChatMessage[];
}

export class ConversationNotFoundError extends Error {
  constructor(message = "Conversation not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export async function prepareUserConversation(params: {
  userId: string;
  conversationId?: string;
  prompt: string;
}): Promise<PreparedConversation> {
  let conversationId = params.conversationId;
  let history: RouterChatMessage[] = [];

  if (conversationId) {
    const owned = await db
      .select({ id: schema.aiConversations.id })
      .from(schema.aiConversations)
      .where(
        and(
          eq(schema.aiConversations.id, conversationId),
          eq(schema.aiConversations.userId, params.userId)
        )
      )
      .limit(1);

    if (owned.length === 0) {
      throw new ConversationNotFoundError("Conversation not found");
    }

    const pastMessages = await db
      .select()
      .from(schema.aiMessages)
      .where(eq(schema.aiMessages.conversationId, conversationId))
      .orderBy(asc(schema.aiMessages.createdAt))
      .limit(20);

    history = pastMessages.map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant" | "system",
      content: m.content,
    }));
  } else {
    conversationId = `conv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const title =
      params.prompt.length > 35
        ? `${params.prompt.substring(0, 35)}...`
        : params.prompt;

    await db.insert(schema.aiConversations).values({
      id: conversationId,
      userId: params.userId,
      title,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  await db.insert(schema.aiMessages).values({
    id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    conversationId,
    role: "user",
    content: params.prompt,
    createdAt: new Date(),
  });

  return { conversationId, history };
}

export async function appendAssistantMessage(
  conversationId: string,
  content: string
): Promise<void> {
  if (!content.trim()) return;
  await db.insert(schema.aiMessages).values({
    id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    conversationId,
    role: "assistant",
    content,
    createdAt: new Date(),
  });
}
