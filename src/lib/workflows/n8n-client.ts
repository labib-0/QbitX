import crypto from "node:crypto";

export interface N8nDispatchResult {
  dispatched: boolean;
  status: "sent" | "unconfigured" | "failed";
  httpStatus?: number;
  error?: string;
}

export function getN8nWebhookUrl(): string | undefined {
  const url = process.env.N8N_WEBHOOK_URL?.trim();
  return url || undefined;
}

export function getN8nWebhookSecret(): string | undefined {
  const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
  return secret || undefined;
}

export function signWebhookPayload(
  secret: string,
  timestamp: string,
  rawBody: string
): string {
  const signedContent = `${timestamp}.${rawBody}`;
  return crypto.createHmac("sha256", secret).update(signedContent, "utf8").digest("hex");
}

export function verifyWebhookSignature(params: {
  secret: string;
  signatureHeader: string;
  timestampHeader?: string | null;
  rawBody: string;
  maxSkewSeconds?: number;
}): { valid: boolean; reason?: string } {
  const sigClean = params.signatureHeader.replace(/^sha256=/i, "").trim();
  if (!sigClean) {
    return { valid: false, reason: "Missing webhook signature" };
  }
  if (!/^[0-9a-f]{64}$/i.test(sigClean)) {
    return { valid: false, reason: "Malformed HMAC signature format" };
  }

  const timestamp = (params.timestampHeader || "").trim();
  if (timestamp) {
    const tsNum = Number(timestamp);
    const maxSkew = params.maxSkewSeconds ?? 300;
    if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > maxSkew) {
      return { valid: false, reason: "Webhook timestamp outside allowed tolerance window" };
    }
  }

  const expectedHex = signWebhookPayload(params.secret, timestamp, params.rawBody);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const providedBuf = Buffer.from(sigClean, "hex");

  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: "Invalid HMAC signature length" };
  }

  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, reason: "HMAC signature mismatch" };
  }

  return { valid: true };
}

export async function dispatchN8nWebhook(params: {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}): Promise<N8nDispatchResult> {
  const url = getN8nWebhookUrl();
  if (!url) {
    return { dispatched: false, status: "unconfigured" };
  }

  const body = JSON.stringify({
    eventId: params.eventId,
    eventType: params.eventType,
    timestamp: new Date().toISOString(),
    payload: params.payload,
  });

  const timestamp = String(Math.floor(Date.now() / 1000));
  const secret = getN8nWebhookSecret();
  const signature = secret ? signWebhookPayload(secret, timestamp, body) : "";

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-qbitx-event": params.eventType,
        "x-qbitx-timestamp": timestamp,
        ...(signature ? { "x-qbitx-signature": `sha256=${signature}` } : {}),
      },
      body,
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        dispatched: false,
        status: "failed",
        httpStatus: res.status,
        error: `HTTP ${res.status}`,
      };
    }

    return { dispatched: true, status: "sent", httpStatus: res.status };
  } catch (err) {
    return {
      dispatched: false,
      status: "failed",
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
