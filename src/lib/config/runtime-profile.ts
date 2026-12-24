/**
 * Runtime deployment profile helpers distinguishing Vercel Hobby serverless
 * deployments from full localhost/Docker showcase environments.
 */

export const VERCEL_HOBBY_MAX_BODY_BYTES = 4_500_000;
export const VERCEL_HOBBY_MAX_DURATION_SECONDS = 60;
export const VERCEL_HOBBY_CRON_SCHEDULE = "0 6 * * *";
export const EXTERNAL_PROBE_TIMEOUT_MS = 2_000;
export const EXTERNAL_PROBE_HARD_CAP_MS = 2_500;

export type DeploymentProfileMode = "vercel-hobby" | "localhost-showcase";
export type ExternalServiceAvailability = "configured" | "unconfigured" | "local-only";

export interface ExternalServiceProbe {
  id: "ollama" | "n8n" | "temporal" | "dagster";
  label: string;
  availability: ExternalServiceAvailability;
  endpointConfigured: boolean;
  note: string;
}

export interface RuntimeProfile {
  mode: DeploymentProfileMode;
  isVercel: boolean;
  vercelEnv: string | null;
  limits: {
    maxRequestBodyBytes: number;
    maxDurationSeconds: number;
    maxBundleMb: number;
    cronSchedule: string;
  };
  capabilities: {
    cloudLlmRouter: boolean;
    tokenOptimizations: boolean;
    hybridRag: boolean;
    langGraphSupervisor: boolean;
    mcpStreamableHttp: boolean;
    nativeEventBus: boolean;
    docsEvalViewer: boolean;
    localOllama: boolean;
    dockerComposeServices: boolean;
    stdioMcp: boolean;
    cliEvalRunner: boolean;
    bulkSeeders: boolean;
  };
  externalServices: ExternalServiceProbe[];
}

export function isVercelRuntime(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
}

export function getExternalServiceProbes(isVercel = isVercelRuntime()): ExternalServiceProbe[] {
  const ollamaUrl = process.env.OLLAMA_BASE_URL?.trim();
  const n8nUrl = process.env.N8N_WEBHOOK_URL?.trim();
  const temporalAddr = process.env.TEMPORAL_ADDRESS?.trim();
  const dagsterUrl = process.env.DAGSTER_GRAPHQL_URL?.trim();

  const probeOptionalUrl = (
    id: ExternalServiceProbe["id"],
    label: string,
    rawUrl: string | undefined,
    localOnlyByDefault: boolean
  ): ExternalServiceProbe => {
    const endpointConfigured = Boolean(rawUrl);
    if (isVercel && localOnlyByDefault && (!rawUrl || /localhost|127\.0\.0\.1/i.test(rawUrl))) {
      return {
        id,
        label,
        availability: "local-only",
        endpointConfigured: false,
        note: `${label} runs in localhost/Docker showcase mode (development branch).`,
      };
    }

    return {
      id,
      label,
      availability: endpointConfigured ? "configured" : "unconfigured",
      endpointConfigured,
      note: endpointConfigured
        ? `Configured via external endpoint for ${label}.`
        : isVercel
        ? `${label} endpoint is not configured on Vercel; native TypeScript/cloud fallback active.`
        : `${label} endpoint is not configured; start Docker Compose or set env URL.`,
    };
  };

  return [
    probeOptionalUrl("ollama", "Local Ollama", ollamaUrl, true),
    probeOptionalUrl("n8n", "n8n Webhooks", n8nUrl, false),
    probeOptionalUrl("temporal", "Temporal Workflows", temporalAddr, false),
    probeOptionalUrl("dagster", "Dagster Asset Pipelines", dagsterUrl, true),
  ];
}

export function getRuntimeProfile(): RuntimeProfile {
  const isVercel = isVercelRuntime();

  return {
    mode: isVercel ? "vercel-hobby" : "localhost-showcase",
    isVercel,
    vercelEnv: process.env.VERCEL_ENV?.trim() || null,
    limits: {
      maxRequestBodyBytes: VERCEL_HOBBY_MAX_BODY_BYTES,
      maxDurationSeconds: VERCEL_HOBBY_MAX_DURATION_SECONDS,
      maxBundleMb: 250,
      cronSchedule: VERCEL_HOBBY_CRON_SCHEDULE,
    },
    capabilities: {
      cloudLlmRouter: true,
      tokenOptimizations: true,
      hybridRag: true,
      langGraphSupervisor: true,
      mcpStreamableHttp: true,
      nativeEventBus: true,
      docsEvalViewer: true,
      localOllama: !isVercel,
      dockerComposeServices: !isVercel,
      stdioMcp: !isVercel,
      cliEvalRunner: !isVercel,
      bulkSeeders: !isVercel,
    },
    externalServices: getExternalServiceProbes(isVercel),
  };
}

export function getMaxRagPayloadBytes(): number {
  const override = Number(process.env.RAG_MAX_PAYLOAD_BYTES || 0);
  if (Number.isFinite(override) && override > 0) {
    return Math.min(override, VERCEL_HOBBY_MAX_BODY_BYTES);
  }
  return VERCEL_HOBBY_MAX_BODY_BYTES;
}

export function checkPayloadSizeWithinLimit(
  byteLength: number,
  maxBytes = getMaxRagPayloadBytes()
): { ok: true; bytes: number; maxBytes: number } | { ok: false; bytes: number; maxBytes: number } {
  if (byteLength > maxBytes) {
    return { ok: false, bytes: byteLength, maxBytes };
  }
  return { ok: true, bytes: byteLength, maxBytes };
}

/**
 * Strip credentialed URLs, bearer tokens, and common API-key formats from
 * diagnostic strings before surfacing them via telemetry endpoints or SSE.
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/(https?|postgresql?|postgres|mongodb|redis):\/\/[^:\s]+:[^@\s]+@([^\s]+)/gi, "$1://***:***@$2")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:AIza[0-9A-Za-z_-]{16,}|sk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{16,}|re_[A-Za-z0-9_]{16,})\b/g, "[REDACTED]");
}

/**
 * Hard time-cap wrapper for health/status probes with clean timer cleanup.
 */
export async function withProbeTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallback: T
): Promise<T> {
  const safeMs = Math.max(100, Math.min(EXTERNAL_PROBE_HARD_CAP_MS, timeoutMs));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), safeMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
