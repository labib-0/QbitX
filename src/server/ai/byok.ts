import crypto from "crypto";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { redactSensitiveText } from "@/lib/config/runtime-profile";
import type { LLMProviderId } from "@/lib/ai/types";

export const BYOK_PROVIDER_IDS = [
  "gemini",
  "openai",
  "anthropic",
  "deepseek",
  "kimi",
] as const;

export type ByokProviderId = (typeof BYOK_PROVIDER_IDS)[number];

export interface ByokProviderDefinition {
  id: ByokProviderId;
  label: string;
  fullName: string;
  defaultModel: string;
  models: string[];
  placeholder: string;
  routerProviderId: Exclude<LLMProviderId, "demo" | "ollama">;
}

export const BYOK_PROVIDERS: readonly ByokProviderDefinition[] = [
  {
    id: "gemini",
    label: "Gemini",
    fullName: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    models: ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"],
    placeholder: "AIza... or AQ...",
    routerProviderId: "gemini",
  },
  {
    id: "openai",
    label: "OpenAI",
    fullName: "OpenAI (ChatGPT)",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"],
    placeholder: "sk-proj-...",
    routerProviderId: "openai",
  },
  {
    id: "anthropic",
    label: "Claude",
    fullName: "Anthropic Claude",
    defaultModel: "claude-3-5-haiku-latest",
    models: ["claude-3-5-haiku-latest", "claude-3-5-sonnet-latest", "claude-sonnet-4-5"],
    placeholder: "sk-ant-...",
    routerProviderId: "claude",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    fullName: "DeepSeek",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    placeholder: "sk-...",
    routerProviderId: "deepseek",
  },
  {
    id: "kimi",
    label: "Kimi",
    fullName: "Kimi / Moonshot",
    defaultModel: "moonshot-v1-8k",
    models: ["moonshot-v1-8k", "moonshot-v1-32k"],
    placeholder: "sk-...",
    routerProviderId: "kimi",
  },
] as const;

export const PLATFORM_DEFAULT_PROVIDER = "gemini" as const;
export const PLATFORM_DEFAULT_MODEL = "gemini-3.5-flash-lite" as const;

const HKDF_SALT = Buffer.from("qbitx-byok-salt-v1", "utf8");
const HKDF_INFO = Buffer.from("qbitx-user-ai-keys-aes-256-gcm", "utf8");

export class BYOKKeyError extends Error {
  public readonly errorCode = "BYOK_KEY_ERROR" as const;
  public readonly provider: ByokProviderId;
  public readonly status: number;

  constructor(message: string, provider: ByokProviderId, status = 401) {
    super(message);
    this.name = "BYOKKeyError";
    this.provider = provider;
    this.status = status;
  }
}

export function getByokProviderMeta(provider: ByokProviderId): ByokProviderDefinition {
  const found = BYOK_PROVIDERS.find((p) => p.id === provider);
  if (!found) {
    throw new Error(`Unsupported BYOK provider: ${provider}`);
  }
  return found;
}

export function toRouterProviderId(
  provider: ByokProviderId
): Exclude<LLMProviderId, "demo" | "ollama"> {
  return provider === "anthropic" ? "claude" : provider;
}

export function fromRouterProviderId(provider: string): ByokProviderId {
  if (provider === "claude") return "anthropic";
  if ((BYOK_PROVIDER_IDS as readonly string[]).includes(provider)) {
    return provider as ByokProviderId;
  }
  return "gemini";
}

function deriveEncryptionKey(): Buffer {
  const masterSecret =
    process.env.BYOK_ENCRYPTION_KEY?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();

  if (!masterSecret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Server encryption secret (BYOK_ENCRYPTION_KEY or BETTER_AUTH_SECRET) is not configured."
      );
    }
    const devFallback = "qbitx-dev-only-byok-key-do-not-use-in-production";
    return Buffer.from(crypto.hkdfSync("sha256", devFallback, HKDF_SALT, HKDF_INFO, 32));
  }

  return Buffer.from(crypto.hkdfSync("sha256", masterSecret, HKDF_SALT, HKDF_INFO, 32));
}

export function encryptApiKey(plaintext: string): {
  encryptedKey: string;
  iv: string;
  authTag: string;
} {
  const trimmed = plaintext.trim();
  if (trimmed.length < 4) {
    throw new Error("API key must be at least 4 characters.");
  }

  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedKey: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptApiKey(record: {
  encryptedKey: string;
  iv: string;
  authTag: string;
}): string {
  const key = deriveEncryptionKey();
  const iv = Buffer.from(record.iv, "base64");
  const authTag = Buffer.from(record.authTag, "base64");
  const ciphertext = Buffer.from(record.encryptedKey, "base64");

  if (iv.length !== 12) {
    throw new Error("Invalid encryption IV length.");
  }
  if (authTag.length !== 16) {
    throw new Error("Invalid GCM authentication tag length.");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

export function maskApiKeyHint(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length === 0) return "••••";
  const last4 = trimmed.length >= 4 ? trimmed.slice(-4) : trimmed;
  return `••••${last4}`;
}

/**
 * Strip any raw API key material (plain or URL-encoded) and common secret patterns
 * from provider error messages before logging or sending back to clients.
 */
export function sanitizeProviderError(error: unknown, rawApiKey?: string): string {
  let message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
      ? error
      : "Provider request failed";

  if (rawApiKey) {
    const trimmed = rawApiKey.trim();
    if (trimmed.length >= 4) {
      message = message.split(trimmed).join("[REDACTED_KEY]");
      const encoded = encodeURIComponent(trimmed);
      if (encoded !== trimmed) {
        message = message.split(encoded).join("[REDACTED_KEY]");
      }
    }
  }

  // Redact additional key formats commonly echoed by DeepSeek/Kimi/OpenAI/Gemini/Anthropic
  message = redactSensitiveText(message)
    .replace(/\b(?:AQ\.[A-Za-z0-9._-]{12,}|AIza[A-Za-z0-9._-]{10,})\b/g, "[REDACTED_KEY]")
    .replace(/\bsk-[A-Za-z0-9._-]{8,}\b/g, "[REDACTED_KEY]")
    .replace(/\s+/g, " ")
    .trim();

  if (message.length > 260) {
    message = `${message.slice(0, 257)}...`;
  }

  return message || "Provider rejected the request.";
}

export function formatFriendlyByokError(
  provider: ByokProviderId,
  status: number | undefined,
  rawMessage: string,
  rawApiKey?: string
): string {
  const label = getByokProviderMeta(provider).fullName;
  const safeDetail = sanitizeProviderError(rawMessage, rawApiKey);
  if (status === 401 || status === 403) {
    return `${label} rejected your API key (HTTP ${status}). Verify the key is active or switch back to Platform Gemini.`;
  }
  if (status === 429) {
    return `${label} rate limit or quota exceeded (HTTP 429). Retry shortly or switch back to Platform Gemini.`;
  }
  return `${label} BYOK request failed: ${safeDetail}`;
}

export interface SavedByokProviderSummary {
  provider: ByokProviderId;
  label: string;
  fullName: string;
  keyHint: string;
  preferredModel: string | null;
  isActive: boolean;
  lastTestedAt: string | null;
  lastTestStatus: "valid" | "invalid" | null;
  updatedAt: string;
}

export interface UserByokSummary {
  mode: "platform" | "byok";
  activeProvider: ByokProviderId | null;
  activeLabel: string;
  activeModel: string;
  activeKeyHint: string | null;
  platformDefault: {
    provider: "gemini";
    label: "Gemini";
    model: string;
  };
  savedProviders: SavedByokProviderSummary[];
}

export interface ResolvedActiveByokConfig {
  provider: ByokProviderId;
  routerProviderId: Exclude<LLMProviderId, "demo" | "ollama">;
  apiKey: string;
  model?: string;
  keyHint: string;
}

export async function getUserByokSummary(userId: string): Promise<UserByokSummary> {
  const rows = await db
    .select({
      provider: schema.userAiKeys.provider,
      keyHint: schema.userAiKeys.keyHint,
      preferredModel: schema.userAiKeys.preferredModel,
      isActive: schema.userAiKeys.isActive,
      lastTestedAt: schema.userAiKeys.lastTestedAt,
      lastTestStatus: schema.userAiKeys.lastTestStatus,
      updatedAt: schema.userAiKeys.updatedAt,
    })
    .from(schema.userAiKeys)
    .where(eq(schema.userAiKeys.userId, userId))
    .orderBy(desc(schema.userAiKeys.updatedAt));

  const savedProviders: SavedByokProviderSummary[] = rows
    .filter((row): row is typeof row & { provider: ByokProviderId } =>
      (BYOK_PROVIDER_IDS as readonly string[]).includes(row.provider)
    )
    .map((row) => {
      const meta = getByokProviderMeta(row.provider);
      const status =
        row.lastTestStatus === "valid" || row.lastTestStatus === "invalid"
          ? row.lastTestStatus
          : null;
      return {
        provider: row.provider,
        label: meta.label,
        fullName: meta.fullName,
        keyHint: row.keyHint,
        preferredModel: row.preferredModel || null,
        isActive: row.isActive,
        lastTestedAt: row.lastTestedAt ? row.lastTestedAt.toISOString() : null,
        lastTestStatus: status,
        updatedAt: row.updatedAt.toISOString(),
      };
    });

  const activeRow = savedProviders.find((p) => p.isActive) || null;
  const activeMeta = activeRow ? getByokProviderMeta(activeRow.provider) : null;

  return {
    mode: activeRow ? "byok" : "platform",
    activeProvider: activeRow ? activeRow.provider : null,
    activeLabel: activeMeta ? activeMeta.label : "Gemini",
    activeModel: activeRow?.preferredModel || activeMeta?.defaultModel || PLATFORM_DEFAULT_MODEL,
    activeKeyHint: activeRow ? activeRow.keyHint : null,
    platformDefault: {
      provider: PLATFORM_DEFAULT_PROVIDER,
      label: "Gemini",
      model: PLATFORM_DEFAULT_MODEL,
    },
    savedProviders,
  };
}

/**
 * Internal server-only resolver used by /api/ai/chat and /api/ai/agent.
 * Returns null when the user is on Platform Default Gemini.
 */
export async function resolveActiveUserByokConfig(
  userId: string
): Promise<ResolvedActiveByokConfig | null> {
  const rows = await db
    .select({
      provider: schema.userAiKeys.provider,
      encryptedKey: schema.userAiKeys.encryptedKey,
      iv: schema.userAiKeys.iv,
      authTag: schema.userAiKeys.authTag,
      keyHint: schema.userAiKeys.keyHint,
      preferredModel: schema.userAiKeys.preferredModel,
    })
    .from(schema.userAiKeys)
    .where(and(eq(schema.userAiKeys.userId, userId), eq(schema.userAiKeys.isActive, true)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  if (!(BYOK_PROVIDER_IDS as readonly string[]).includes(row.provider)) return null;

  const provider = row.provider as ByokProviderId;
  const apiKey = decryptApiKey({
    encryptedKey: row.encryptedKey,
    iv: row.iv,
    authTag: row.authTag,
  });

  return {
    provider,
    routerProviderId: toRouterProviderId(provider),
    apiKey,
    model: row.preferredModel?.trim() || undefined,
    keyHint: row.keyHint,
  };
}

/**
 * Retrieve and decrypt a specific saved key strictly for server-side connection testing.
 */
export async function getSavedUserByokKeyForTest(
  userId: string,
  provider: ByokProviderId
): Promise<{ apiKey: string; preferredModel: string | null } | null> {
  const rows = await db
    .select({
      encryptedKey: schema.userAiKeys.encryptedKey,
      iv: schema.userAiKeys.iv,
      authTag: schema.userAiKeys.authTag,
      preferredModel: schema.userAiKeys.preferredModel,
    })
    .from(schema.userAiKeys)
    .where(
      and(eq(schema.userAiKeys.userId, userId), eq(schema.userAiKeys.provider, provider))
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const apiKey = decryptApiKey({
    encryptedKey: row.encryptedKey,
    iv: row.iv,
    authTag: row.authTag,
  });

  return {
    apiKey,
    preferredModel: row.preferredModel?.trim() || null,
  };
}

/**
 * Neon-HTTP-safe upsert (zero db.transaction() calls).
 * Deactivates sibling keys sequentially when activate=true.
 */
export async function upsertUserByokKey(
  userId: string,
  input: {
    provider: ByokProviderId;
    apiKey: string;
    preferredModel?: string | null;
    activate?: boolean;
  }
): Promise<UserByokSummary> {
  const now = new Date();
  const shouldActivate = input.activate !== false;
  const { encryptedKey, iv, authTag } = encryptApiKey(input.apiKey);
  const keyHint = maskApiKeyHint(input.apiKey);
  const preferredModel = input.preferredModel?.trim() || null;

  if (shouldActivate) {
    await db
      .update(schema.userAiKeys)
      .set({ isActive: false, updatedAt: now })
      .where(eq(schema.userAiKeys.userId, userId));
  }

  const existing = await db
    .select({ id: schema.userAiKeys.id })
    .from(schema.userAiKeys)
    .where(
      and(
        eq(schema.userAiKeys.userId, userId),
        eq(schema.userAiKeys.provider, input.provider)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(schema.userAiKeys)
      .set({
        encryptedKey,
        iv,
        authTag,
        keyHint,
        preferredModel,
        isActive: shouldActivate,
        lastTestedAt: null,
        lastTestStatus: null,
        updatedAt: now,
      })
      .where(eq(schema.userAiKeys.id, existing[0].id));
  } else {
    await db.insert(schema.userAiKeys).values({
      id: `byok-${crypto.randomUUID()}`,
      userId,
      provider: input.provider,
      encryptedKey,
      iv,
      authTag,
      keyHint,
      preferredModel,
      isActive: shouldActivate,
      lastTestedAt: null,
      lastTestStatus: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  return getUserByokSummary(userId);
}

/**
 * Switch user cleanly between Platform Default Gemini and a saved BYOK provider.
 * Neon-HTTP-safe sequential queries (zero db.transaction()).
 */
export async function setUserByokMode(
  userId: string,
  input: {
    mode: "platform" | "byok";
    provider?: ByokProviderId;
    preferredModel?: string | null;
  }
): Promise<UserByokSummary> {
  const now = new Date();

  if (input.mode === "platform") {
    await db
      .update(schema.userAiKeys)
      .set({ isActive: false, updatedAt: now })
      .where(eq(schema.userAiKeys.userId, userId));
    return getUserByokSummary(userId);
  }

  if (!input.provider) {
    throw new Error("A saved provider is required when enabling BYOK mode.");
  }

  const target = await db
    .select({ id: schema.userAiKeys.id })
    .from(schema.userAiKeys)
    .where(
      and(
        eq(schema.userAiKeys.userId, userId),
        eq(schema.userAiKeys.provider, input.provider)
      )
    )
    .limit(1);

  if (target.length === 0) {
    throw new Error(
      `No saved ${getByokProviderMeta(input.provider).fullName} key found for your account.`
    );
  }

  await db
    .update(schema.userAiKeys)
    .set({ isActive: false, updatedAt: now })
    .where(eq(schema.userAiKeys.userId, userId));

  await db
    .update(schema.userAiKeys)
    .set({
      isActive: true,
      ...(input.preferredModel !== undefined
        ? { preferredModel: input.preferredModel?.trim() || null }
        : {}),
      updatedAt: now,
    })
    .where(eq(schema.userAiKeys.id, target[0].id));

  return getUserByokSummary(userId);
}

export async function deleteUserByokKey(
  userId: string,
  provider: ByokProviderId | "all"
): Promise<{ deleted: boolean; summary: UserByokSummary }> {
  if (provider === "all") {
    await db
      .delete(schema.userAiKeys)
      .where(eq(schema.userAiKeys.userId, userId));
    return { deleted: true, summary: await getUserByokSummary(userId) };
  }

  const existing = await db
    .select({ id: schema.userAiKeys.id })
    .from(schema.userAiKeys)
    .where(
      and(eq(schema.userAiKeys.userId, userId), eq(schema.userAiKeys.provider, provider))
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(schema.userAiKeys)
      .where(
        and(eq(schema.userAiKeys.userId, userId), eq(schema.userAiKeys.provider, provider))
      );
  }

  return {
    deleted: existing.length > 0,
    summary: await getUserByokSummary(userId),
  };
}

export async function updateUserByokTestResult(
  userId: string,
  provider: ByokProviderId,
  status: "valid" | "invalid"
): Promise<void> {
  await db
    .update(schema.userAiKeys)
    .set({
      lastTestedAt: new Date(),
      lastTestStatus: status,
      updatedAt: new Date(),
    })
    .where(
      and(eq(schema.userAiKeys.userId, userId), eq(schema.userAiKeys.provider, provider))
    );
}
