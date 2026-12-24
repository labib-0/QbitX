import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ensureDbSchema } from "@/server/db/init";
import { closeDb } from "@/server/db";
import { createQbitXMcpServer } from "@/lib/mcp/server";

async function main() {
  // Keep stdout exclusively for MCP JSON-RPC frames; log diagnostics to stderr.
  console.error("[QbitX MCP stdio] Initializing database schema...");
  await ensureDbSchema();

  const server = createQbitXMcpServer();
  const transport = new StdioServerTransport();

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await Promise.allSettled([server.close(), closeDb()]);
  };

  process.once("SIGINT", () => {
    void shutdown().finally(() => process.exit(0));
  });
  process.once("SIGTERM", () => {
    void shutdown().finally(() => process.exit(0));
  });

  await server.connect(transport);
  console.error("[QbitX MCP stdio] Server ready over stdio.");
}

main().catch(async (err) => {
  console.error("[QbitX MCP stdio] Fatal error:", err);
  await closeDb();
  process.exit(1);
});
