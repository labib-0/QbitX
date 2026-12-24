import {
  EXTERNAL_PROBE_TIMEOUT_MS,
  redactSensitiveText,
} from "@/lib/config/runtime-profile";

export interface DagsterHealthResult {
  configured: boolean;
  reachable: boolean;
  status: "active" | "fallback" | "unconfigured";
  graphqlUrl: string | null;
  version?: string;
  detail: string;
}

export interface DagsterTriggerResult {
  dispatched: boolean;
  mode: "dagster" | "native_fallback";
  runId?: string;
  assets?: string[];
  reason?: string;
}

export function getDagsterGraphqlUrl(): string | undefined {
  const raw = process.env.DAGSTER_GRAPHQL_URL?.trim();
  return raw ? raw.replace(/\/+$/, "") : undefined;
}

async function queryDagsterGraphql<T>(
  graphqlUrl: string,
  query: string,
  variables?: Record<string, unknown>,
  timeoutMs = 4000
): Promise<T> {
  const res = await fetch(graphqlUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`Dagster GraphQL HTTP ${res.status}`);
  }
  const json = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || "Dagster GraphQL error");
  }
  if (!json.data) {
    throw new Error("Dagster returned empty data");
  }
  return json.data;
}

export async function checkDagsterHealth(): Promise<DagsterHealthResult> {
  const graphqlUrl = getDagsterGraphqlUrl();
  if (!graphqlUrl) {
    return {
      configured: false,
      reachable: false,
      status: "unconfigured",
      graphqlUrl: null,
      detail: "DAGSTER_GRAPHQL_URL is not configured; using native TypeScript fallback.",
    };
  }

  try {
    const data = await queryDagsterGraphql<{ version?: string }>(
      graphqlUrl,
      `query QbitXDagsterVersion { version }`,
      undefined,
      EXTERNAL_PROBE_TIMEOUT_MS
    );
    return {
      configured: true,
      reachable: true,
      status: "active",
      graphqlUrl,
      version: data.version || "unknown",
      detail: `Dagster GraphQL active (${data.version || "connected"}).`,
    };
  } catch (err) {
    const reason = redactSensitiveText(err instanceof Error ? err.message : "offline");
    return {
      configured: true,
      reachable: false,
      status: "fallback",
      graphqlUrl,
      detail: `Dagster GraphQL unreachable (${reason}); falling back cleanly.`,
    };
  }
}

export async function listDagsterAssetStatus(): Promise<{
  available: boolean;
  assets: Array<{ key: string; opName?: string }>;
}> {
  const graphqlUrl = getDagsterGraphqlUrl();
  if (!graphqlUrl) {
    return { available: false, assets: [] };
  }

  try {
    const data = await queryDagsterGraphql<{
      assetsOrError?: {
        nodes?: Array<{ key?: { path?: string[] }; definition?: { opNames?: string[] } }>;
      };
    }>(
      graphqlUrl,
      `query QbitXAssets {
        assetsOrError {
          ... on AssetConnection {
            nodes {
              key { path }
              definition { opNames }
            }
          }
        }
      }`
    );

    const nodes = data.assetsOrError?.nodes || [];
    return {
      available: true,
      assets: nodes.map((n) => ({
        key: (n.key?.path || []).join("/"),
        opName: n.definition?.opNames?.[0],
      })),
    };
  } catch {
    return { available: false, assets: [] };
  }
}

export async function triggerDagsterMaterialization(
  assetKeys: string[] = ["raw_curriculum_docs", "semantic_chunks", "pgvector_embeddings", "rag_eval_report"]
): Promise<DagsterTriggerResult> {
  const graphqlUrl = getDagsterGraphqlUrl();
  if (!graphqlUrl) {
    return {
      dispatched: false,
      mode: "native_fallback",
      reason: "DAGSTER_GRAPHQL_URL unset",
    };
  }

  try {
    const data = await queryDagsterGraphql<{
      launchRun?: { run?: { runId?: string } };
    }>(
      graphqlUrl,
      `mutation TriggerQbitXPipeline($assetSelection: [AssetKeyInput!]) {
        launchRun(executionParams: {
          selector: {
            repositoryLocationName: "qbitx_dagster",
            repositoryName: "__repository__",
            jobName: "__ASSET_JOB",
            assetSelection: $assetSelection
          }
        }) {
          ... on LaunchRunSuccess {
            run { runId }
          }
        }
      }`,
      {
        assetSelection: assetKeys.map((k) => ({ path: [k] })),
      }
    );

    const runId = data.launchRun?.run?.runId;
    if (!runId) {
      return {
        dispatched: false,
        mode: "native_fallback",
        reason: "Dagster did not return a runId",
      };
    }

    return {
      dispatched: true,
      mode: "dagster",
      runId,
      assets: assetKeys,
    };
  } catch (err) {
    return {
      dispatched: false,
      mode: "native_fallback",
      reason: err instanceof Error ? err.message : "Dagster GraphQL launch failed",
    };
  }
}
