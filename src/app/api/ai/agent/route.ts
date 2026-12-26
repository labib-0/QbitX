import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { badRequestResponse, handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { redactSensitiveText } from "@/lib/config/runtime-profile";
import { checkEntitlement } from "@/server/billing";
import { appendAssistantMessage, prepareUserConversation } from "@/server/ai/conversation";
import { BYOKKeyError, resolveActiveUserByokConfig } from "@/server/ai/byok";
import {
  buildLearnerMemoryPrompt,
  getLearnerMemorySnapshot,
  updateConversationMemoryAfterTurn,
} from "@/server/ai/memory";
import {
  DEFAULT_AGENT_MAX_HOPS,
  runQbitXAgent,
  streamQbitXAgent,
  type AgentTraceEvent,
} from "@/lib/agents";

export const maxDuration = 60;

const pageContextSchema = z
  .object({
    route: z.string().max(240).optional(),
    courseTitle: z.string().max(200).optional(),
    lessonTitle: z.string().max(200).optional(),
  })
  .optional();

const agentRequestSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty").max(4000, "Prompt is too long"),
  conversationId: z.string().optional(),
  threadId: z.string().optional(),
  mode: z
    .enum(["explain_concept", "socratic_debug", "code_review", "career_coach"])
    .optional(),
  codeSnippet: z.string().max(12_000).optional(),
  testError: z.string().max(2_000).optional(),
  courseId: z.string().optional(),
  courseTitle: z.string().optional(),
  lessonTitle: z.string().optional(),
  pageContext: pageContextSchema,
  provider: z
    .enum(["auto", "gemini", "claude", "openai", "deepseek", "kimi", "ollama", "demo"])
    .optional(),
  model: z.string().optional(),
  forcePlatformDefault: z.boolean().optional(),
  maxHops: z.number().int().min(1).max(DEFAULT_AGENT_MAX_HOPS).optional(),
  stream: z.boolean().optional().default(false),
});

function toStoredCitations(
  citations: Array<{
    sourceId: string;
    title: string;
    sourceType: string;
    sourceUrl: string | null;
    score: number;
  }>
) {
  return citations.map((c) => ({
    documentId: c.sourceId,
    slug: c.sourceUrl || c.sourceId,
    title: c.title,
    sourceType: c.sourceType,
    excerpt: c.sourceUrl || undefined,
    score: c.score,
  }));
}

function toStoredTrace(events: AgentTraceEvent[]) {
  return events.map((ev) => ({
    node: ev.node,
    action: ev.status,
    detail: ev.detail,
    timestamp: ev.timestamp,
  }));
}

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
    const requestedThreadId = validated.threadId || validated.conversationId;
    const courseTitle = validated.courseTitle || validated.pageContext?.courseTitle;
    const lessonTitle = validated.lessonTitle || validated.pageContext?.lessonTitle;
    const contextTitle = lessonTitle || courseTitle || validated.pageContext?.route || undefined;

    const [prepared, memorySnapshot, activeByok] = await Promise.all([
      prepareUserConversation({
        userId: user.id,
        conversationId: requestedThreadId,
        prompt: validated.prompt,
        mode: "agent",
        courseId: validated.courseId,
        contextTitle,
        pageContext: validated.pageContext,
      }),
      getLearnerMemorySnapshot(user.id, user.role || "student").catch(() => null),
      validated.forcePlatformDefault
        ? Promise.resolve(null)
        : resolveActiveUserByokConfig(user.id).catch(() => null),
    ]);

    const keySource: "platform" | "byok" = activeByok ? "byok" : "platform";
    const agentDeps = activeByok
      ? {
          byokOverride: {
            provider: activeByok.routerProviderId,
            apiKey: activeByok.apiKey,
            model: activeByok.model,
            keyHint: activeByok.keyHint,
          },
        }
      : undefined;

    const memoryPrompt = memorySnapshot ? buildLearnerMemoryPrompt(memorySnapshot) : "";
    const historyWithMemory = memoryPrompt
      ? [
          {
            role: "system" as const,
            content: `Persistent Learner Memory:\n${memoryPrompt}`,
          },
          ...prepared.history,
        ]
      : prepared.history;

    const wantsStream =
      validated.stream ||
      (request.headers.get("accept") || "").includes("text/event-stream");

    const agentInput = {
      sessionId: prepared.conversationId,
      userId: user.id,
      prompt: validated.prompt,
      history: historyWithMemory,
      codeSnippet: validated.codeSnippet,
      testError: validated.testError,
      courseId: validated.courseId,
      courseTitle,
      lessonTitle,
      mode: validated.mode,
      preferredProvider: activeByok ? activeByok.routerProviderId : validated.provider,
      preferredModel: activeByok?.model || validated.model,
      maxHops: validated.maxHops ?? DEFAULT_AGENT_MAX_HOPS,
    };

    if (!wantsStream) {
      let result;
      try {
        result = await runQbitXAgent(agentInput, agentDeps);
      } catch (err) {
        if (err instanceof BYOKKeyError) {
          const httpStatus =
            err.status === 429 ? 429 : err.status === 401 || err.status === 403 ? 400 : 502;
          return attachRateLimitHeaders(
            NextResponse.json(
              {
                success: false,
                errorCode: "BYOK_KEY_ERROR",
                provider: err.provider,
                upstreamStatus: err.status,
                error: err.message,
              },
              { status: httpStatus }
            ),
            state
          );
        }
        throw err;
      }

      const messageId = await appendAssistantMessage(prepared.conversationId, result.content, {
        provider: activeByok ? activeByok.provider : result.telemetry?.provider,
        model: result.telemetry?.model,
        keySource,
        citations: toStoredCitations(result.citations || []),
        traceEvents: toStoredTrace(result.traceEvents || []),
        intent: result.intent,
        selectedAgent: result.selectedAgent,
        pageContext: validated.pageContext,
      });

      await updateConversationMemoryAfterTurn({
        conversationId: prepared.conversationId,
        userId: user.id,
        prompt: validated.prompt,
        assistantReply: result.content,
        assistantMessageId: messageId || undefined,
      });

      return attachRateLimitHeaders(
        NextResponse.json({
          success: true,
          conversationId: prepared.conversationId,
          threadId: prepared.conversationId,
          messageId,
          data: {
            ...result,
            provider: activeByok ? activeByok.provider : result.telemetry?.provider,
            keySource,
          },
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
          for await (const chunk of streamQbitXAgent(agentInput, agentDeps)) {
            if (streamClosed || request.signal.aborted) break;

            if (chunk.type === "trace") {
              sendEvent("trace", {
                node: chunk.node,
                events: chunk.events as AgentTraceEvent[],
              });
            } else if (chunk.type === "result") {
              const messageId = await appendAssistantMessage(
                prepared.conversationId,
                chunk.data.content,
                {
                  provider: activeByok ? activeByok.provider : chunk.data.telemetry?.provider,
                  model: chunk.data.telemetry?.model,
                  keySource,
                  citations: toStoredCitations(chunk.data.citations || []),
                  traceEvents: toStoredTrace(chunk.data.traceEvents || []),
                  intent: chunk.data.intent,
                  selectedAgent: chunk.data.selectedAgent,
                  pageContext: validated.pageContext,
                }
              );

              await updateConversationMemoryAfterTurn({
                conversationId: prepared.conversationId,
                userId: user.id,
                prompt: validated.prompt,
                assistantReply: chunk.data.content,
                assistantMessageId: messageId || undefined,
              });

              sendEvent("result", {
                success: true,
                conversationId: prepared.conversationId,
                threadId: prepared.conversationId,
                messageId,
                data: {
                  ...chunk.data,
                  provider: activeByok ? activeByok.provider : chunk.data.telemetry?.provider,
                  keySource,
                },
              });
            }
          }
          sendEvent("done", { ok: true });
        } catch (err) {
          if (err instanceof BYOKKeyError) {
            sendEvent("error", {
              success: false,
              errorCode: "BYOK_KEY_ERROR",
              provider: err.provider,
              upstreamStatus: err.status,
              error: err.message,
            });
          } else {
            sendEvent("error", {
              success: false,
              error: redactSensitiveText(
                err instanceof Error ? err.message : "Multi-agent execution failed"
              ),
            });
          }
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
