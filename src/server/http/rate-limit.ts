import { NextRequest, NextResponse } from "next/server";

export interface RateLimitOptions {
  keyPrefix: string;
  userId?: string;
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  backend: "upstash-redis" | "postgres" | "memory";
}

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;

export function isUpstashRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

export function getRateLimitBackend(): "upstash-redis" | "postgres" | "memory" {
  if (isUpstashRedisConfigured()) return "upstash-redis";
  if (process.env.RATE_LIMIT_BACKEND === "postgres") return "postgres";
  return "memory";
}

function extractClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0].trim() || "unknown";
  }
  const realIp = request.headers.get("x-real-ip");
  return realIp ? realIp.trim() : "local";
}

function pruneExpiredBuckets(now: number, maxWindowMs: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, timestamps] of buckets.entries()) {
    const active = timestamps.filter((ts) => now - ts < maxWindowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      buckets.set(key, active);
    }
  }
}

export function resolveEffectiveMaxRequests(options: RateLimitOptions): number {
  const configuredCap = parseInt(process.env.RATE_LIMIT_MAX || "", 10);
  if (
    Number.isFinite(configuredCap) &&
    configuredCap > 0 &&
    options.keyPrefix.startsWith("ai:")
  ) {
    return configuredCap;
  }
  return options.maxRequests;
}

export function attachRateLimitHeaders<T extends NextResponse>(
  response: T,
  result: Pick<RateLimitResult, "limit" | "remaining" | "resetAt" | "retryAfterSeconds" | "allowed">
): T {
  response.headers.set("X-RateLimit-Limit", String(result.limit));
  response.headers.set("X-RateLimit-Remaining", String(Math.max(0, result.remaining)));
  response.headers.set("X-RateLimit-Reset", String(Math.ceil(result.resetAt / 1000)));
  if (!result.allowed) {
    response.headers.set("Retry-After", String(Math.max(1, result.retryAfterSeconds)));
  }
  return response;
}

export function checkRateLimit(
  request: NextRequest,
  options: RateLimitOptions
): RateLimitResult {
  const now = Date.now();
  const effectiveMax = resolveEffectiveMaxRequests(options);

  pruneExpiredBuckets(now, options.windowMs);

  const clientKey = options.userId || extractClientIp(request);
  const bucketKey = `${options.keyPrefix}:${clientKey}`;
  const recent = (buckets.get(bucketKey) || []).filter(
    (ts) => now - ts < options.windowMs
  );

  if (recent.length >= effectiveMax) {
    const oldest = recent[0] ?? now;
    const resetAt = oldest + options.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    buckets.set(bucketKey, recent);
    return {
      allowed: false,
      limit: effectiveMax,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
      backend: "memory",
    };
  }

  recent.push(now);
  buckets.set(bucketKey, recent);

  return {
    allowed: true,
    limit: effectiveMax,
    remaining: Math.max(0, effectiveMax - recent.length),
    resetAt: now + options.windowMs,
    retryAfterSeconds: 0,
    backend: "memory",
  };
}

export async function checkRateLimitShared(
  request: NextRequest,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  if (!isUpstashRedisConfigured()) {
    return checkRateLimit(request, options);
  }

  const now = Date.now();
  const effectiveMax = resolveEffectiveMaxRequests(options);
  const clientKey = options.userId || extractClientIp(request);
  const windowBucket = Math.floor(now / options.windowMs);
  const redisKey = `qbitx:rl:${options.keyPrefix}:${clientKey}:${windowBucket}`;
  const resetAt = (windowBucket + 1) * options.windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));

  try {
    const baseUrl = (process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || "";

    const res = await fetch(`${baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, options.windowMs],
      ]),
    });

    if (!res.ok) {
      return checkRateLimit(request, options);
    }

    const pipelineJson = (await res.json()) as Array<{ result?: number }>;
    const count = Number(pipelineJson?.[0]?.result ?? 1);
    const allowed = count <= effectiveMax;

    return {
      allowed,
      limit: effectiveMax,
      remaining: Math.max(0, effectiveMax - count),
      resetAt,
      retryAfterSeconds: allowed ? 0 : retryAfterSeconds,
      backend: "upstash-redis",
    };
  } catch {
    // Graceful fallback to local sliding window when Redis is temporarily unreachable
    return checkRateLimit(request, options);
  }
}

export function applyRateLimit(
  request: NextRequest,
  options: RateLimitOptions
): NextResponse | null {
  const result = checkRateLimit(request, options);
  if (result.allowed) {
    return null;
  }

  return attachRateLimitHeaders(
    NextResponse.json(
      {
        success: false,
        error: `Rate limit exceeded for ${options.keyPrefix}. Try again in ${result.retryAfterSeconds}s.`,
        retryAfterSeconds: result.retryAfterSeconds,
      },
      { status: 429 }
    ),
    result
  );
}

export async function applyRateLimitShared(
  request: NextRequest,
  options: RateLimitOptions
): Promise<{ blockedResponse: NextResponse | null; state: RateLimitResult }> {
  const state = await checkRateLimitShared(request, options);
  if (state.allowed) {
    return { blockedResponse: null, state };
  }

  const blockedResponse = attachRateLimitHeaders(
    NextResponse.json(
      {
        success: false,
        error: `Rate limit exceeded for ${options.keyPrefix}. Try again in ${state.retryAfterSeconds}s.`,
        retryAfterSeconds: state.retryAfterSeconds,
      },
      { status: 429 }
    ),
    state
  );

  return { blockedResponse, state };
}

export function clearRateLimitStore() {
  buckets.clear();
}
