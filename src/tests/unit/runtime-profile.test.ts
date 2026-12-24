import { afterEach, describe, expect, it } from "vitest";
import {
  VERCEL_HOBBY_MAX_BODY_BYTES,
  checkPayloadSizeWithinLimit,
  getRuntimeProfile,
} from "@/lib/config/runtime-profile";

describe("Runtime Deployment Profile (Vercel Hobby vs Localhost Showcase)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("identifies localhost-showcase mode when not running on Vercel", () => {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    process.env.OLLAMA_BASE_URL = "http://localhost:11434";

    const profile = getRuntimeProfile();
    expect(profile.mode).toBe("localhost-showcase");
    expect(profile.isVercel).toBe(false);
    expect(profile.capabilities.localOllama).toBe(true);
    expect(profile.capabilities.dockerComposeServices).toBe(true);
    expect(profile.capabilities.stdioMcp).toBe(true);
    expect(profile.capabilities.cliEvalRunner).toBe(true);
    expect(profile.capabilities.bulkSeeders).toBe(true);
    expect(profile.limits.maxRequestBodyBytes).toBe(VERCEL_HOBBY_MAX_BODY_BYTES);
    expect(profile.limits.cronSchedule).toBe("0 6 * * *");
  });

  it("switches to vercel-hobby mode and flags localhost-only services honestly", () => {
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "production";
    process.env.OLLAMA_BASE_URL = "http://localhost:11434";
    delete process.env.N8N_WEBHOOK_URL;

    const profile = getRuntimeProfile();
    expect(profile.mode).toBe("vercel-hobby");
    expect(profile.isVercel).toBe(true);
    expect(profile.capabilities.cloudLlmRouter).toBe(true);
    expect(profile.capabilities.hybridRag).toBe(true);
    expect(profile.capabilities.localOllama).toBe(false);
    expect(profile.capabilities.dockerComposeServices).toBe(false);
    expect(profile.capabilities.stdioMcp).toBe(false);

    const ollamaProbe = profile.externalServices.find((s) => s.id === "ollama");
    const n8nProbe = profile.externalServices.find((s) => s.id === "n8n");
    expect(ollamaProbe?.availability).toBe("local-only");
    expect(n8nProbe?.availability).toBe("unconfigured");
  });

  it("enforces the 4.5 MB Vercel Hobby payload guard cleanly", () => {
    expect(checkPayloadSizeWithinLimit(1024).ok).toBe(true);
    expect(checkPayloadSizeWithinLimit(VERCEL_HOBBY_MAX_BODY_BYTES).ok).toBe(true);
    const over = checkPayloadSizeWithinLimit(VERCEL_HOBBY_MAX_BODY_BYTES + 1);
    expect(over.ok).toBe(false);
    expect(over.maxBytes).toBe(VERCEL_HOBBY_MAX_BODY_BYTES);
  });
});
