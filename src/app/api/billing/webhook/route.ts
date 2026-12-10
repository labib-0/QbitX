import { NextRequest, NextResponse } from "next/server";
import { processStripeWebhookPayload, verifyStripeWebhookSignature } from "@/server/billing";
import { handleApiError } from "@/server/http/api-error";

export async function POST(request: NextRequest) {
  try {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
    const rawBody = await request.text();
    const signature = request.headers.get("stripe-signature");

    if (!webhookSecret) {
      return NextResponse.json(
        { success: false, error: "Stripe webhook secret is not configured." },
        { status: 400 }
      );
    }

    if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
      return NextResponse.json(
        { success: false, error: "Invalid Stripe webhook signature." },
        { status: 400 }
      );
    }

    const parsed = JSON.parse(rawBody) as {
      id?: string;
      type?: string;
      data?: { object?: Record<string, unknown> };
    };

    if (!parsed.id || !parsed.type) {
      return NextResponse.json(
        { success: false, error: "Malformed Stripe webhook payload." },
        { status: 400 }
      );
    }

    const outcome = await processStripeWebhookPayload({
      id: parsed.id,
      type: parsed.type,
      data: parsed.data,
    });

    return NextResponse.json({
      success: true,
      received: true,
      ...outcome,
    });
  } catch (error) {
    return handleApiError(error, "/api/billing/webhook POST");
  }
}
