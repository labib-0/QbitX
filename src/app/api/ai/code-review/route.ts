import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { AIProviderFactory } from "@/services/ai/AIProviderFactory";
import { db, schema } from "@/server/db";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { checkEntitlement } from "@/server/billing";

export const maxDuration = 60;

const reviewSchema = z.object({
  code: z.string().min(5, "Code snippet must be at least 5 characters long").max(20000, "Code snippet is too large"),
  language: z.string().optional().default("typescript"),
  provider: z
    .enum(["auto", "gemini", "claude", "openai", "deepseek", "kimi", "ollama", "demo"])
    .optional(),
});

export async function POST(request: NextRequest) {
  try {
    // Code review invokes a paid LLM; it must never be usable anonymously.
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:code-review",
      userId: user.id,
      maxRequests: 25,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const entitlement = await checkEntitlement(user.id, "ai_code_review", { userRole: user.role });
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
    const validated = reviewSchema.parse(body);

    const review = await AIProviderFactory.generateCodeReviewWithFallback({
      code: validated.code,
      language: validated.language,
      userId: user.id,
      preferredProvider: validated.provider,
    });

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data: review,
      }),
      state
    );
  } catch (error: unknown) {
    return handleApiError(error, "/api/ai/code-review POST");
  }
}

export async function GET() {
  try {
    const { user } = await requireUser();

    const reviews = await db
      .select()
      .from(schema.aiCodeReviews)
      .where(eq(schema.aiCodeReviews.userId, user.id))
      .orderBy(desc(schema.aiCodeReviews.createdAt))
      .limit(10);

    return NextResponse.json({ success: true, data: reviews });
  } catch (error: unknown) {
    return handleApiError(error, "/api/ai/code-review GET");
  }
}
