import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { getUserBillingSnapshot, manageUserSubscriptionPortal } from "@/server/billing";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";

const portalSchema = z.object({
  action: z.enum(["switch", "cancel", "resume"]),
  targetPlanSlug: z.enum(["free", "pro", "institution"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "billing:portal",
      userId: user.id,
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const body = await request.json();
    const validated = portalSchema.parse(body);

    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    const portalResult = await manageUserSubscriptionPortal({
      userId: user.id,
      action: validated.action,
      targetPlanSlug: validated.targetPlanSlug,
      origin,
    });

    const snapshot = await getUserBillingSnapshot(user.id);

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data: {
          ...portalResult,
          snapshot,
        },
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "/api/billing/portal POST");
  }
}
