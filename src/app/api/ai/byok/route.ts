import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import {
  BYOK_PROVIDER_IDS,
  BYOK_PROVIDERS,
  deleteUserByokKey,
  getUserByokSummary,
  setUserByokMode,
  upsertUserByokKey,
  type ByokProviderId,
} from "@/server/ai/byok";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

const providerSchema = z.enum(BYOK_PROVIDER_IDS);

const postByokSchema = z.union([
  z.object({
    mode: z.literal("platform"),
  }),
  z.object({
    mode: z.literal("byok"),
    provider: providerSchema,
    preferredModel: z.string().trim().max(120).nullable().optional(),
  }),
  z.object({
    provider: providerSchema,
    apiKey: z
      .string()
      .trim()
      .min(8, "API key must be at least 8 characters.")
      .max(512, "API key is too long."),
    preferredModel: z.string().trim().max(120).nullable().optional(),
    activate: z.boolean().optional().default(true),
  }),
]);

export async function GET() {
  try {
    const { user } = await requireUser();
    const summary = await getUserByokSummary(user.id);

    return NextResponse.json(
      {
        success: true,
        data: summary,
        providers: BYOK_PROVIDERS.map((p) => ({
          id: p.id,
          label: p.label,
          fullName: p.fullName,
          defaultModel: p.defaultModel,
          models: p.models,
          placeholder: p.placeholder,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error, "/api/ai/byok GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:byok",
      userId: user.id,
      maxRequests: 25,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch (err) {
      return badRequestResponse(err, "/api/ai/byok POST");
    }

    const parsed = postByokSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid BYOK request payload.";
      return NextResponse.json(
        { success: false, error: firstIssue },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    let summary;

    if ("apiKey" in payload) {
      summary = await upsertUserByokKey(user.id, {
        provider: payload.provider,
        apiKey: payload.apiKey,
        preferredModel: payload.preferredModel ?? null,
        activate: payload.activate,
      });
    } else if (payload.mode === "platform") {
      summary = await setUserByokMode(user.id, { mode: "platform" });
    } else {
      try {
        summary = await setUserByokMode(user.id, {
          mode: "byok",
          provider: payload.provider,
          preferredModel: payload.preferredModel,
        });
      } catch (err) {
        return NextResponse.json(
          {
            success: false,
            error: err instanceof Error ? err.message : "Saved provider key not found.",
          },
          { status: 404 }
        );
      }
    }

    return attachRateLimitHeaders(
      NextResponse.json(
        { success: true, data: summary },
        { headers: { "Cache-Control": "no-store" } }
      ),
      state
    );
  } catch (error) {
    return handleApiError(error, "/api/ai/byok POST");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:byok:delete",
      userId: user.id,
      maxRequests: 25,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const { searchParams } = new URL(request.url);
    const providerParam = searchParams.get("provider")?.trim() || "";
    const validTargets = new Set<string>([...BYOK_PROVIDER_IDS, "all"]);
    if (!validTargets.has(providerParam)) {
      return NextResponse.json(
        {
          success: false,
          error: "Query parameter 'provider' must be gemini, openai, anthropic, deepseek, kimi, or all.",
        },
        { status: 400 }
      );
    }

    const result = await deleteUserByokKey(
      user.id,
      providerParam as ByokProviderId | "all"
    );

    return attachRateLimitHeaders(
      NextResponse.json(
        {
          success: true,
          deleted: result.deleted,
          data: result.summary,
        },
        { headers: { "Cache-Control": "no-store" } }
      ),
      state
    );
  } catch (error) {
    return handleApiError(error, "/api/ai/byok DELETE");
  }
}
