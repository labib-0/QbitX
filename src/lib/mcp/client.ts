import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import { createQbitXMcpServer } from "./server";

export interface ExternalMcpServerEntry {
  name: string;
  url: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface DiscoveredMcpTool {
  serverName: string;
  source: "qbitx-internal" | "external";
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

const externalServersSchema = z.array(
  z.object({
    name: z.string().min(1),
    url: z.string().url(),
    headers: z.record(z.string(), z.string()).optional(),
    timeoutMs: z.number().int().min(500).max(20_000).optional(),
  })
);

export function getConfiguredExternalMcpServers(): ExternalMcpServerEntry[] {
  const raw = process.env.MCP_SERVERS_JSON?.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const validated = externalServersSchema.safeParse(parsed);
    return validated.success ? validated.data : [];
  } catch {
    return [];
  }
}

export async function withInternalMcpClient<T>(
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const server = createQbitXMcpServer();
  const client = new Client(
    { name: "qbitx-internal-mcp-client", version: "1.0.0" },
    { capabilities: {} }
  );
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  try {
    return await fn(client);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
}

export async function withExternalHttpMcpClient<T>(
  entry: ExternalMcpServerEntry,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const timeoutMs = entry.timeoutMs ?? 5000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const client = new Client(
    { name: "qbitx-external-mcp-client", version: "1.0.0" },
    { capabilities: {} }
  );

  const transport = new StreamableHTTPClientTransport(new URL(entry.url), {
    requestInit: {
      headers: entry.headers,
      signal: controller.signal,
    },
  });

  try {
    await client.connect(transport);
    return await fn(client);
  } finally {
    clearTimeout(timer);
    await client.close().catch(() => undefined);
  }
}

export async function getDiscoveredMcpTools(options?: {
  includeInternal?: boolean;
  includeExternal?: boolean;
}): Promise<{
  tools: DiscoveredMcpTool[];
  externalServers: Array<{
    name: string;
    url: string;
    status: "connected" | "unreachable";
    toolCount: number;
    error?: string;
  }>;
}> {
  const includeInternal = options?.includeInternal ?? true;
  const includeExternal = options?.includeExternal ?? true;
  const tools: DiscoveredMcpTool[] = [];
  const externalStatuses: Array<{
    name: string;
    url: string;
    status: "connected" | "unreachable";
    toolCount: number;
    error?: string;
  }> = [];

  if (includeInternal) {
    try {
      const internalList = await withInternalMcpClient((client) => client.listTools());
      for (const tool of internalList.tools) {
        tools.push({
          serverName: "qbitx-internal",
          source: "qbitx-internal",
          name: tool.name,
          description: tool.description || tool.title || tool.name,
          inputSchema: tool.inputSchema as Record<string, unknown> | undefined,
        });
      }
    } catch {
      // Internal discovery error is isolated safely
    }
  }

  if (includeExternal) {
    const externals = getConfiguredExternalMcpServers();
    for (const ext of externals) {
      try {
        const extTools = await withExternalHttpMcpClient(ext, (client) => client.listTools());
        for (const tool of extTools.tools) {
          tools.push({
            serverName: ext.name,
            source: "external",
            name: tool.name,
            description: tool.description || tool.title || tool.name,
            inputSchema: tool.inputSchema as Record<string, unknown> | undefined,
          });
        }
        externalStatuses.push({
          name: ext.name,
          url: ext.url,
          status: "connected",
          toolCount: extTools.tools.length,
        });
      } catch (err) {
        externalStatuses.push({
          name: ext.name,
          url: ext.url,
          status: "unreachable",
          toolCount: 0,
          error: err instanceof Error ? err.message : "Failed to connect",
        });
      }
    }
  }

  return { tools, externalServers: externalStatuses };
}

export async function callMcpTool(params: {
  toolName: string;
  args?: Record<string, unknown>;
  serverName?: string;
}): Promise<unknown> {
  if (!params.serverName || params.serverName === "qbitx-internal") {
    return withInternalMcpClient((client) =>
      client.callTool({
        name: params.toolName,
        arguments: params.args || {},
      })
    );
  }

  const target = getConfiguredExternalMcpServers().find(
    (s) => s.name === params.serverName
  );
  if (!target) {
    throw new Error(`Configured MCP server '${params.serverName}' not found in MCP_SERVERS_JSON.`);
  }

  return withExternalHttpMcpClient(target, (client) =>
    client.callTool({
      name: params.toolName,
      arguments: params.args || {},
    })
  );
}
