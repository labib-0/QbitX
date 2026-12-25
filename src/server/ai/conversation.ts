import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import type { AIMessageMetadata } from "@/server/db/schema";
import type { RouterChatMessage } from "@/lib/ai/types";
import { deriveThreadTitle } from "./memory";

export interface PreparedConversation {
  conversationId: string;
  history: RouterChatMessage[];
  mode: "standard" | "agent";
  title: string;
  contextTitle: string | null;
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
  mode?: "standard" | "agent";
  courseId?: string;
  lessonId?: string;
  contextTitle?: string;
  pageContext?: AIMessageMetadata["pageContext"];
}): Promise<PreparedConversation> {
  let conversationId = params.conversationId;
  let history: RouterChatMessage[] = [];
  let title = deriveThreadTitle(params.prompt);
  const mode: "standard" | "agent" = params.mode || "standard";
  let contextTitle: string | null = params.contextTitle?.trim() || null;
  const now = new Date();

  if (conversationId) {
    const owned = await db
      .select({
        id: schema.aiConversations.id,
        title: schema.aiConversations.title,
        mode: schema.aiConversations.mode,
        contextTitle: schema.aiConversations.contextTitle,
      })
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

    const row = owned[0];
    title = row.title;
    contextTitle = contextTitle || row.contextTitle || null;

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

    // Auto-title empty newly created threads from the first user prompt
    const shouldRetitle =
      pastMessages.length === 0 &&
      (row.title === "New Conversation" || row.title === "New Chat");

    await db
      .update(schema.aiConversations)
      .set({
        ...(shouldRetitle ? { title: deriveThreadTitle(params.prompt) } : {}),
        ...(params.mode ? { mode: params.mode } : {}),
        ...(params.contextTitle?.trim() ? { contextTitle: params.contextTitle.trim() } : {}),
        updatedAt: now,
      })
      .where(eq(schema.aiConversations.id, conversationId));

    if (shouldRetitle) {
      title = deriveThreadTitle(params.prompt);
    }
  } else {
    conversationId = `conv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    await db.insert(schema.aiConversations).values({
      id: conversationId,
      userId: params.userId,
      title,
      mode,
      contextTitle,
      courseId: params.courseId || null,
      lessonId: params.lessonId || null,
      createdAt: now,
      updatedAt: now,
    });
  }

  await db.insert(schema.aiMessages).values({
    id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    conversationId,
    role: "user",
    content: params.prompt,
    metadata: params.pageContext ? { pageContext: params.pageContext } : null,
    createdAt: now,
  });

  return { conversationId, history, mode, title, contextTitle };
}

export async function appendAssistantMessage(
  conversationId: string,
  content: string,
  metadata?: AIMessageMetadata
): Promise<string | null> {
  if (!content.trim()) return null;
  const now = new Date();
  const messageId = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  await db.insert(schema.aiMessages).values({
    id: messageId,
    conversationId,
    role: "assistant",
    content,
    metadata: metadata || null,
    createdAt: now,
  });

  await db
    .update(schema.aiConversations)
    .set({ updatedAt: now })
    .where(eq(schema.aiConversations.id, conversationId));

  return messageId;
}
