import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerQbitXMcpTools } from "./tools";
import { registerQbitXMcpResources } from "./resources";

export function createQbitXMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: "qbitx-mcp-server",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  registerQbitXMcpTools(server);
  registerQbitXMcpResources(server);

  return server;
}
