import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { redactSensitiveText } from "@/lib/config/runtime-profile";
import { checkEntitlement } from "@/server/billing";
import { appendAssistantMessage, prepareUserConversation } from "@/server/ai/conversation";
import {
  DEFAULT_AGENT_MAX_HOPS,
  runQbitXAgent,
  streamQbitXAgent,
  type AgentTraceEvent,
} from "@/lib/agents";

export const maxDuration = 60;

const agentRequestSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty").max(4000, "Prompt is too long"),
  conversationId: z.string().optional(),
  mode: z
    .enum(["explain_concept", "socratic_debug", "code_review", "career_coach"])
    .optional(),
  codeSnippet: z.string().max(12_000).optional(),
  testError: z.string().max(2_000).optional(),
  courseId: z.string().optional(),
  courseTitle: z.string().optional(),
  lessonTitle: z.string().optional(),
  provider: z
    .enum(["auto", "gemini", "claude", "openai", "deepseek", "kimi", "ollama", "demo"])
    .optional(),
  model: z.string().optional(),
  maxHops: z.number().int().min(1).max(DEFAULT_AGENT_MAX_HOPS).optional(),
  stream: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:agent",
      userId: user.id,
      maxRequests: 25,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const entitlement = await checkEntitlement(user.id, "ai_chat", { userRole: user.role });
    if (!entitlement.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: entitlement.reason,
          upgradeRequired: true,
          entitlement,
        },
        { status: 402 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch (err) {
      return badRequestResponse(err, "/api/ai/agent POST");
    }
    const validated = agentRequestSchema.parse(body);

    const prepared = await prepareUserConversation({
      userId: user.id,
      conversationId: validated.conversationId,
      prompt: validated.prompt,
    });

    const wantsStream =
      validated.stream ||
      (request.headers.get("accept") || "").includes("text/event-stream");

    const agentInput = {
      sessionId: prepared.conversationId,
      userId: user.id,
      prompt: validated.prompt,
      history: prepared.history,
      codeSnippet: validated.codeSnippet,
      testError: validated.testError,
      courseId: validated.courseId,
      courseTitle: validated.courseTitle,
      lessonTitle: validated.lessonTitle,
      mode: validated.mode,
      preferredProvider: validated.provider,
      preferredModel: validated.model,
      maxHops: validated.maxHops ?? DEFAULT_AGENT_MAX_HOPS,
    };

    if (!wantsStream) {
      const result = await runQbitXAgent(agentInput);
      await appendAssistantMessage(prepared.conversationId, result.content);

      return attachRateLimitHeaders(
        NextResponse.json({
          success: true,
          conversationId: prepared.conversationId,
          data: result,
        }),
        state
      );
    }

    const encoder = new TextEncoder();
    let streamClosed = false;
    const sseStream = new ReadableStream<Uint8Array>({
      cancel() {
        streamClosed = true;
      },
      async start(controller) {
        const safeClose = () => {
          if (streamClosed) return;
          streamClosed = true;
          try {
            controller.close();
          } catch {
            // Stream already closed by client disconnect
          }
        };

        const onAbort = () => safeClose();
        request.signal.addEventListener("abort", onAbort, { once: true });

        const sendEvent = (eventName: string, payload: unknown) => {
          if (streamClosed || request.signal.aborted) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
            );
          } catch {
            streamClosed = true;
          }
        };

        try {
          let latestContent = "";
          for await (const chunk of streamQbitXAgent(agentInput)) {
            if (streamClosed || request.signal.aborted) break;

            if (chunk.type === "trace") {
              sendEvent("trace", {
                node: chunk.node,
                events: chunk.events as AgentTraceEvent[],
              });
            } else if (chunk.type === "result") {
              latestContent = chunk.data.content;
              await appendAssistantMessage(prepared.conversationId, latestContent);
              sendEvent("result", {
                success: true,
                conversationId: prepared.conversationId,
                data: chunk.data,
              });
            }
          }
          sendEvent("done", { ok: true });
        } catch (err) {
          sendEvent("error", {
            success: false,
            error: redactSensitiveText(
              err instanceof Error ? err.message : "Multi-agent execution failed"
            ),
          });
        } finally {
          request.signal.removeEventListener("abort", onAbort);
          safeClose();
        }
      },
    });

    const response = new NextResponse(sseStream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });

    return attachRateLimitHeaders(response, state);
  } catch (error) {
    return handleApiError(error, "/api/ai/agent POST");
  }
}
