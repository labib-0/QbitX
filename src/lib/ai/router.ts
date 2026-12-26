import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { z } from "zod";
import { DemoAIProvider } from "@/services/ai/DemoAIProvider";
import {
  EXTERNAL_PROBE_TIMEOUT_MS,
  isVercelRuntime,
  redactSensitiveText,
} from "@/lib/config/runtime-profile";
import type {
  AIRouterRequest,
  AIRouterResult,
  LLMProviderId,
  LLMProviderPreference,
  ProviderHealthStatus,
  RouterChatMessage,
} from "./types";
import { buildDynamicContextText, buildModeDirective, QBITX_SYSTEM_PROMPT } from "./prompts";
import {
  buildOrderedGeminiPrompts,
  classifyPromptComplexity,
  condenseAndPersistMemory,
  deduplicateContextChunks,
  estimateCostUsd,
  estimateMessagesTokens,
  estimateTokens,
  geminiCacheRegistry,
  getRollingSessionMemory,
  parseStructuredOutput,
  selectModelForProvider,
  trimConversationWindow,
  zodToJsonSchema,
  DEFAULT_OLLAMA_MODELS,
} from "./optimization";
import { recordAIUsageTelemetry } from "./telemetry";

export interface ProviderInvokePayload {
  model: string;
  staticPrefix: string;
  dynamicTail: string;
  messages: RouterChatMessage[];
  temperature: number;
  maxTokens: number;
  outputSchema?: z.ZodTypeAny;
  outputSchemaName?: string;
  /** Per-request BYOK credential passed directly into SDK constructor (never mutates process.env). */
  byokApiKey?: string;
  /** Skip Gemini explicit cache registry when using a user-supplied key. */
  disableExplicitCache?: boolean;
}

export interface ProviderInvokeOutput {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  cacheMode: "explicit" | "implicit_prefix_only" | "not_applicable";
}

export type ProviderRunner = (payload: ProviderInvokePayload) => Promise<ProviderInvokeOutput>;

interface OllamaProbeCache {
  checkedAt: number;
  baseUrl: string;
  reachable: boolean;
  models: string[];
  detail: string;
}

let ollamaHealthCache: OllamaProbeCache | null = null;

export function getGeminiApiKey(): string | undefined {
  return process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || undefined;
}

export function getKimiApiKey(): string | undefined {
  return process.env.MOONSHOT_API_KEY || process.env.KIMI_API_KEY || undefined;
}

export function isProviderConfigured(id: LLMProviderId): boolean {
  switch (id) {
    case "gemini":
      return Boolean(getGeminiApiKey()?.trim());
    case "claude":
      return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    case "openai":
      return Boolean(process.env.OPENAI_API_KEY?.trim());
    case "deepseek":
      return Boolean(process.env.DEEPSEEK_API_KEY?.trim());
    case "kimi":
      return Boolean(getKimiApiKey()?.trim());
    case "ollama":
      return Boolean(process.env.OLLAMA_BASE_URL?.trim());
    case "demo":
      return true;
  }
}

export async function probeOllamaHealth(forceRefresh = false): Promise<{
  configured: boolean;
  reachable: boolean;
  models: string[];
  detail: string;
}> {
  const baseUrl = process.env.OLLAMA_BASE_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) {
    return {
      configured: false,
      reachable: false,
      models: [...DEFAULT_OLLAMA_MODELS],
      detail: "OLLAMA_BASE_URL is not configured",
    };
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    ollamaHealthCache &&
    ollamaHealthCache.baseUrl === baseUrl &&
    now - ollamaHealthCache.checkedAt < 15_000
  ) {
    return {
      configured: true,
      reachable: ollamaHealthCache.reachable,
      models: ollamaHealthCache.models,
      detail: ollamaHealthCache.detail,
    };
  }

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(Math.min(1500, EXTERNAL_PROBE_TIMEOUT_MS)),
    });
    if (!res.ok) {
      ollamaHealthCache = {
        checkedAt: now,
        baseUrl,
        reachable: false,
        models: [...DEFAULT_OLLAMA_MODELS],
        detail: `Ollama HTTP ${res.status}`,
      };
      return { configured: true, ...ollamaHealthCache };
    }

    const json = (await res.json().catch(() => ({}))) as {
      models?: Array<{ name?: string }>;
    };
    const discovered = (json.models || [])
      .map((m) => m.name)
      .filter((n): n is string => Boolean(n));

    ollamaHealthCache = {
      checkedAt: now,
      baseUrl,
      reachable: true,
      models: discovered.length > 0 ? discovered : [...DEFAULT_OLLAMA_MODELS],
      detail:
        discovered.length > 0
          ? `Reachable (${discovered.length} model(s) ready)`
          : "Reachable at configured endpoint",
    };
    return { configured: true, ...ollamaHealthCache };
  } catch (err) {
    const rawDetail = err instanceof Error ? err.message : "Connection refused / timeout";
    const detail = redactSensitiveText(rawDetail);
    ollamaHealthCache = {
      checkedAt: now,
      baseUrl,
      reachable: false,
      models: [...DEFAULT_OLLAMA_MODELS],
      detail: `Unreachable (${detail})`,
    };
    return { configured: true, ...ollamaHealthCache };
  }
}

export async function getAllProvidersHealth(options?: {
  skipOllamaProbe?: boolean;
}): Promise<ProviderHealthStatus[]> {
  const skipOllama = options?.skipOllamaProbe ?? isVercelRuntime();
  const ollama = skipOllama
    ? {
        configured: false,
        reachable: false,
        models: [...DEFAULT_OLLAMA_MODELS],
        detail: "Ollama runs in localhost/Docker showcase mode (development branch).",
      }
    : await probeOllamaHealth();
  return [
    {
      id: "gemini",
      name: "Google Gemini",
      configured: isProviderConfigured("gemini"),
      status: isProviderConfigured("gemini") ? "active" : "unconfigured",
      models: ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"],
      detail: isProviderConfigured("gemini")
        ? "Official @google/genai SDK active (implicit + explicit caching)"
        : "GOOGLE_GENERATIVE_AI_API_KEY unset",
    },
    {
      id: "claude",
      name: "Anthropic Claude",
      configured: isProviderConfigured("claude"),
      status: isProviderConfigured("claude") ? "active" : "unconfigured",
      models: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest"],
      detail: isProviderConfigured("claude")
        ? "Official @anthropic-ai/sdk active"
        : "ANTHROPIC_API_KEY unset",
    },
    {
      id: "openai",
      name: "OpenAI (ChatGPT)",
      configured: isProviderConfigured("openai"),
      status: isProviderConfigured("openai") ? "active" : "unconfigured",
      models: ["gpt-4o-mini", "gpt-4o"],
      detail: isProviderConfigured("openai") ? "Official openai SDK active" : "OPENAI_API_KEY unset",
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      configured: isProviderConfigured("deepseek"),
      status: isProviderConfigured("deepseek") ? "active" : "unconfigured",
      models: ["deepseek-chat", "deepseek-reasoner"],
      detail: isProviderConfigured("deepseek")
        ? "OpenAI-compatible DeepSeek endpoint active"
        : "DEEPSEEK_API_KEY unset",
    },
    {
      id: "kimi",
      name: "Kimi / Moonshot",
      configured: isProviderConfigured("kimi"),
      status: isProviderConfigured("kimi") ? "active" : "unconfigured",
      models: ["moonshot-v1-8k", "moonshot-v1-32k"],
      detail: isProviderConfigured("kimi")
        ? "OpenAI-compatible Moonshot endpoint active"
        : "MOONSHOT_API_KEY / KIMI_API_KEY unset",
    },
    {
      id: "ollama",
      name: "Local Ollama",
      configured: ollama.configured,
      status: !ollama.configured ? "unconfigured" : ollama.reachable ? "active" : "fallback",
      models: ollama.models,
      detail: ollama.detail,
    },
  ];
}

function getProviderHttpStatus(error: unknown): number | undefined {
  const errObj = error as { statusCode?: unknown; status?: unknown; cause?: { status?: unknown }; message?: string } | null;
  const direct = Number(errObj?.statusCode ?? errObj?.status ?? errObj?.cause?.status);
  if (Number.isInteger(direct) && direct >= 400 && direct < 600) return direct;
  const match = String(errObj?.message || "").match(/\b(4\d{2}|5\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

function buildSystemInstruction(staticPrefix: string, dynamicTail: string, jsonSchemaHint?: string): string {
  return [
    staticPrefix,
    dynamicTail,
    jsonSchemaHint ? `Respond ONLY with strict valid JSON matching schema:\n${jsonSchemaHint}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function scrubKeyFromMessage(rawMessage: string, apiKey?: string): string {
  let msg = rawMessage;
  if (apiKey) {
    const trimmed = apiKey.trim();
    if (trimmed.length >= 4) {
      msg = msg.split(trimmed).join("[REDACTED_KEY]");
      const encoded = encodeURIComponent(trimmed);
      if (encoded !== trimmed) {
        msg = msg.split(encoded).join("[REDACTED_KEY]");
      }
    }
  }
  return redactSensitiveText(msg)
    .replace(/\b(?:AQ\.[A-Za-z0-9._-]{12,}|AIza[A-Za-z0-9._-]{10,})\b/g, "[REDACTED_KEY]")
    .replace(/\bsk-[A-Za-z0-9._-]{8,}\b/g, "[REDACTED_KEY]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

async function runGeminiNative(payload: ProviderInvokePayload): Promise<ProviderInvokeOutput> {
  const apiKey = payload.byokApiKey?.trim() || getGeminiApiKey();
  if (!apiKey) throw new Error("Gemini API key is not configured.");

  const ai = new GoogleGenAI({ apiKey });
  const candidateModels = payload.byokApiKey?.trim()
    ? [payload.model]
    : Array.from(
        new Set([payload.model, "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"])
      );

  const schemaJson = payload.outputSchema ? zodToJsonSchema(payload.outputSchema) : undefined;
  let lastErr: unknown = null;

  for (const candidateModel of candidateModels.slice(0, 3)) {
    try {
      const cacheInfo =
        payload.disableExplicitCache || Boolean(payload.byokApiKey?.trim())
          ? { cachedContentName: undefined, mode: "implicit_prefix_only" as const }
          : await geminiCacheRegistry.prepareContextCache({
              aiClient: ai,
              model: candidateModel,
              staticPrefix: payload.staticPrefix,
            });

      const volatilePrefix = payload.dynamicTail ? `${payload.dynamicTail}\n\n` : "";
      const formattedContents = payload.messages.map((m, idx) => {
        const isLastUser = idx === payload.messages.length - 1 && m.role === "user";
        const contentText =
          isLastUser && cacheInfo.cachedContentName && volatilePrefix
            ? `${volatilePrefix}${m.content}`
            : m.content;
        return {
          role: m.role === "assistant" ? ("model" as const) : ("user" as const),
          parts: [{ text: contentText }],
        };
      });

      const res = await ai.models.generateContent({
        model: candidateModel,
        contents: formattedContents,
        config: {
          temperature: payload.temperature,
          maxOutputTokens: payload.maxTokens,
          ...(cacheInfo.cachedContentName
            ? { cachedContent: cacheInfo.cachedContentName }
            : { systemInstruction: buildSystemInstruction(payload.staticPrefix, payload.dynamicTail) }),
          ...(schemaJson
            ? {
                responseMimeType: "application/json",
                responseJsonSchema: schemaJson,
              }
            : {}),
        },
      });

      const text = (res.text || "").trim();
      if (!text) {
        throw new Error(`Gemini model ${candidateModel} returned empty text.`);
      }

      const inputTokens =
        res.usageMetadata?.promptTokenCount ?? estimateMessagesTokens(payload.messages) + estimateTokens(payload.staticPrefix);
      const outputTokens = res.usageMetadata?.candidatesTokenCount ?? estimateTokens(text);
      const cachedTokens = res.usageMetadata?.cachedContentTokenCount ?? 0;

      return {
        text,
        model: candidateModel,
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheMode: cacheInfo.mode,
      };
    } catch (err) {
      lastErr = err;
      const status = getProviderHttpStatus(err);
      if (status === 404 || status === 429 || (status && status >= 500)) {
        continue;
      }
      throw err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || "Gemini request failed"));
}

async function runClaudeNative(payload: ProviderInvokePayload): Promise<ProviderInvokeOutput> {
  const apiKey = payload.byokApiKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured.");

  const anthropic = new Anthropic({ apiKey });
  const schemaHint = payload.outputSchema
    ? JSON.stringify(zodToJsonSchema(payload.outputSchema))
    : undefined;

  const systemText = buildSystemInstruction(payload.staticPrefix, payload.dynamicTail, schemaHint);
  const nonSystemMessages = payload.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: m.content,
    }));

  const response = await anthropic.messages.create({
    model: payload.model,
    max_tokens: payload.maxTokens,
    system: systemText,
    messages: nonSystemMessages,
  });

  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => ("text" in block ? block.text : ""))
    .join("")
    .trim();

  if (!text) {
    throw new Error("Claude returned empty response.");
  }

  return {
    text,
    model: payload.model,
    inputTokens: response.usage?.input_tokens ?? estimateMessagesTokens(payload.messages),
    outputTokens: response.usage?.output_tokens ?? estimateTokens(text),
    cachedTokens: response.usage?.cache_read_input_tokens ?? 0,
    cacheMode: "not_applicable",
  };
}

async function runOpenAICompatible(
  provider: "openai" | "deepseek" | "kimi" | "ollama",
  payload: ProviderInvokePayload
): Promise<ProviderInvokeOutput> {
  let apiKey = "";
  let baseURL: string | undefined;
  const overrideKey = payload.byokApiKey?.trim() || "";

  if (provider === "openai") {
    apiKey = overrideKey || process.env.OPENAI_API_KEY?.trim() || "";
  } else if (provider === "deepseek") {
    apiKey = overrideKey || process.env.DEEPSEEK_API_KEY?.trim() || "";
    baseURL = process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com/v1";
  } else if (provider === "kimi") {
    apiKey = overrideKey || getKimiApiKey()?.trim() || "";
    baseURL = process.env.MOONSHOT_BASE_URL?.trim() || "https://api.moonshot.cn/v1";
  } else {
    const rawOllama = process.env.OLLAMA_BASE_URL?.trim().replace(/\/+$/, "");
    if (!rawOllama) throw new Error("OLLAMA_BASE_URL is not configured.");
    const health = await probeOllamaHealth();
    if (!health.reachable) {
      throw new Error(`Ollama unavailable: ${health.detail}`);
    }
    apiKey = process.env.OLLAMA_API_KEY?.trim() || "ollama";
    baseURL = rawOllama.endsWith("/v1") ? rawOllama : `${rawOllama}/v1`;
  }

  if (!apiKey) {
    throw new Error(`${provider} API key is not configured.`);
  }

  const client = new OpenAI({
    apiKey,
    ...(baseURL ? { baseURL } : {}),
    timeout: provider === "ollama" ? 15_000 : 22_000,
    maxRetries: 1,
  });

  const schemaObj = payload.outputSchema ? zodToJsonSchema(payload.outputSchema) : undefined;
  const schemaHint = schemaObj ? JSON.stringify(schemaObj) : undefined;
  const systemText = buildSystemInstruction(
    payload.staticPrefix,
    payload.dynamicTail,
    provider === "openai" ? undefined : schemaHint
  );

  const openAiMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemText },
    ...payload.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
  ];

  const completion = await client.chat.completions.create({
    model: payload.model,
    messages: openAiMessages,
    temperature: payload.temperature,
    max_tokens: payload.maxTokens,
    ...(schemaObj && provider === "openai"
      ? {
          response_format: {
            type: "json_schema" as const,
            json_schema: {
              name: payload.outputSchemaName || "qbitx_structured_output",
              schema: schemaObj,
              strict: false,
            },
          },
        }
      : schemaObj
      ? { response_format: { type: "json_object" as const } }
      : {}),
  });

  const text = completion.choices?.[0]?.message?.content?.trim() || "";
  if (!text) {
    throw new Error(`${provider} returned empty response.`);
  }

  const usage = completion.usage as
    | {
        prompt_tokens?: number;
        completion_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      }
    | undefined;

  return {
    text,
    model: payload.model,
    inputTokens: usage?.prompt_tokens ?? estimateMessagesTokens(payload.messages),
    outputTokens: usage?.completion_tokens ?? estimateTokens(text),
    cachedTokens: usage?.prompt_tokens_details?.cached_tokens ?? 0,
    cacheMode: "not_applicable",
  };
}

export class UnifiedLLMRouter {
  private readonly runners: Partial<Record<Exclude<LLMProviderId, "demo">, ProviderRunner>>;

  constructor(customRunners?: Partial<Record<Exclude<LLMProviderId, "demo">, ProviderRunner>>) {
    this.runners = customRunners || {
      gemini: runGeminiNative,
      claude: runClaudeNative,
      openai: (p) => runOpenAICompatible("openai", p),
      deepseek: (p) => runOpenAICompatible("deepseek", p),
      kimi: (p) => runOpenAICompatible("kimi", p),
      ollama: (p) => runOpenAICompatible("ollama", p),
    };
  }

  private hasRunnerOrConfig(id: Exclude<LLMProviderId, "demo">): boolean {
    if (this.runners[id] && isProviderConfigured(id)) return true;
    return false;
  }

  resolveCandidateChain(
    preferred: LLMProviderPreference | undefined,
    complexity: "simple" | "complex",
    byokOverride?: AIRouterRequest["byokOverride"]
  ): Array<Exclude<LLMProviderId, "demo">> {
    if (byokOverride) {
      return this.runners[byokOverride.provider] ? [byokOverride.provider] : [];
    }
    if (preferred === "demo") return [];

    const envDefault = (process.env.AI_PROVIDER?.trim().toLowerCase() || "auto") as LLMProviderPreference;
    const requested = preferred && preferred !== "auto" ? preferred : envDefault;

    const cloudFallbackOrder: Array<Exclude<LLMProviderId, "demo">> = [
      "gemini",
      "openai",
      "claude",
      "deepseek",
      "kimi",
    ];

    const candidates: Array<Exclude<LLMProviderId, "demo">> = [];
    if (requested && requested !== "auto" && requested !== "demo") {
      candidates.push(requested);
    } else if (
      complexity === "simple" &&
      process.env.OLLAMA_PREFER_LOCAL === "true" &&
      isProviderConfigured("ollama")
    ) {
      candidates.push("ollama");
    }

    for (const c of cloudFallbackOrder) {
      if (!candidates.includes(c)) candidates.push(c);
    }
    if (isProviderConfigured("ollama") && !candidates.includes("ollama")) {
      candidates.push("ollama");
    }

    return candidates.filter((id) => this.hasRunnerOrConfig(id));
  }

  async generate<TSchema extends z.ZodTypeAny = z.ZodTypeAny>(
    request: AIRouterRequest<TSchema>
  ): Promise<AIRouterResult<TSchema["_output"]>> {
    const startedAt = Date.now();
    const rawHistory = request.conversationHistory || [];

    // Optimization 6: Semantic Chunk Deduplication (cosine > 0.92)
    const rawChunks = request.contextChunks || [];
    const dedup = deduplicateContextChunks(rawChunks, request.dedupThreshold ?? 0.92);

    // Optimization 4: Sliding-Window Context Trimming
    const windowResult = trimConversationWindow(rawHistory, {
      maxHistoryTokens: request.maxHistoryTokens,
      minRecentTurns: request.minRecentTurns,
    });

    // Optimization 5: Rolling Summary Memory (read existing + condense newly evicted turns)
    let rollingSummaryText: string | null = null;
    if (request.conversationId && request.context?.userId) {
      if (windowResult.evictedMessages.length > 0) {
        const updatedMemory = await condenseAndPersistMemory({
          conversationId: request.conversationId,
          userId: request.context.userId,
          evictedMessages: windowResult.evictedMessages,
        });
        rollingSummaryText = updatedMemory?.summaryText || null;
      } else {
        const existingMem = await getRollingSessionMemory(request.conversationId);
        rollingSummaryText = existingMem?.summaryText || null;
      }
    }

    // Optimization 1: Cheap-Model Routing classification
    const classification = classifyPromptComplexity({
      prompt: request.prompt,
      context: request.context,
      contextChunkCount: dedup.uniqueChunks.length,
      historyTurns: rawHistory.length,
      hasStructuredSchema: Boolean(request.outputSchema),
    });

    // Optimization 2: Deterministic Static-Prefix ordering (supports Gemini implicit + explicit cache)
    const curriculumContext =
      dedup.uniqueChunks.length > 0
        ? dedup.uniqueChunks
            .map(
              (c, idx) =>
                `[Source ${idx + 1}: ${c.title || c.source || c.id || "Curriculum"}]\n${c.content.trim()}`
            )
            .join("\n\n")
        : request.context?.staticSystemContext || "";

    const staticSystemPrompt = [
      request.systemPrompt || QBITX_SYSTEM_PROMPT,
      request.staticPrefix || "",
      request.context?.mode ? buildModeDirective(request.context.mode) : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const ordered = buildOrderedGeminiPrompts({
      staticSystemPrompt,
      staticCurriculumContext: curriculumContext,
      rollingSummary: rollingSummaryText || undefined,
      dynamicContext: buildDynamicContextText(request.context),
    });

    const invokeMessages: RouterChatMessage[] = [
      ...windowResult.keptMessages,
      { role: "user", content: request.prompt },
    ];

    const byokOverride = request.byokOverride;
    const isByok = Boolean(byokOverride);
    const keySource: "platform" | "byok" = isByok ? "byok" : "platform";
    const candidates = this.resolveCandidateChain(
      request.preferredProvider,
      classification.complexity,
      byokOverride
    );
    const errors: Array<{ provider: LLMProviderId; reason: string; status?: number }> = [];

    for (let i = 0; i < candidates.length; i += 1) {
      const candidateId = candidates[i];
      const runner = this.runners[candidateId];
      if (!runner) continue;

      const selectedModel = byokOverride?.model?.trim()
        ? byokOverride.model.trim()
        : selectModelForProvider(
            candidateId,
            classification.complexity,
            i === 0 ? request.preferredModel : undefined
          );

      try {
        const out = await runner({
          model: selectedModel,
          staticPrefix: ordered.staticPrefix,
          dynamicTail: ordered.dynamicTail,
          messages: invokeMessages,
          temperature: request.temperature ?? (request.outputSchema ? 0.2 : 0.4),
          maxTokens: request.maxTokens ?? 1200,
          outputSchema: request.outputSchema,
          outputSchemaName: request.outputSchemaName,
          byokApiKey: byokOverride?.apiKey,
          disableExplicitCache: isByok,
        });

        let parsedOutput: TSchema["_output"] | undefined;
        if (request.outputSchema) {
          parsedOutput = parseStructuredOutput(out.text, request.outputSchema);
        }

        const latencyMs = Math.max(1, Date.now() - startedAt);
        const estimatedCostUsd = isByok
          ? 0
          : estimateCostUsd({
              provider: candidateId,
              model: out.model,
              inputTokens: out.inputTokens,
              outputTokens: out.outputTokens,
              cachedTokens: out.cachedTokens,
            });

        const fallbackUsed = errors.length > 0;
        const routingReason = isByok
          ? `byok:${candidateId}(${out.model}) [${classification.complexity}]`
          : fallbackUsed
          ? `${errors.map((e) => `${e.provider}_failed(${e.reason})`).join(" -> ")} -> fallback:${candidateId}(${out.model}) [${classification.complexity}]`
          : `complexity:${classification.complexity} -> selected:${candidateId}(${out.model}) [${classification.reason}]`;

        const cacheHit = out.cachedTokens > 0;

        if (!request.skipTelemetry) {
          await recordAIUsageTelemetry({
            userId: request.context?.userId || null,
            conversationId: request.conversationId || request.context?.conversationId || null,
            provider: candidateId,
            model: out.model,
            routingReason,
            complexity: classification.complexity,
            inputTokens: out.inputTokens,
            outputTokens: out.outputTokens,
            cachedTokens: out.cachedTokens,
            dedupedChunksCount: dedup.dedupedCount,
            latencyMs,
            estimatedCostUsd,
            isDemo: false,
            fallbackUsed,
            cacheHit,
            metadata: {
              cacheMode: out.cacheMode,
              evictedTurnsCount: windowResult.evictedMessages.length,
              summaryUsed: Boolean(rollingSummaryText),
              keySource,
            },
          });
        }

        return {
          content: out.text,
          parsed: parsedOutput,
          provider: candidateId,
          model: out.model,
          configured: true,
          fallbackUsed,
          isDemo: false,
          routingReason,
          complexity: classification.complexity,
          inputTokens: out.inputTokens,
          outputTokens: out.outputTokens,
          cachedTokens: out.cachedTokens,
          cacheMode: out.cacheMode,
          cacheHit,
          dedupedChunksCount: dedup.dedupedCount,
          evictedTurnsCount: windowResult.evictedMessages.length,
          summaryUsed: Boolean(rollingSummaryText),
          latencyMs,
          estimatedCostUsd,
          keySource,
        };
      } catch (err) {
        const rawReason = err instanceof Error ? err.message : String(err);
        const reason = scrubKeyFromMessage(rawReason, byokOverride?.apiKey).slice(0, 140);
        const status = getProviderHttpStatus(err);
        errors.push({ provider: candidateId, reason, status });
      }
    }

    const lastStatus = errors.find((e) => e.status)?.status;
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const routingReason = isByok
      ? `byok_failed(${errors.map((e) => `${e.provider}:${e.reason}`).join("; ")})`
      : errors.length > 0
      ? `all_live_providers_failed(${errors.map((e) => `${e.provider}:${e.reason}`).join("; ")}) -> fallback:demo`
      : request.preferredProvider === "demo"
      ? "explicit_demo_requested"
      : "unconfigured_env -> fallback:demo";

    // Never silently fall back to DemoAI or platform keys when a user's BYOK key fails
    if (byokOverride) {
      const status = lastStatus ?? 502;
      const errDetail = errors[0]?.reason || "Provider request failed.";
      const displayLabel =
        byokOverride.provider === "claude"
          ? "Anthropic Claude"
          : byokOverride.provider === "openai"
          ? "OpenAI"
          : byokOverride.provider === "deepseek"
          ? "DeepSeek"
          : byokOverride.provider === "kimi"
          ? "Kimi / Moonshot"
          : "Google Gemini";
      const friendlyMessage =
        status === 401 || status === 403
          ? `${displayLabel} rejected your API key (HTTP ${status}). Verify the key or switch back to Platform Gemini.`
          : status === 429
          ? `${displayLabel} rate limit or quota exceeded (HTTP 429). Retry shortly or switch back to Platform Gemini.`
          : `${displayLabel} BYOK error: ${errDetail}`;

      return {
        content: "",
        provider: byokOverride.provider,
        model: byokOverride.model || "error",
        configured: true,
        fallbackUsed: false,
        isDemo: false,
        routingReason,
        complexity: classification.complexity,
        inputTokens: estimateMessagesTokens(invokeMessages),
        outputTokens: 0,
        cachedTokens: 0,
        cacheMode: "not_applicable",
        cacheHit: false,
        dedupedChunksCount: dedup.dedupedCount,
        evictedTurnsCount: windowResult.evictedMessages.length,
        summaryUsed: Boolean(rollingSummaryText),
        latencyMs,
        estimatedCostUsd: 0,
        providerStatus: status,
        keySource: "byok",
        errorReason: friendlyMessage,
        byokError: {
          errorCode: "BYOK_KEY_ERROR",
          provider: byokOverride.provider,
          status,
          message: friendlyMessage,
        },
      };
    }

    if (request.allowDemoFallback === false) {
      return {
        content: "",
        provider: errors[0]?.provider || "gemini",
        model: errors.length > 0 ? "error" : "unconfigured",
        configured: errors.length > 0,
        fallbackUsed: false,
        isDemo: false,
        routingReason,
        complexity: classification.complexity,
        inputTokens: estimateMessagesTokens(invokeMessages),
        outputTokens: 0,
        cachedTokens: 0,
        cacheMode: "not_applicable",
        cacheHit: false,
        dedupedChunksCount: dedup.dedupedCount,
        evictedTurnsCount: windowResult.evictedMessages.length,
        summaryUsed: Boolean(rollingSummaryText),
        latencyMs,
        estimatedCostUsd: 0,
        providerStatus: lastStatus,
        keySource: "platform",
        errorReason: errors[0]?.reason,
      };
    }

    // Explicit DemoAI fallback when zero live providers are configured or reachable
    const demo = new DemoAIProvider();
    const demoPayload = await demo.sendMessage(request.prompt, request.context);

    return {
      content: demoPayload.text,
      provider: "demo",
      model: demo.getProviderName(),
      configured: false,
      fallbackUsed: true,
      isDemo: true,
      routingReason,
      complexity: classification.complexity,
      inputTokens: estimateMessagesTokens(invokeMessages),
      outputTokens: estimateTokens(demoPayload.text),
      cachedTokens: 0,
      cacheMode: "not_applicable",
      cacheHit: false,
      dedupedChunksCount: dedup.dedupedCount,
      evictedTurnsCount: windowResult.evictedMessages.length,
      summaryUsed: Boolean(rollingSummaryText),
      latencyMs,
      estimatedCostUsd: 0,
      providerStatus: lastStatus,
      keySource: "platform",
    };
  }
}

export const aiRouter = new UnifiedLLMRouter();
