import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { createCheckoutSession, getUserBillingSnapshot } from "@/server/billing";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";

const checkoutSchema = z.object({
  planSlug: z.enum(["free", "pro", "institution"]),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "billing:checkout",
      userId: user.id,
      maxRequests: 15,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const body = await request.json();
    const { planSlug } = checkoutSchema.parse(body);
    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    const result = await createCheckoutSession({
      userId: user.id,
      userEmail: user.email,
      planSlug,
      origin,
    });

    const snapshot = await getUserBillingSnapshot(user.id);

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data: {
          ...result,
          snapshot,
        },
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "/api/billing/checkout POST");
  }
}
