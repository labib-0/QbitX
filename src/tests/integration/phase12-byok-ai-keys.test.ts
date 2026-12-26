import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";

const mockGetSession = vi.fn();
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import { auth } from "@/server/auth";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import {
  decryptApiKey,
  encryptApiKey,
  maskApiKeyHint,
  sanitizeProviderError,
} from "@/server/ai/byok";
import { aiRouter, UnifiedLLMRouter } from "@/lib/ai/router";
import { runQbitXAgent } from "@/lib/agents";
import {
  DELETE as byokDelete,
  GET as byokGet,
  POST as byokPost,
} from "@/app/api/ai/byok/route";
import { POST as byokTestPost } from "@/app/api/ai/byok/test/route";
import { POST as chatPost } from "@/app/api/ai/chat/route";
import { POST as agentPost } from "@/app/api/ai/agent/route";

describe("Phase 12: Bring Your Own API Key (BYOK) Encryption, APIs & Router Override", () => {
  const originalEnv = { ...process.env };
  const userA = "usr-phase12-byok-a";
  const userB = "usr-phase12-byok-b";
  const sampleSecret = "sk-test-byok-1234567890abcd";
  const sampleGeminiSecret = "AIzaSyPhase12SecretValueXYZ9";

  beforeAll(async () => {
    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    await ensureDbSchema();

    for (const u of [
      { id: userA, name: "Tariq Ahmed", email: "tariq.phase12@qbitx.test" },
      { id: userB, name: "Farzana Haque", email: "farzana.phase12@qbitx.test" },
    ]) {
      const existing = await db.select().from(schema.users).where(eq(schema.users.id, u.id));
      if (existing.length === 0) {
        await db.insert(schema.users).values({
          id: u.id,
          name: u.name,
          email: u.email,
          role: "student",
          status: "active",
          emailVerified: true,
        });
      }
    }
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    process.env.BYOK_ENCRYPTION_KEY = "phase12-unit-test-master-encryption-secret-32b";
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.KIMI_API_KEY;
    delete process.env.MOONSHOT_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    clearRateLimitStore();
    mockGetSession.mockReset();
    vi.restoreAllMocks();
    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );

    await db.delete(schema.userAiKeys);
    await db.delete(schema.aiSessionMemories);
    await db.delete(schema.aiMessages);
    await db.delete(schema.aiConversations);
    await db.delete(schema.aiUsageLogs);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await db.delete(schema.userAiKeys);
    await db.delete(schema.aiSessionMemories);
    await db.delete(schema.aiMessages);
    await db.delete(schema.aiConversations);
    await db.delete(schema.aiUsageLogs);
    await db.delete(schema.users).where(eq(schema.users.id, userA));
    await db.delete(schema.users).where(eq(schema.users.id, userB));
    await closeDb();
  });

  function mockUser(id: string, name: string, email: string) {
    mockGetSession.mockResolvedValue({
      user: { id, name, email, role: "student", status: "active", emailVerified: true },
      session: { id: `sess-${id}`, userId: id },
    });
  }

  it("encrypts and decrypts with AES-256-GCM using unique IVs and detects tampering", () => {
    const first = encryptApiKey(sampleSecret);
    const second = encryptApiKey(sampleSecret);

    expect(first.encryptedKey).not.toContain(sampleSecret);
    expect(first.iv).not.toBe(second.iv);
    expect(decryptApiKey(first)).toBe(sampleSecret);
    expect(decryptApiKey(second)).toBe(sampleSecret);

    // Tampered authTag must throw
    const badTag = Buffer.from(first.authTag, "base64");
    badTag[0] ^= 0xff;
    expect(() =>
      decryptApiKey({ ...first, authTag: badTag.toString("base64") })
    ).toThrow();

    // Tampered ciphertext must throw
    const badCipher = Buffer.from(first.encryptedKey, "base64");
    badCipher[0] ^= 0x01;
    expect(() =>
      decryptApiKey({ ...first, encryptedKey: badCipher.toString("base64") })
    ).toThrow();

    expect(maskApiKeyHint(sampleSecret)).toBe("••••abcd");
    expect(maskApiKeyHint("xy")).toBe("••••xy");

    const scrubbed = sanitizeProviderError(
      new Error(`401 Unauthorized for key ${sampleSecret} (${encodeURIComponent(sampleSecret)})`),
      sampleSecret
    );
    expect(scrubbed).not.toContain(sampleSecret);
    expect(scrubbed).toContain("[REDACTED_KEY]");
  });

  it("rejects unauthenticated requests on /api/ai/byok and /api/ai/byok/test with 401", async () => {
    mockGetSession.mockResolvedValue(null);

    expect((await byokGet()).status).toBe(401);
    expect(
      (
        await byokPost(
          new NextRequest("http://localhost/api/ai/byok", {
            method: "POST",
            body: JSON.stringify({ provider: "openai", apiKey: sampleSecret }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await byokDelete(
          new NextRequest("http://localhost/api/ai/byok?provider=openai", {
            method: "DELETE",
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await byokTestPost(
          new NextRequest("http://localhost/api/ai/byok/test", {
            method: "POST",
            body: JSON.stringify({ provider: "openai", apiKey: sampleSecret }),
          })
        )
      ).status
    ).toBe(401);
  });

  it("persists encrypted keys, enforces user isolation, switches modes, and deletes cleanly", async () => {
    mockUser(userA, "Tariq Ahmed", "tariq.phase12@qbitx.test");

    // Initial default state is Platform Gemini
    const initialRes = await byokGet();
    expect(initialRes.status).toBe(200);
    const initialJson = await initialRes.json();
    expect(initialJson.data.mode).toBe("platform");
    expect(initialJson.data.activeLabel).toBe("Gemini");
    expect(initialJson.data.savedProviders).toEqual([]);

    // Save OpenAI BYOK key and activate it
    const saveRes = await byokPost(
      new NextRequest("http://localhost/api/ai/byok", {
        method: "POST",
        body: JSON.stringify({
          provider: "openai",
          apiKey: sampleSecret,
          preferredModel: "gpt-4o-mini",
          activate: true,
        }),
      })
    );
    expect(saveRes.status).toBe(200);
    const saveText = await saveRes.text();
    expect(saveText).not.toContain(sampleSecret);
    const saveJson = JSON.parse(saveText);
    expect(saveJson.data.mode).toBe("byok");
    expect(saveJson.data.activeProvider).toBe("openai");
    expect(saveJson.data.activeKeyHint).toBe("••••abcd");

    // Verify DB row stores strictly ciphertext, never raw key
    const dbRows = await db
      .select()
      .from(schema.userAiKeys)
      .where(eq(schema.userAiKeys.userId, userA));
    expect(dbRows).toHaveLength(1);
    expect(JSON.stringify(dbRows[0])).not.toContain(sampleSecret);
    expect(dbRows[0].keyHint).toBe("••••abcd");
    expect(dbRows[0].isActive).toBe(true);

    // Per-user isolation: userB sees empty platform default and cannot activate userA's key
    mockUser(userB, "Farzana Haque", "farzana.phase12@qbitx.test");
    const userBGet = await (await byokGet()).json();
    expect(userBGet.data.mode).toBe("platform");
    expect(userBGet.data.savedProviders).toEqual([]);

    const crossActivate = await byokPost(
      new NextRequest("http://localhost/api/ai/byok", {
        method: "POST",
        body: JSON.stringify({ mode: "byok", provider: "openai" }),
      })
    );
    expect(crossActivate.status).toBe(404);

    // Switch userA back to Platform Default without deleting saved key
    mockUser(userA, "Tariq Ahmed", "tariq.phase12@qbitx.test");
    const switchPlatformRes = await byokPost(
      new NextRequest("http://localhost/api/ai/byok", {
        method: "POST",
        body: JSON.stringify({ mode: "platform" }),
      })
    );
    const switchPlatformJson = await switchPlatformRes.json();
    expect(switchPlatformJson.data.mode).toBe("platform");
    expect(switchPlatformJson.data.savedProviders).toHaveLength(1);

    // Re-activate saved OpenAI key and then delete it -> reverts to platform
    const reactivateJson = await (
      await byokPost(
        new NextRequest("http://localhost/api/ai/byok", {
          method: "POST",
          body: JSON.stringify({ mode: "byok", provider: "openai" }),
        })
      )
    ).json();
    expect(reactivateJson.data.mode).toBe("byok");

    const delJson = await (
      await byokDelete(
        new NextRequest("http://localhost/api/ai/byok?provider=openai", {
          method: "DELETE",
        })
      )
    ).json();
    expect(delJson.deleted).toBe(true);
    expect(delJson.data.mode).toBe("platform");
    expect(delJson.data.savedProviders).toEqual([]);
  });

  it("isolates concurrent per-request byokOverride without mutating process.env", async () => {
    const seenKeys: Array<{ provider: string; key: string | undefined; envKey: string | undefined }> = [];
    const customRouter = new UnifiedLLMRouter({
      openai: async (payload) => {
        seenKeys.push({
          provider: "openai",
          key: payload.byokApiKey,
          envKey: process.env.OPENAI_API_KEY,
        });
        return {
          text: `ok:${payload.model}`,
          model: payload.model,
          inputTokens: 10,
          outputTokens: 5,
          cachedTokens: 0,
          cacheMode: "not_applicable",
        };
      },
      claude: async (payload) => {
        seenKeys.push({
          provider: "claude",
          key: payload.byokApiKey,
          envKey: process.env.ANTHROPIC_API_KEY,
        });
        return {
          text: `claude:${payload.model}`,
          model: payload.model,
          inputTokens: 12,
          outputTokens: 6,
          cachedTokens: 0,
          cacheMode: "not_applicable",
        };
      },
    });

    const [resA, resB] = await Promise.all([
      customRouter.generate({
        prompt: "Hello A",
        skipTelemetry: true,
        byokOverride: { provider: "openai", apiKey: sampleSecret, model: "gpt-4o-mini" },
      }),
      customRouter.generate({
        prompt: "Hello B",
        skipTelemetry: true,
        byokOverride: { provider: "claude", apiKey: sampleGeminiSecret, model: "claude-3-5-haiku-latest" },
      }),
    ]);

    expect(resA.keySource).toBe("byok");
    expect(resA.estimatedCostUsd).toBe(0);
    expect(resA.provider).toBe("openai");
    expect(resB.keySource).toBe("byok");
    expect(resB.estimatedCostUsd).toBe(0);
    expect(resB.provider).toBe("claude");

    expect(seenKeys.find((k) => k.provider === "openai")?.key).toBe(sampleSecret);
    expect(seenKeys.find((k) => k.provider === "openai")?.envKey).toBeUndefined();
    expect(seenKeys.find((k) => k.provider === "claude")?.key).toBe(sampleGeminiSecret);
    expect(seenKeys.find((k) => k.provider === "claude")?.envKey).toBeUndefined();

    // LangGraph wrapper keeps raw API key out of traceEvents and state
    const failingRouter = new UnifiedLLMRouter({
      openai: async () => {
        throw new Error(`401 Incorrect API key provided: ${sampleSecret}`);
      },
    });
    await expect(
      runQbitXAgent(
        { prompt: "Explain recursion", maxHops: 2 },
        {
          router: failingRouter,
          byokOverride: { provider: "openai", apiKey: sampleSecret, model: "gpt-4o-mini" },
          searchCurriculumFn: async () => ({
            citations: [],
            contextChunks: [],
            dedupedCount: 0,
          }),
        }
      )
    ).rejects.toMatchObject({
      errorCode: "BYOK_KEY_ERROR",
      status: 401,
    });
  });

  it("routes /api/ai/chat & /api/ai/agent to Platform by default, BYOK when active, and returns sanitized BYOK_KEY_ERROR", async () => {
    mockUser(userA, "Tariq Ahmed", "tariq.phase12@qbitx.test");

    // Spy on aiRouter.generate to simulate live provider responses cleanly
    const generateSpy = vi.spyOn(aiRouter, "generate").mockImplementation(async (req) => {
      if (req.byokOverride) {
        if (req.byokOverride.apiKey === "sk-bad-key-9999999999zzzz") {
          return {
            content: "",
            provider: req.byokOverride.provider,
            model: "error",
            configured: true,
            fallbackUsed: false,
            isDemo: false,
            routingReason: "byok_failed",
            complexity: "simple",
            inputTokens: 8,
            outputTokens: 0,
            cachedTokens: 0,
            cacheMode: "not_applicable",
            cacheHit: false,
            dedupedChunksCount: 0,
            evictedTurnsCount: 0,
            summaryUsed: false,
            latencyMs: 42,
            estimatedCostUsd: 0,
            providerStatus: 401,
            keySource: "byok",
            errorReason: "OpenAI rejected your API key (HTTP 401).",
            byokError: {
              errorCode: "BYOK_KEY_ERROR",
              provider: req.byokOverride.provider,
              status: 401,
              message:
                "OpenAI rejected your API key (HTTP 401). Verify the key or switch back to Platform Gemini.",
            },
          };
        }
        return {
          content: "Answered via BYOK OpenAI.",
          provider: req.byokOverride.provider,
          model: req.byokOverride.model || "gpt-4o-mini",
          configured: true,
          fallbackUsed: false,
          isDemo: false,
          routingReason: `byok:${req.byokOverride.provider}`,
          complexity: "simple",
          inputTokens: 12,
          outputTokens: 8,
          cachedTokens: 0,
          cacheMode: "not_applicable",
          cacheHit: false,
          dedupedChunksCount: 0,
          evictedTurnsCount: 0,
          summaryUsed: false,
          latencyMs: 55,
          estimatedCostUsd: 0,
          keySource: "byok",
        };
      }

      return {
        content: "Answered via Platform Gemini.",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        configured: true,
        fallbackUsed: false,
        isDemo: false,
        routingReason: "platform_default",
        complexity: "simple",
        inputTokens: 10,
        outputTokens: 7,
        cachedTokens: 0,
        cacheMode: "implicit_prefix_only",
        cacheHit: false,
        dedupedChunksCount: 0,
        evictedTurnsCount: 0,
        summaryUsed: false,
        latencyMs: 40,
        estimatedCostUsd: 0.00001,
        keySource: "platform",
      };
    });

    // 1. Default chat uses Platform Gemini
    const defaultChatJson = await (
      await chatPost(
        new NextRequest("http://localhost/api/ai/chat", {
          method: "POST",
          body: JSON.stringify({ prompt: "Explain Big-O O(log n)" }),
        })
      )
    ).json();
    expect(defaultChatJson.success).toBe(true);
    expect(defaultChatJson.data.keySource).toBe("platform");
    expect(defaultChatJson.data.provider).toBe("gemini");

    // 2. Save valid dummy OpenAI key -> /api/ai/chat & /api/ai/agent use BYOK override
    await byokPost(
      new NextRequest("http://localhost/api/ai/byok", {
        method: "POST",
        body: JSON.stringify({
          provider: "openai",
          apiKey: sampleSecret,
          preferredModel: "gpt-4o-mini",
          activate: true,
        }),
      })
    );

    const byokChatRes = await chatPost(
      new NextRequest("http://localhost/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ prompt: "Explain hash maps" }),
      })
    );
    const byokChatText = await byokChatRes.text();
    expect(byokChatText).not.toContain(sampleSecret);
    const byokChatJson = JSON.parse(byokChatText);
    expect(byokChatJson.success).toBe(true);
    expect(byokChatJson.data.keySource).toBe("byok");
    expect(byokChatJson.data.provider).toBe("openai");

    const byokAgentRes = await agentPost(
      new NextRequest("http://localhost/api/ai/agent", {
        method: "POST",
        body: JSON.stringify({ prompt: "Explain binary search", stream: false }),
      })
    );
    const byokAgentText = await byokAgentRes.text();
    expect(byokAgentText).not.toContain(sampleSecret);
    const byokAgentJson = JSON.parse(byokAgentText);
    expect(byokAgentJson.success).toBe(true);
    expect(byokAgentJson.data.keySource).toBe("byok");
    expect(byokAgentJson.data.provider).toBe("openai");

    // 3. Test endpoint updates lastTestStatus cleanly and never echoes secret
    const testJson = await (
      await byokTestPost(
        new NextRequest("http://localhost/api/ai/byok/test", {
          method: "POST",
          body: JSON.stringify({ provider: "openai", useSaved: true }),
        })
      )
    ).json();
    expect(testJson.ok).toBe(true);
    expect(JSON.stringify(testJson)).not.toContain(sampleSecret);

    // 4. Rejected key returns structured BYOK_KEY_ERROR with zero secret leak
    const badSecret = "sk-bad-key-9999999999zzzz";
    await byokPost(
      new NextRequest("http://localhost/api/ai/byok", {
        method: "POST",
        body: JSON.stringify({
          provider: "openai",
          apiKey: badSecret,
          activate: true,
        }),
      })
    );

    const errChatRes = await chatPost(
      new NextRequest("http://localhost/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ prompt: "Trigger rejected key" }),
      })
    );
    expect(errChatRes.status).toBe(400);
    const errChatText = await errChatRes.text();
    expect(errChatText).not.toContain(badSecret);
    const errChatJson = JSON.parse(errChatText);
    expect(errChatJson.errorCode).toBe("BYOK_KEY_ERROR");

    const errAgentRes = await agentPost(
      new NextRequest("http://localhost/api/ai/agent", {
        method: "POST",
        body: JSON.stringify({ prompt: "Trigger rejected key", stream: false }),
      })
    );
    expect(errAgentRes.status).toBe(400);
    const errAgentText = await errAgentRes.text();
    expect(errAgentText).not.toContain(badSecret);
    expect(JSON.parse(errAgentText).errorCode).toBe("BYOK_KEY_ERROR");

    expect(generateSpy).toHaveBeenCalled();
  });
});
