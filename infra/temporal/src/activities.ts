import crypto from "node:crypto";

export interface ReindexRagInput {
  sourceId?: string;
  courseId?: string;
  lessonId?: string;
  force?: boolean;
}

export async function reindexCurriculumRagActivity(input: ReindexRagInput): Promise<{
  status: string;
  detail: string;
}> {
  const baseUrl = (process.env.QBITX_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const cronSecret = process.env.CRON_SECRET || "";

  try {
    const res = await fetch(`${baseUrl}/api/cron/run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cronSecret ? { Authorization: `Bearer ${cronSecret}` } : {}),
      },
      body: JSON.stringify({ source: "temporal", task: "rag_reindex", input }),
      signal: AbortSignal.timeout(15_000),
    });

    return {
      status: res.ok ? "completed" : "http_error",
      detail: `Called ${baseUrl}/api/cron/run -> HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      status: "offline",
      detail: err instanceof Error ? err.message : "Failed calling QbitX API",
    };
  }
}

export async function runScheduledEvalActivity(dataset = "qbitx-golden.json"): Promise<{
  status: string;
  dataset: string;
  checkedAt: string;
}> {
  return {
    status: "completed",
    dataset,
    checkedAt: new Date().toISOString(),
  };
}

export async function notifyWorkflowCompletionActivity(params: {
  eventType: string;
  targetId: string;
  data: Record<string, unknown>;
}): Promise<{ delivered: boolean }> {
  const baseUrl = (process.env.QBITX_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const secret = process.env.N8N_WEBHOOK_SECRET || "";
  if (!secret) {
    return { delivered: false };
  }

  const rawBody = JSON.stringify({
    eventType: params.eventType,
    actorId: "system",
    targetId: params.targetId,
    data: params.data,
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${rawBody}`, "utf8")
    .digest("hex");

  const res = await fetch(`${baseUrl}/api/webhooks/n8n`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-qbitx-timestamp": ts,
      "x-qbitx-signature": `sha256=${sig}`,
    },
    body: rawBody,
    signal: AbortSignal.timeout(8000),
  });

  return { delivered: res.ok };
}
