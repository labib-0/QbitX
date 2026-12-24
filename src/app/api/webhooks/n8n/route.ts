import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbSchema } from "@/server/db/init";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import {
  getN8nWebhookSecret,
  verifyWebhookSignature,
  workflowEngine,
} from "@/lib/workflows";

export const maxDuration = 60;

const n8nWebhookSchema = z.object({
  eventType: z.enum([
    "lesson.completed",
    "course.completed",
    "assessment.passed",
    "project.approved",
    "student.inactive",
    "rag.document_updated",
    "eval.completed",
  ]),
  actorId: z.string().min(1).default("system"),
  targetId: z.string().optional(),
  targetType: z
    .enum([
      "course",
      "module",
      "lesson",
      "assignment",
      "certificate",
      "team",
      "user",
      "rag_document",
      "evaluation",
      "project",
    ])
    .optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "webhooks:n8n",
      maxRequests: 60,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const secret = getN8nWebhookSecret();
    if (!secret) {
      return attachRateLimitHeaders(
        NextResponse.json(
          {
            success: false,
            error: "Webhook authentication failed or secret is not configured.",
          },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        ),
        state
      );
    }

    const rawBody = await request.text();
    const signatureHeader =
      request.headers.get("x-qbitx-signature") ||
      request.headers.get("x-n8n-signature") ||
      "";
    const timestampHeader = request.headers.get("x-qbitx-timestamp");

    const sigCheck = verifyWebhookSignature({
      secret,
      signatureHeader,
      timestampHeader,
      rawBody,
    });

    if (!sigCheck.valid) {
      return attachRateLimitHeaders(
        NextResponse.json(
          {
            success: false,
            error: sigCheck.reason || "Invalid HMAC webhook signature.",
          },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        ),
        state
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch (err) {
      return badRequestResponse(err, "POST /api/webhooks/n8n");
    }

    const validated = n8nWebhookSchema.parse(parsedBody);
    await ensureDbSchema();

    const summary = await workflowEngine.emit({
      eventType: validated.eventType,
      actorId: validated.actorId,
      actorRole: "system",
      targetId: validated.targetId,
      targetType: validated.targetType,
      data: validated.data,
    });

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data: summary,
      }),
      state
    );
  } catch (error) {
    return handleApiError(error, "POST /api/webhooks/n8n");
  }
}
