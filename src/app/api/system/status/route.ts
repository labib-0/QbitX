import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { getAllProvidersHealth, getAIUsageSummary, isProviderConfigured, probeOllamaHealth } from "@/lib/ai";
import { hasPgVectorEmbeddingColumn } from "@/lib/rag";
import { DEFAULT_AGENT_MAX_HOPS, DEFAULT_GRAPH_RECURSION_LIMIT } from "@/lib/agents";
import { getLifecycleDescriptiveAnalytics } from "@/lib/evals";
import { withInternalMcpClient } from "@/lib/mcp";
import {
  checkDagsterHealth,
  checkTemporalHealth,
  getN8nWebhookUrl,
  workflowEngine,
} from "@/lib/workflows";
import {
  EXTERNAL_PROBE_HARD_CAP_MS,
  getRuntimeProfile,
  isVercelRuntime,
  redactSensitiveText,
  withProbeTimeout,
} from "@/lib/config/runtime-profile";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export type SubsystemStatusKind = "active" | "fallback" | "local-only" | "unconfigured";

export interface SystemSubsystemEntry {
  id: string;
  name: string;
  category: "database" | "llm" | "rag" | "agents" | "mcp" | "workflows" | "orchestrator";
  status: SubsystemStatusKind;
  detail: string;
  metrics?: Record<string, string | number | boolean>;
}

export async function GET() {
  const checkedAt = new Date().toISOString();
  const profile = getRuntimeProfile();
  const isVercel = isVercelRuntime();

  await ensureDbSchema().catch(() => undefined);

  // 1. PostgreSQL + pgvector + table counts
  let dbConnected = false;
  let dbLatencyMs = 0;
  let pgvectorExtensionVersion: string | null = null;
  let pgvectorColumnActive = false;
  let ragDocumentCount = 0;
  let ragChunkCount = 0;
  let automationLogsCount = 0;
  let demoCallsCount = 0;
  let rollingMemorySessionsCount = 0;
  let aiConversationsCount = 0;

  try {
    const start = performance.now();
    await db.execute(sql`SELECT 1`);
    dbLatencyMs = Math.max(1, Math.round(performance.now() - start));
    dbConnected = true;

    try {
      const extRes = (await db.execute(
        sql`SELECT extname, extversion FROM pg_extension WHERE extname = 'vector' LIMIT 1`
      )) as { rows?: Array<{ extname?: string; extversion?: string }> } | Array<{ extname?: string; extversion?: string }>;
      const extRows = Array.isArray(extRes) ? extRes : extRes.rows || [];
      if (extRows[0]?.extname === "vector") {
        pgvectorExtensionVersion = String(extRows[0].extversion || "installed");
      }
    } catch {
      pgvectorExtensionVersion = null;
    }

    pgvectorColumnActive = await hasPgVectorEmbeddingColumn();

    const [docRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.ragDocuments);
    ragDocumentCount = Number(docRow?.count || 0);

    const [chunkRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.ragChunks);
    ragChunkCount = Number(chunkRow?.count || 0);

    const [wfRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.automationLogs);
    automationLogsCount = Number(wfRow?.count || 0);

    const [demoRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.aiUsageLogs)
      .where(eq(schema.aiUsageLogs.isDemo, true));
    demoCallsCount = Number(demoRow?.count || 0);

    const [memRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.aiSessionMemories);
    rollingMemorySessionsCount = Number(memRow?.count || 0);

    const [convRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.aiConversations);
    aiConversationsCount = Number(convRow?.count || 0);
  } catch {
    dbConnected = false;
  }

  // 2-4. Run independent LLM, MCP & orchestrator probes concurrently with hard <= 2500ms caps
  const fallbackOllamaProbe = {
    configured: false,
    reachable: false,
    models: ["qwen3.5:4b", "llama3.2", "deepseek-r1"],
    detail: isVercel
      ? "Ollama runs in localhost/Docker showcase mode (development branch)."
      : "Ollama probe timed out (> 2500ms); falling back to cloud/deterministic providers.",
  };

  const n8nUrl = getN8nWebhookUrl();

  const [providerHealth, ollamaProbe, mcpInventory, temporalHealth, dagsterHealth] =
    await Promise.all([
      withProbeTimeout(
        getAllProvidersHealth({ skipOllamaProbe: isVercel }),
        EXTERNAL_PROBE_HARD_CAP_MS,
        []
      ),
      isVercel
        ? Promise.resolve(fallbackOllamaProbe)
        : withProbeTimeout(probeOllamaHealth(), EXTERNAL_PROBE_HARD_CAP_MS, fallbackOllamaProbe),
      withProbeTimeout(
        (async () => {
          let tools: Array<{ name: string; description: string }> = [];
          let resources: Array<{ uri: string; name: string }> = [];
          try {
            await withInternalMcpClient(async (client) => {
              const [toolsRes, resRes] = await Promise.all([
                client.listTools(),
                client.listResources(),
              ]);
              tools = toolsRes.tools.map((t) => ({
                name: t.name,
                description: t.description || t.title || t.name,
              }));
              resources = resRes.resources.map((r) => ({
                uri: r.uri,
                name: r.name,
              }));
            });
          } catch {
            tools = [];
            resources = [];
          }
          return { tools, resources };
        })(),
        EXTERNAL_PROBE_HARD_CAP_MS,
        { tools: [], resources: [] }
      ),
      withProbeTimeout(checkTemporalHealth(), EXTERNAL_PROBE_HARD_CAP_MS, {
        configured: true,
        reachable: false,
        status: "fallback" as const,
        bridgeUrl: null,
        detail: "Temporal health probe timed out (> 2500ms); falling back to native WorkflowEngine.",
      }),
      withProbeTimeout(checkDagsterHealth(), EXTERNAL_PROBE_HARD_CAP_MS, {
        configured: true,
        reachable: false,
        status: "fallback" as const,
        graphqlUrl: null,
        detail: "Dagster health probe timed out (> 2500ms); falling back cleanly.",
      }),
    ]);

  const mcpTools = mcpInventory.tools;
  const mcpResources = mcpInventory.resources;

  // 5. Token Optimization, Descriptive Statistics & Eval Runs from PostgreSQL
  const [usageSummary, statistics] = await Promise.all([
    getAIUsageSummary(),
    getLifecycleDescriptiveAnalytics(),
  ]);
  const localOllamaCalls =
    usageSummary.byProvider.find((p) => p.provider === "ollama")?.calls || 0;

  let evalRuns: Array<{
    id: string;
    runLabel: string;
    datasetVersion: string;
    retrievalMode: string;
    judgeProvider: string;
    judgeModel: string;
    recallAt3: number;
    recallAt5: number;
    mrr: number;
    avgFaithfulness: number | null;
    avgTechnicalCorrectness: number | null;
    avgPedagogicalClarity: number | null;
    avgLatencyMs: number;
    casesTotal: number;
    casesPassed: number;
    createdAt: string;
  }> = [];

  try {
    const rawEvalRows = await db
      .select()
      .from(schema.aiEvalRuns)
      .orderBy(desc(schema.aiEvalRuns.createdAt))
      .limit(10);

    evalRuns = rawEvalRows.map((r) => ({
      id: r.id,
      runLabel: r.runLabel,
      datasetVersion: r.datasetVersion,
      retrievalMode: r.retrievalMode,
      judgeProvider: r.judgeProvider,
      judgeModel: r.judgeModel,
      recallAt3: r.recallAt3,
      recallAt5: r.recallAt5,
      mrr: r.mrr,
      avgFaithfulness: r.avgFaithfulness,
      avgTechnicalCorrectness: r.avgTechnicalCorrectness,
      avgPedagogicalClarity: r.avgPedagogicalClarity,
      avgLatencyMs: r.avgLatencyMs,
      casesTotal: r.casesTotal,
      casesPassed: r.casesPassed,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch {
    evalRuns = [];
  }

  // Pick latest naive & latest hybrid row cleanly for side-by-side comparison
  const latestNaive = evalRuns.find((r) => r.retrievalMode === "naive") || null;
  const latestHybrid = evalRuns.find((r) => r.retrievalMode === "hybrid") || null;

  const cloudProviders: Array<{
    id: "gemini" | "claude" | "openai" | "deepseek" | "kimi";
    name: string;
  }> = [
    { id: "gemini", name: "Google Gemini" },
    { id: "claude", name: "Anthropic Claude" },
    { id: "openai", name: "OpenAI ChatGPT" },
    { id: "deepseek", name: "DeepSeek" },
    { id: "kimi", name: "Kimi / Moonshot" },
  ];

  const cloudEntries: SystemSubsystemEntry[] = cloudProviders.map((cp) => {
    const health = providerHealth.find((p) => p.id === cp.id);
    const configured = isProviderConfigured(cp.id);
    return {
      id: `llm-${cp.id}`,
      name: cp.name,
      category: "llm",
      status: configured ? "active" : "unconfigured",
      detail: health?.detail || (configured ? "API key configured" : "API key not set"),
      metrics: {
        models: (health?.models || []).join(", "),
      },
    };
  });

  const ollamaStatus: SubsystemStatusKind = isVercel
    ? "local-only"
    : !ollamaProbe.configured
    ? "unconfigured"
    : ollamaProbe.reachable
    ? "active"
    : "fallback";

  const n8nStatus: SubsystemStatusKind = n8nUrl
    ? "active"
    : isVercel
    ? "unconfigured"
    : "unconfigured";

  const dagsterStatus: SubsystemStatusKind = isVercel
    ? dagsterHealth.configured
      ? dagsterHealth.status
      : "local-only"
    : dagsterHealth.status;

  const subsystems: SystemSubsystemEntry[] = [
    {
      id: "db-postgres",
      name: "PostgreSQL & pgvector",
      category: "database",
      status: dbConnected ? (pgvectorColumnActive ? "active" : "fallback") : "fallback",
      detail: dbConnected
        ? pgvectorExtensionVersion
          ? `Connected (${dbLatencyMs}ms); pgvector v${pgvectorExtensionVersion} HNSW + tsvector GIN active.`
          : `Connected (${dbLatencyMs}ms); tsvector GIN active + JSONB cosine fallback (no pgvector extension).`
        : "Database unreachable.",
      metrics: {
        latencyMs: dbLatencyMs,
        pgvectorEnabled: Boolean(pgvectorExtensionVersion),
        vectorColumnPresent: pgvectorColumnActive,
      },
    },
    ...cloudEntries,
    {
      id: "llm-ollama",
      name: "Local Ollama (Open Weights)",
      category: "llm",
      status: ollamaStatus,
      detail: ollamaProbe.detail,
      metrics: {
        models: ollamaProbe.models.join(", "),
        reachable: ollamaProbe.reachable,
      },
    },
    {
      id: "rag-hybrid",
      name: "Hybrid RAG Engine (RRF)",
      category: "rag",
      status: ragChunkCount > 0 ? "active" : "fallback",
      detail:
        ragChunkCount > 0
          ? `${ragDocumentCount} document(s), ${ragChunkCount} chunk(s) indexed (${pgvectorColumnActive ? "pgvector HNSW" : "JSONB cosine"} + GIN FTS).`
          : "RAG tables ready; run `npm run rag:seed` or POST /api/rag/ingest to index curriculum.",
      metrics: {
        documents: ragDocumentCount,
        chunks: ragChunkCount,
      },
    },
    {
      id: "agents-langgraph",
      name: "LangGraph.js Multi-Agent Supervisor",
      category: "agents",
      status: "active",
      detail: `Compiled StateGraph (supervisor -> tutor / debugger / career_coach), maxHops=${DEFAULT_AGENT_MAX_HOPS}, recursionLimit=${DEFAULT_GRAPH_RECURSION_LIMIT}.`,
      metrics: {
        nodes: 4,
        maxHops: DEFAULT_AGENT_MAX_HOPS,
        recursionLimit: DEFAULT_GRAPH_RECURSION_LIMIT,
      },
    },
    {
      id: "dual-ai-chat",
      name: "Dual-Interface AI Chat & Memory",
      category: "agents",
      status: dbConnected ? "active" : "fallback",
      detail: `Global Quick Chat + /ai-mentor workspace; ${aiConversationsCount} persisted thread(s), ${rollingMemorySessionsCount} rolling memory session(s).`,
      metrics: {
        conversations: aiConversationsCount,
        memorySessions: rollingMemorySessionsCount,
      },
    },
    {
      id: "mcp-server",
      name: "MCP Server (/api/mcp + stdio)",
      category: "mcp",
      status: mcpTools.length > 0 ? "active" : "fallback",
      detail: `${mcpTools.length} tools and ${mcpResources.length} resources active via @modelcontextprotocol/sdk.`,
      metrics: {
        toolsCount: mcpTools.length,
        resourcesCount: mcpResources.length,
      },
    },
    {
      id: "workflows-eventbus",
      name: "Native EventBus & WorkflowEngine",
      category: "workflows",
      status: "active",
      detail: `${workflowEngine.listRules().length} Trigger-Condition-Action rules registered; ${automationLogsCount} audit log(s) persisted.`,
      metrics: {
        rulesCount: workflowEngine.listRules().length,
        auditLogsCount: automationLogsCount,
      },
    },
    {
      id: "orch-n8n",
      name: "n8n Webhook Bridge",
      category: "orchestrator",
      status: n8nStatus,
      detail: n8nUrl
        ? "HMAC-SHA256 outbound & /api/webhooks/n8n inbound active."
        : "N8N_WEBHOOK_URL unconfigured; course/eval events execute cleanly via native EventBus.",
    },
    {
      id: "orch-temporal",
      name: "Temporal Durable Workflows",
      category: "orchestrator",
      status: isVercel && !temporalHealth.configured ? "local-only" : temporalHealth.status,
      detail: temporalHealth.detail,
    },
    {
      id: "orch-dagster",
      name: "Dagster Asset Pipelines",
      category: "orchestrator",
      status: dagsterStatus,
      detail: dagsterHealth.detail,
    },
  ];

  const safeSubsystems = subsystems.map((entry) => ({
    ...entry,
    detail: redactSensitiveText(entry.detail),
  }));

  const payload = {
    success: true,
    checkedAt,
    runtimeProfile: {
      mode: profile.mode,
      isVercel: profile.isVercel,
      vercelEnv: profile.vercelEnv,
      nodeVersion: process.version,
      nextVersion: "16.2.10",
      limits: profile.limits,
      capabilities: profile.capabilities,
    },
    subsystems: safeSubsystems,
    tokenOptimization: {
      totalLiveCalls: usageSummary.totalCalls,
      demoCallsExcludedCount: demoCallsCount,
      totalInputTokens: usageSummary.totalInputTokens,
      totalOutputTokens: usageSummary.totalOutputTokens,
      cachedTokensSaved: usageSummary.totalCachedTokens,
      cacheHitsCount: usageSummary.cacheHits,
      dedupedChunksSaved: usageSummary.totalDedupedChunks,
      avgLatencyMs: usageSummary.avgLatencyMs,
      totalEstimatedCostUsd: usageSummary.totalEstimatedCostUsd,
      rollingMemorySessionsCount,
      aiConversationsCount,
      routingSplit: {
        cheap: Math.max(0, usageSummary.simpleCalls - localOllamaCalls),
        flagship: usageSummary.complexCalls,
        local: localOllamaCalls,
      },
      byProvider: usageSummary.byProvider,
    },
    evaluations: {
      fineTuningStatus: "Not used in this release (pretrained API & local Ollama inference only)",
      datasetPath: "evals/datasets/qbitx-golden.json",
      totalRunsRecorded: evalRuns.length,
      comparison: {
        naive: latestNaive,
        hybrid: latestHybrid,
      },
      recentRuns: evalRuns,
    },
    statistics,
    topology: {
      langgraph: {
        nodes: ["supervisor", "tutor", "debugger", "career_coach"],
        maxHops: DEFAULT_AGENT_MAX_HOPS,
        recursionLimit: DEFAULT_GRAPH_RECURSION_LIMIT,
        endpoint: "/api/ai/agent",
      },
      mcp: {
        httpEndpoint: "/api/mcp",
        stdioCommand: "npm run mcp:stdio",
        tools: mcpTools,
        resources: mcpResources,
      },
      workflows: {
        triggers: workflowEngine.listRules(),
        n8nWebhookEndpoint: "/api/webhooks/n8n",
      },
      aidlc: {
        constitution: "AGENTS.md",
        specsDir: "specs/001-qbitx-ai-platform/{spec.md,plan.md,tasks.md}",
        branches: "main (Vercel Hobby) <- development (Full Localhost + Docker Showcase)",
      },
    },
  };

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
