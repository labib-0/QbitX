import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { AIProviderFactory } from "@/services/ai/AIProviderFactory";
import { db, schema } from "@/server/db";
import { and, eq, desc, asc } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { checkEntitlement } from "@/server/billing";
import { appendAssistantMessage, prepareUserConversation } from "@/server/ai/conversation";
import { resolveActiveUserByokConfig } from "@/server/ai/byok";
import {
  buildLearnerMemoryPrompt,
  getLearnerMemorySnapshot,
  updateConversationMemoryAfterTurn,
} from "@/server/ai/memory";

export const maxDuration = 60;

const pageContextSchema = z
  .object({
    route: z.string().max(240).optional(),
    courseTitle: z.string().max(200).optional(),
    lessonTitle: z.string().max(200).optional(),
  })
  .optional();

const chatRequestSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty").max(4000, "Prompt is too long"),
  conversationId: z.string().optional(),
  threadId: z.string().optional(),
  mode: z
    .enum(["explain_concept", "socratic_debug", "code_review", "career_coach"])
    .optional()
    .default("explain_concept"),
  context: z.record(z.string(), z.unknown()).optional(),
  pageContext: pageContextSchema,
  provider: z
    .enum(["auto", "gemini", "claude", "openai", "deepseek", "kimi", "ollama", "demo"])
    .optional(),
  forcePlatformDefault: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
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
    const requestedThreadId = validated.threadId || validated.conversationId;
    const contextCourseTitle =
      validated.pageContext?.courseTitle ||
      (typeof validated.context?.courseTitle === "string"
        ? validated.context.courseTitle
        : undefined);
    const contextLessonTitle =
      validated.pageContext?.lessonTitle ||
      (typeof validated.context?.lessonTitle === "string"
        ? validated.context.lessonTitle
        : undefined);
    const contextTitle =
      contextLessonTitle ||
      contextCourseTitle ||
      validated.pageContext?.route ||
      undefined;

    const prepared = await prepareUserConversation({
      userId: user.id,
      conversationId: requestedThreadId,
      prompt: validated.prompt,
      mode: "standard",
      contextTitle,
      pageContext: validated.pageContext,
    });

    const [studentProfiles, memorySnapshot, activeByok] = await Promise.all([
      db
        .select({
          track: schema.studentProfiles.track,
          targetRoleSlug: schema.studentProfiles.targetRoleSlug,
          experienceLevel: schema.studentProfiles.experienceLevel,
        })
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.userId, user.id))
        .limit(1),
      getLearnerMemorySnapshot(user.id, user.role || "student").catch(() => null),
      validated.forcePlatformDefault
        ? Promise.resolve(null)
        : resolveActiveUserByokConfig(user.id).catch(() => null),
    ]);

    const profileCtx = studentProfiles[0];
    const learnerMemoryContext = memorySnapshot
      ? buildLearnerMemoryPrompt(memorySnapshot)
      : undefined;

    const response = await AIProviderFactory.generateChatWithFallback({
      prompt: validated.prompt,
      conversationId: prepared.conversationId,
      conversationHistory: prepared.history,
      context: {
        ...(validated.context || {}),
        mode: validated.mode,
        courseTitle: contextCourseTitle,
        lessonTitle: contextLessonTitle,
        targetRole:
          (validated.context?.targetRole as string | undefined) ||
          memorySnapshot?.learnerContext.targetRoleTitle ||
          profileCtx?.track ||
          profileCtx?.targetRoleSlug ||
          undefined,
        experienceLevel:
          (validated.context?.experienceLevel as string | undefined) ||
          profileCtx?.experienceLevel ||
          undefined,
        learnerMemoryContext: learnerMemoryContext || undefined,
        userId: user.id,
        userName: user.name,
      },
      preferredProvider: activeByok ? activeByok.routerProviderId : validated.provider,
      preferredModel: activeByok?.model,
      byokOverride: activeByok
        ? {
            provider: activeByok.routerProviderId,
            apiKey: activeByok.apiKey,
            model: activeByok.model,
            keyHint: activeByok.keyHint,
          }
        : undefined,
    });

    if (response.byokError) {
      const upstreamStatus = response.byokError.status;
      const httpStatus = upstreamStatus === 429 ? 429 : upstreamStatus === 401 || upstreamStatus === 403 ? 400 : 502;
      return attachRateLimitHeaders(
        NextResponse.json(
          {
            success: false,
            errorCode: "BYOK_KEY_ERROR",
            provider: activeByok?.provider || response.byokError.provider,
            upstreamStatus,
            error: response.byokError.message,
          },
          { status: httpStatus }
        ),
        state
      );
    }

    const messageId = await appendAssistantMessage(prepared.conversationId, response.content, {
      provider: activeByok ? activeByok.provider : response.provider,
      model: response.model,
      isDemo: response.isDemo,
      keySource: response.keySource,
      pageContext: validated.pageContext,
    });

    await updateConversationMemoryAfterTurn({
      conversationId: prepared.conversationId,
      userId: user.id,
      prompt: validated.prompt,
      assistantReply: response.content,
      assistantMessageId: messageId || undefined,
    });

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        conversationId: prepared.conversationId,
        threadId: prepared.conversationId,
        messageId,
        data: {
          id: messageId,
          role: "assistant",
          content: response.content,
          mode: "standard",
          model: response.model,
          provider: activeByok ? activeByok.provider : response.provider,
          keySource: response.keySource,
          configured: response.configured,
          fallbackUsed: response.fallbackUsed,
          isDemo: response.isDemo,
          memoryActive: Boolean(memorySnapshot?.memoryActive),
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
    const conversationId = searchParams.get("conversationId") || searchParams.get("threadId");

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
    const conversationId = searchParams.get("conversationId") || searchParams.get("threadId");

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
