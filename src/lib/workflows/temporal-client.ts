import {
  EXTERNAL_PROBE_TIMEOUT_MS,
  redactSensitiveText,
} from "@/lib/config/runtime-profile";

export interface TemporalHealthResult {
  configured: boolean;
  reachable: boolean;
  status: "active" | "fallback" | "unconfigured";
  bridgeUrl: string | null;
  detail: string;
}

export interface TemporalTriggerResult {
  dispatched: boolean;
  mode: "temporal" | "native_fallback";
  workflowId?: string;
  runId?: string;
  reason?: string;
}

export function getTemporalBridgeUrl(): string | undefined {
  const url = process.env.TEMPORAL_BRIDGE_URL?.trim();
  return url ? url.replace(/\/+$/, "") : undefined;
}

export async function checkTemporalHealth(): Promise<TemporalHealthResult> {
  const bridgeUrl = getTemporalBridgeUrl();
  if (!bridgeUrl) {
    return {
      configured: false,
      reachable: false,
      status: "unconfigured",
      bridgeUrl: null,
      detail: "TEMPORAL_BRIDGE_URL is not configured; using native EventBus fallback.",
    };
  }

  try {
    const res = await fetch(`${bridgeUrl}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(EXTERNAL_PROBE_TIMEOUT_MS),
    });
    if (!res.ok) {
      return {
        configured: true,
        reachable: false,
        status: "fallback",
        bridgeUrl,
        detail: `Temporal bridge returned HTTP ${res.status}; falling back to native WorkflowEngine.`,
      };
    }
    return {
      configured: true,
      reachable: true,
      status: "active",
      bridgeUrl,
      detail: "Temporal worker bridge healthy and ready.",
    };
  } catch (err) {
    const reason = redactSensitiveText(err instanceof Error ? err.message : "offline");
    return {
      configured: true,
      reachable: false,
      status: "fallback",
      bridgeUrl,
      detail: `Temporal bridge unreachable (${reason}); falling back to native WorkflowEngine.`,
    };
  }
}

export async function triggerTemporalWorkflow(params: {
  workflowName: "ragBatchIndexWorkflow" | "scheduledEvalWorkflow";
  workflowId?: string;
  input: Record<string, unknown>;
}): Promise<TemporalTriggerResult> {
  const bridgeUrl = getTemporalBridgeUrl();
  if (!bridgeUrl) {
    return {
      dispatched: false,
      mode: "native_fallback",
      reason: "TEMPORAL_BRIDGE_URL unset",
    };
  }

  try {
    const res = await fetch(`${bridgeUrl}/workflows/trigger`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workflowName: params.workflowName,
        workflowId: params.workflowId || `qbitx-${params.workflowName}-${Date.now()}`,
        input: params.input,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        dispatched: false,
        mode: "native_fallback",
        reason: `Temporal bridge HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as { workflowId?: string; runId?: string };
    return {
      dispatched: true,
      mode: "temporal",
      workflowId: data.workflowId,
      runId: data.runId,
    };
  } catch (err) {
    return {
      dispatched: false,
      mode: "native_fallback",
      reason: err instanceof Error ? err.message : "Temporal trigger failed",
    };
  }
}
