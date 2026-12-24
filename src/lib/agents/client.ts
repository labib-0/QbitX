import type { AgentCitation, AgentRoleId, AgentTraceEvent, DebuggerDiagnosis } from "./state";

export interface MultiAgentInvocationPayload {
  prompt: string;
  conversationId?: string;
  mode?: "explain_concept" | "socratic_debug" | "code_review" | "career_coach";
  codeSnippet?: string;
  testError?: string;
  courseId?: string;
  courseTitle?: string;
  lessonTitle?: string;
  stream?: boolean;
}

export interface MultiAgentClientResponse {
  conversationId: string;
  content: string;
  intent: string;
  selectedAgent: AgentRoleId;
  citations: AgentCitation[];
  structuredDiagnosis: DebuggerDiagnosis | null;
  traceEvents: AgentTraceEvent[];
  hopCount: number;
}

export async function invokeMultiAgentEndpoint(
  payload: MultiAgentInvocationPayload,
  onTrace?: (node: string, events: AgentTraceEvent[]) => void
): Promise<MultiAgentClientResponse> {
  const useStream = payload.stream ?? true;
  const res = await fetch("/api/ai/agent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(useStream ? { Accept: "text/event-stream" } : {}),
    },
    body: JSON.stringify({ ...payload, stream: useStream }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || `Multi-Agent request failed (${res.status})`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream") || !res.body) {
    const json = await res.json();
    if (!json.success) {
      throw new Error(json.error || "Multi-Agent invocation failed");
    }
    return {
      conversationId: json.conversationId || "",
      ...(json.data as Omit<MultiAgentClientResponse, "conversationId">),
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalPayload: MultiAgentClientResponse | null = null;
  let streamError: string | null = null;

  const processFrame = (frame: string) => {
    const lines = frame.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    const parsed = JSON.parse(rawData) as Record<string, unknown>;

    if (eventName === "trace" && onTrace) {
      onTrace(
        String(parsed.node || ""),
        Array.isArray(parsed.events) ? (parsed.events as AgentTraceEvent[]) : []
      );
    } else if (eventName === "result") {
      const dataObj = parsed.data as Omit<MultiAgentClientResponse, "conversationId">;
      finalPayload = {
        conversationId: String(parsed.conversationId || ""),
        ...dataObj,
      };
    } else if (eventName === "error") {
      streamError = String(parsed.error || "Stream failed");
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() || "";
    for (const frame of frames) {
      if (frame.trim()) {
        processFrame(frame);
      }
    }
  }

  if (buffer.trim()) {
    processFrame(buffer);
  }

  if (streamError) {
    throw new Error(streamError);
  }
  if (!finalPayload) {
    throw new Error("Multi-Agent stream closed without a final result");
  }

  return finalPayload;
}
