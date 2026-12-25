import { invokeMultiAgentEndpoint } from "@/lib/agents/client";
import type {
  ChatMessageItem,
  ChatMode,
  ChatThreadSummary,
  LearnerMemoryData,
  PageContextInfo,
} from "./types";

export async function fetchThreads(): Promise<ChatThreadSummary[]> {
  const res = await fetch("/api/ai/threads", { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load conversations (${res.status})`);
  const json = await res.json();
  return json.success && Array.isArray(json.data) ? (json.data as ChatThreadSummary[]) : [];
}

export async function createThread(params?: {
  title?: string;
  mode?: ChatMode;
  contextTitle?: string;
}): Promise<ChatThreadSummary> {
  const res = await fetch("/api/ai/threads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params || {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Failed to create thread (${res.status})`);
  }
  return json.data as ChatThreadSummary;
}

export async function fetchThreadDetail(threadId: string): Promise<{
  thread: ChatThreadSummary;
  messages: ChatMessageItem[];
  memory: {
    id: string;
    summaryText: string;
    condensedTurnsCount: number;
    tokenEstimate: number;
    updatedAt: string;
  } | null;
}> {
  const res = await fetch(`/api/ai/threads/${encodeURIComponent(threadId)}`, {
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Thread not found (${res.status})`);
  }
  return json.data;
}

export async function renameThread(threadId: string, title: string): Promise<ChatThreadSummary> {
  const res = await fetch(`/api/ai/threads/${encodeURIComponent(threadId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Failed to rename thread (${res.status})`);
  }
  return json.data as ChatThreadSummary;
}

export async function deleteThread(threadId: string): Promise<void> {
  const res = await fetch(`/api/ai/threads/${encodeURIComponent(threadId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error || `Failed to delete thread (${res.status})`);
  }
}

export async function fetchLearnerMemory(): Promise<LearnerMemoryData> {
  const res = await fetch("/api/ai/memory", { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Failed to load learner memory (${res.status})`);
  }
  return json.data as LearnerMemoryData;
}

export async function clearLearnerMemory(): Promise<number> {
  const res = await fetch("/api/ai/memory", { method: "DELETE" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Failed to clear learner memory (${res.status})`);
  }
  return Number(json.clearedCount || 0);
}

export async function submitMessageFeedback(
  messageId: string,
  feedback: "liked" | "disliked" | null
): Promise<void> {
  const res = await fetch("/api/ai/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messageId, feedback }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error || `Failed to save feedback (${res.status})`);
  }
}

export async function sendStandardChat(params: {
  prompt: string;
  threadId?: string;
  pageContext?: PageContextInfo;
}): Promise<{
  threadId: string;
  message: ChatMessageItem;
}> {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: params.prompt,
      threadId: params.threadId,
      conversationId: params.threadId,
      pageContext: params.pageContext
        ? {
            route: params.pageContext.route,
            courseTitle: params.pageContext.courseTitle || params.pageContext.label,
            lessonTitle: params.pageContext.lessonTitle,
          }
        : undefined,
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json.error || `AI request failed (${res.status})`);
  }

  const threadId = String(json.threadId || json.conversationId || params.threadId || "");
  const messageId = String(json.messageId || json.data?.id || `ai-${Date.now()}`);

  return {
    threadId,
    message: {
      id: messageId,
      conversationId: threadId,
      role: "assistant",
      content: String(json.data?.content || "No response received."),
      metadata: {
        provider: json.data?.provider,
        model: json.data?.model,
        isDemo: json.data?.isDemo,
        pageContext: params.pageContext,
      },
      createdAt: String(json.data?.timestamp || new Date().toISOString()),
    },
  };
}

export async function sendMultiAgentChat(params: {
  prompt: string;
  threadId?: string;
  codeSnippet?: string;
  pageContext?: PageContextInfo;
  onTrace?: (nodes: string[]) => void;
}): Promise<{
  threadId: string;
  message: ChatMessageItem;
}> {
  const seenNodes: string[] = [];
  const result = await invokeMultiAgentEndpoint(
    {
      prompt: params.prompt,
      conversationId: params.threadId,
      codeSnippet: params.codeSnippet,
      courseTitle: params.pageContext?.courseTitle || params.pageContext?.label,
      lessonTitle: params.pageContext?.lessonTitle,
      stream: true,
    },
    (nodeName) => {
      if (nodeName) {
        seenNodes.push(nodeName);
        params.onTrace?.([...seenNodes]);
      }
    }
  );

  const rawResult = result as unknown as { messageId?: string; threadId?: string };
  const threadId = String(rawResult.threadId || result.conversationId || params.threadId || "");
  const messageId = String(rawResult.messageId || `ai-${Date.now()}`);

  return {
    threadId,
    message: {
      id: messageId,
      conversationId: threadId,
      role: "assistant",
      content: result.content,
      metadata: {
        intent: result.intent,
        selectedAgent: result.selectedAgent,
        citations: (result.citations || []).map((c) => ({
          documentId: c.sourceId,
          slug: c.sourceUrl || c.sourceId,
          title: c.title,
          sourceType: c.sourceType,
          excerpt: c.sourceUrl || undefined,
          score: c.score,
        })),
        traceEvents: (result.traceEvents || []).map((ev) => ({
          node: ev.node,
          action: ev.status,
          detail: ev.detail,
          timestamp: ev.timestamp,
        })),
      },
      createdAt: new Date().toISOString(),
    },
  };
}
