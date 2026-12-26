import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { aiRouter } from "@/lib/ai/router";
import {
  BYOK_PROVIDER_IDS,
  formatFriendlyByokError,
  getByokProviderMeta,
  getSavedUserByokKeyForTest,
  sanitizeProviderError,
  toRouterProviderId,
  updateUserByokTestResult,
} from "@/server/ai/byok";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

const testByokSchema = z.union([
  z.object({
    provider: z.enum(BYOK_PROVIDER_IDS),
    useSaved: z.literal(true),
    model: z.string().trim().max(120).nullable().optional(),
  }),
  z.object({
    provider: z.enum(BYOK_PROVIDER_IDS),
    apiKey: z
      .string()
      .trim()
      .min(8, "API key must be at least 8 characters.")
      .max(512, "API key is too long."),
    model: z.string().trim().max(120).nullable().optional(),
    useSaved: z.literal(false).optional(),
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:byok:test",
      userId: user.id,
      maxRequests: 15,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch (err) {
      return badRequestResponse(err, "/api/ai/byok/test POST");
    }

    const parsed = testByokSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid BYOK test request.",
        },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const meta = getByokProviderMeta(payload.provider);
    let keyToTest = "";
    let modelToTest = payload.model?.trim() || meta.defaultModel;
    const isSavedKeyTest = payload.useSaved === true;

    if (isSavedKeyTest) {
      const saved = await getSavedUserByokKeyForTest(user.id, payload.provider);
      if (!saved) {
        return NextResponse.json(
          {
            success: false,
            ok: false,
            provider: payload.provider,
            model: modelToTest,
            latencyMs: 0,
            message: `No saved ${meta.fullName} key found for your account.`,
          },
          { status: 404 }
        );
      }
      keyToTest = saved.apiKey;
      modelToTest = payload.model?.trim() || saved.preferredModel || meta.defaultModel;
    } else {
      keyToTest = payload.apiKey;
    }

    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const result = await Promise.race([
        aiRouter.generate({
          prompt: "Respond with the single word: OK",
          systemPrompt: "Connection check. Respond only with OK.",
          maxTokens: 16,
          temperature: 0,
          skipTelemetry: true,
          allowDemoFallback: false,
          byokOverride: {
            provider: toRouterProviderId(payload.provider),
            apiKey: keyToTest,
            model: modelToTest,
          },
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`${meta.fullName} connection test timed out after 10s.`)),
            10_000
          );
        }),
      ]);

      const latencyMs = Math.max(1, Date.now() - startedAt);
      const ok = !result.byokError && Boolean(result.content.trim());

      if (isSavedKeyTest) {
        await updateUserByokTestResult(user.id, payload.provider, ok ? "valid" : "invalid").catch(
          () => {}
        );
      }

      const message = ok
        ? `Connected to ${meta.fullName} (${result.model}) in ${latencyMs}ms.`
        : formatFriendlyByokError(
            payload.provider,
            result.byokError?.status ?? result.providerStatus,
            result.byokError?.message || result.errorReason || "Connection test failed.",
            keyToTest
          );

      return attachRateLimitHeaders(
        NextResponse.json(
          {
            success: true,
            ok,
            provider: payload.provider,
            model: ok ? result.model : modelToTest,
            latencyMs,
            message,
          },
          { headers: { "Cache-Control": "no-store" } }
        ),
        state
      );
    } catch (err) {
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (isSavedKeyTest) {
        await updateUserByokTestResult(user.id, payload.provider, "invalid").catch(() => {});
      }

      return attachRateLimitHeaders(
        NextResponse.json(
          {
            success: true,
            ok: false,
            provider: payload.provider,
            model: modelToTest,
            latencyMs,
            message: `${meta.fullName} connection test failed: ${sanitizeProviderError(err, keyToTest)}`,
          },
          { headers: { "Cache-Control": "no-store" } }
        ),
        state
      );
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  } catch (error) {
    return handleApiError(error, "/api/ai/byok/test POST");
  }
}
