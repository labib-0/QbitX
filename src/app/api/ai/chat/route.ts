import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { AIProviderFactory } from "@/services/ai/AIProviderFactory";
import { db, schema } from "@/server/db";
import { and, eq, desc, asc } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { checkEntitlement } from "@/server/billing";

export const maxDuration = 60;

const chatRequestSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty").max(4000, "Prompt is too long"),
  conversationId: z.string().optional(),
  mode: z
    .enum(["explain_concept", "socratic_debug", "code_review", "career_coach"])
    .optional()
    .default("explain_concept"),
  context: z.record(z.string(), z.unknown()).optional(),
  provider: z
    .enum(["auto", "gemini", "claude", "openai", "deepseek", "kimi", "ollama", "demo"])
    .optional(),
});

export async function POST(request: NextRequest) {
  try {
    // AI calls cost money: require a verified, non-suspended session and bind
    // all conversation writes to that user.
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:chat",
      userId: user.id,
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const entitlement = await checkEntitlement(user.id, "ai_chat", { userRole: user.role });
    if (!entitlement.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: entitlement.reason,
          upgradeRequired: true,
          entitlement,
        },
        { status: 402 }
      );
    }

    const body = await request.json();
    const validated = chatRequestSchema.parse(body);

    let conversationId = validated.conversationId;
    let conversationHistory: { role: "user" | "assistant" | "system"; content: string }[] = [];

    if (conversationId) {
      // Verify the conversation exists AND belongs to the caller before
      // reading history or appending to it (IDOR prevention).
      const owned = await db
        .select({ id: schema.aiConversations.id })
        .from(schema.aiConversations)
        .where(
          and(
            eq(schema.aiConversations.id, conversationId),
            eq(schema.aiConversations.userId, user.id)
          )
        );

      if (owned.length === 0) {
        return NextResponse.json(
          { success: false, error: "Conversation not found" },
          { status: 404 }
        );
      }

      const pastMessages = await db
        .select()
        .from(schema.aiMessages)
        .where(eq(schema.aiMessages.conversationId, conversationId))
        .orderBy(asc(schema.aiMessages.createdAt))
        .limit(20);

      conversationHistory = pastMessages.map((m: typeof schema.aiMessages.$inferSelect) => ({
        id: m.id,
        role: m.role as "user" | "assistant" | "system",
        content: m.content,
      }));
    } else {
      conversationId = `conv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const title =
        validated.prompt.length > 35
          ? validated.prompt.substring(0, 35) + "..."
          : validated.prompt;

      await db.insert(schema.aiConversations).values({
        id: conversationId,
        userId: user.id,
        title,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    await db.insert(schema.aiMessages).values({
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      conversationId,
      role: "user",
      content: validated.prompt,
      createdAt: new Date(),
    });

    const studentProfiles = await db
      .select({
        track: schema.studentProfiles.track,
        targetRoleSlug: schema.studentProfiles.targetRoleSlug,
        experienceLevel: schema.studentProfiles.experienceLevel,
      })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, user.id))
      .limit(1);

    const profileCtx = studentProfiles[0];

    const response = await AIProviderFactory.generateChatWithFallback({
      prompt: validated.prompt,
      conversationId,
      conversationHistory,
      context: {
        ...(validated.context || {}),
        mode: validated.mode,
        targetRole:
          (validated.context?.targetRole as string | undefined) ||
          profileCtx?.track ||
          profileCtx?.targetRoleSlug ||
          undefined,
        experienceLevel:
          (validated.context?.experienceLevel as string | undefined) ||
          profileCtx?.experienceLevel ||
          undefined,
        userId: user.id,
        userName: user.name,
      },
      preferredProvider: validated.provider,
    });

    await db.insert(schema.aiMessages).values({
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      conversationId,
      role: "assistant",
      content: response.content,
      createdAt: new Date(),
    });

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        conversationId,
        data: {
          role: "assistant",
          content: response.content,
          model: response.model,
          provider: response.provider,
          configured: response.configured,
          fallbackUsed: response.fallbackUsed,
          isDemo: response.isDemo,
          optimization: {
            routingReason: response.routingReason,
            complexity: response.complexity,
            inputTokens: response.inputTokens,
            outputTokens: response.outputTokens,
            cachedTokens: response.cachedTokens,
            dedupedChunksCount: response.dedupedChunksCount,
            latencyMs: response.latencyMs,
            estimatedCostUsd: response.estimatedCostUsd,
          },
          suggestedFollowUps: response.suggestedFollowUps,
          providers: AIProviderFactory.getAvailableProviders(),
          timestamp: new Date().toISOString(),
        },
      }),
      state
    );
  } catch (error: unknown) {
    return handleApiError(error, "/api/ai/chat POST");
  }
}

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (conversationId) {
      const owned = await db
        .select({ id: schema.aiConversations.id })
        .from(schema.aiConversations)
        .where(
          and(
            eq(schema.aiConversations.id, conversationId),
            eq(schema.aiConversations.userId, user.id)
          )
        );

      if (owned.length === 0) {
        // Return 404 rather than 403 so conversation IDs cannot be probed.
        return NextResponse.json(
          { success: false, error: "Conversation not found" },
          { status: 404 }
        );
      }

      const messages = await db
        .select()
        .from(schema.aiMessages)
        .where(eq(schema.aiMessages.conversationId, conversationId))
        .orderBy(asc(schema.aiMessages.createdAt));

      return NextResponse.json({ success: true, data: messages });
    }

    const conversations = await db
      .select()
      .from(schema.aiConversations)
      .where(eq(schema.aiConversations.userId, user.id))
      .orderBy(desc(schema.aiConversations.updatedAt))
      .limit(20);

    return NextResponse.json({ success: true, data: conversations });
  } catch (error: unknown) {
    return handleApiError(error, "/api/ai/chat GET");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (!conversationId) {
      return NextResponse.json(
        { success: false, error: "conversationId is required" },
        { status: 400 }
      );
    }

    await db
      .delete(schema.aiConversations)
      .where(
        and(
          eq(schema.aiConversations.id, conversationId),
          eq(schema.aiConversations.userId, user.id)
        )
      );

    return NextResponse.json({ success: true, message: "Conversation deleted" });
  } catch (error: unknown) {
    return handleApiError(error, "/api/ai/chat DELETE");
  }
}
