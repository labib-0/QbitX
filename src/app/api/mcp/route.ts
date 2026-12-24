import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getServerSession } from "@/server/auth/session";
import { ensureDbSchema } from "@/server/db/init";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { logger } from "@/server/observability/logger";
import { redactSensitiveText } from "@/lib/config/runtime-profile";
import { createQbitXMcpServer } from "@/lib/mcp/server";

export const maxDuration = 60;

function timingSafeMatches(expected: string, provided: string): boolean {
  const hashA = crypto.createHash("sha256").update(expected, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(provided, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function authorizeMcpCaller(
  request: NextRequest
): Promise<{ authorized: true; callerId: string } | { authorized: false; reason: string }> {
  const configuredApiKey = process.env.MCP_API_KEY?.trim();
  const authHeader = request.headers.get("authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (configuredApiKey && token && timingSafeMatches(configuredApiKey, token)) {
      return { authorized: true, callerId: "mcp-api-key" };
    }
    return {
      authorized: false,
      reason: configuredApiKey
        ? "Invalid Bearer MCP_API_KEY token."
        : "MCP Bearer API key authentication is not configured on this server.",
    };
  }

  const session = await getServerSession();
  if (
    session?.user &&
    session.user.status !== "suspended" &&
    session.user.status !== "deleted"
  ) {
    return { authorized: true, callerId: session.user.id };
  }

  return {
    authorized: false,
    reason:
      "Unauthorized: authenticate with a valid QbitX session or Authorization: Bearer <MCP_API_KEY>.",
  };
}

async function handleMcpHttp(request: NextRequest): Promise<Response> {
  const authResult = await authorizeMcpCaller(request);
  if (!authResult.authorized) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32001, message: authResult.reason },
        id: null,
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { blockedResponse, state } = await applyRateLimitShared(request, {
    keyPrefix: "mcp:http",
    userId: authResult.callerId,
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (blockedResponse) return blockedResponse;

  await ensureDbSchema();

  const server = createQbitXMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);

  try {
    const mcpResponse = await transport.handleRequest(request);
    const wrapped = new Response(mcpResponse.body, {
      status: mcpResponse.status,
      statusText: mcpResponse.statusText,
      headers: new Headers(mcpResponse.headers),
    });
    wrapped.headers.set("X-RateLimit-Limit", String(state.limit));
    wrapped.headers.set("X-RateLimit-Remaining", String(Math.max(0, state.remaining)));
    wrapped.headers.set("X-RateLimit-Reset", String(Math.ceil(state.resetAt / 1000)));
    return wrapped;
  } catch (err) {
    logger.error("MCP HTTP transport error", {
      route: "/api/mcp",
      errorMessage: redactSensitiveText(err instanceof Error ? err.message : String(err)),
    });
    await Promise.allSettled([transport.close(), server.close()]);
    return attachRateLimitHeaders(
      NextResponse.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal MCP transport error",
          },
          id: null,
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      ),
      state
    );
  }
}

export async function POST(request: NextRequest) {
  return handleMcpHttp(request);
}

export async function GET(request: NextRequest) {
  return handleMcpHttp(request);
}

export async function DELETE(request: NextRequest) {
  return handleMcpHttp(request);
}
