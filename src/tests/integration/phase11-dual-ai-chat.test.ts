import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";

const mockGetSession = vi.fn();
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import { auth } from "@/server/auth";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import { GET as threadsGet, POST as threadsPost } from "@/app/api/ai/threads/route";
import {
  DELETE as threadDelete,
  GET as threadGet,
  PATCH as threadPatch,
} from "@/app/api/ai/threads/[id]/route";
import { DELETE as memoryDelete, GET as memoryGet } from "@/app/api/ai/memory/route";
import { POST as feedbackPost } from "@/app/api/ai/feedback/route";
import { POST as chatPost } from "@/app/api/ai/chat/route";

describe("Phase 11: Dual-Interface AI Chatbot (Threads, Learner Memory & Feedback)", () => {
  const originalEnv = { ...process.env };
  const userA = "usr-phase11-learner-a";
  const userB = "usr-phase11-learner-b";

  beforeAll(async () => {
    vi.spyOn(auth.api, "getSession").mockImplementation((...args: unknown[]) =>
      mockGetSession(...args)
    );
    await ensureDbSchema();

    for (const u of [
      { id: userA, name: "Rafiq Islam", email: "rafiq.phase11@qbitx.test" },
      { id: userB, name: "Nadia Karim", email: "nadia.phase11@qbitx.test" },
    ]) {
      const existing = await db.select().from(schema.users).where(eq(schema.users.id, u.id));
      if (existing.length === 0) {
        await db.insert(schema.users).values({
          id: u.id,
          name: u.name,
          email: u.email,
          role: "student",
          status: "active",
          emailVerified: true,
        });
      }
    }
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    // Force offline DemoAI fallback so tests never hit live external LLM APIs
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.KIMI_API_KEY;
    delete process.env.MOONSHOT_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    clearRateLimitStore();
    mockGetSession.mockReset();

    await db.delete(schema.aiSessionMemories);
    await db.delete(schema.aiMessages);
    await db.delete(schema.aiConversations);
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await db.delete(schema.aiSessionMemories);
    await db.delete(schema.aiMessages);
    await db.delete(schema.aiConversations);
    await db.delete(schema.users).where(eq(schema.users.id, userA));
    await db.delete(schema.users).where(eq(schema.users.id, userB));
    await closeDb();
  });

  function mockUser(id: string, name: string, email: string) {
    mockGetSession.mockResolvedValue({
      user: { id, name, email, role: "student", status: "active", emailVerified: true },
      session: { id: `sess-${id}`, userId: id },
    });
  }

  it("rejects unauthenticated access across threads, memory, and feedback endpoints", async () => {
    mockGetSession.mockResolvedValue(null);

    expect((await threadsGet()).status).toBe(401);
    expect(
      (
        await threadsPost(
          new NextRequest("http://localhost/api/ai/threads", {
            method: "POST",
            body: JSON.stringify({ title: "Nope" }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await threadGet(new NextRequest("http://localhost/api/ai/threads/t1"), {
          params: Promise.resolve({ id: "t1" }),
        })
      ).status
    ).toBe(401);
    expect((await memoryGet()).status).toBe(401);
    expect((await memoryDelete()).status).toBe(401);
    expect(
      (
        await feedbackPost(
          new NextRequest("http://localhost/api/ai/feedback", {
            method: "POST",
            body: JSON.stringify({ messageId: "m1", feedback: "liked" }),
          })
        )
      ).status
    ).toBe(401);
  });

  it("reports honest cold-start state for a brand-new user with no memory or enrollments", async () => {
    mockUser(userA, "Rafiq Islam", "rafiq.phase11@qbitx.test");

    const res = await memoryGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.isColdStart).toBe(true);
    expect(json.data.memoryActive).toBe(false);
    expect(json.data.sessionMemories).toEqual([]);
    expect(json.data.totalRememberedTurns).toBe(0);
    expect(json.data.learnerContext.activeCourses).toEqual([]);
    expect(json.data.learnerContext.topSkillGaps).toEqual([]);
    expect(json.data.learnerContext.readinessScore).toBeNull();
  });

  it("enforces strict per-user isolation on thread CRUD (GET/PATCH/DELETE)", async () => {
    mockUser(userA, "Rafiq Islam", "rafiq.phase11@qbitx.test");

    const createRes = await threadsPost(
      new NextRequest("http://localhost/api/ai/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Graph Traversal Review",
          mode: "agent",
          contextTitle: "Course Workspace",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()).data;
    expect(created.mode).toBe("agent");
    expect(created.contextTitle).toBe("Course Workspace");

    // Cross-user access must return 404 (no ID probing)
    mockUser(userB, "Nadia Karim", "nadia.phase11@qbitx.test");
    expect(
      (
        await threadGet(new NextRequest(`http://localhost/api/ai/threads/${created.id}`), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status
    ).toBe(404);
    expect(
      (
        await threadPatch(
          new NextRequest(`http://localhost/api/ai/threads/${created.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "Hijacked" }),
          }),
          { params: Promise.resolve({ id: created.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await threadDelete(new NextRequest(`http://localhost/api/ai/threads/${created.id}`), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status
    ).toBe(404);

    // Owner can list, rename, and delete cleanly
    mockUser(userA, "Rafiq Islam", "rafiq.phase11@qbitx.test");
    const listJson = await (await threadsGet()).json();
    expect(listJson.data).toHaveLength(1);
    expect(listJson.data[0].id).toBe(created.id);

    const patchRes = await threadPatch(
      new NextRequest(`http://localhost/api/ai/threads/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "BFS vs DFS Deep Dive" }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).data.title).toBe("BFS vs DFS Deep Dive");

    const delRes = await threadDelete(
      new NextRequest(`http://localhost/api/ai/threads/${created.id}`),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(delRes.status).toBe(200);
    const listAfter = await (await threadsGet()).json();
    expect(listAfter.data).toHaveLength(0);
  });

  it("persists Quick Chat turns, auto-titles thread, updates memory, saves feedback, and clears only caller memory", async () => {
    mockUser(userA, "Rafiq Islam", "rafiq.phase11@qbitx.test");

    // Create empty thread first (simulating "+ New Chat")
    const createRes = await threadsPost(
      new NextRequest("http://localhost/api/ai/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New Conversation" }),
      })
    );
    const threadId = (await createRes.json()).data.id as string;

    // Send message via /api/ai/chat (Quick Chat handoff)
    const chatRes = await chatPost(
      new NextRequest("http://localhost/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId,
          prompt: "Explain binary search complexity concisely",
          pageContext: { route: "/student/dashboard", courseTitle: "DSA Foundations" },
        }),
      })
    );
    expect(chatRes.status).toBe(200);
    const chatJson = await chatRes.json();
    expect(chatJson.success).toBe(true);
    expect(chatJson.threadId).toBe(threadId);
    expect(chatJson.messageId).toBeTruthy();

    // Full-Page thread detail returns exact user + assistant messages & auto-title
    const detailJson = await (
      await threadGet(new NextRequest(`http://localhost/api/ai/threads/${threadId}`), {
        params: Promise.resolve({ id: threadId }),
      })
    ).json();
    expect(detailJson.data.thread.title).toContain("Explain binary search");
    expect(detailJson.data.messages).toHaveLength(2);
    expect(detailJson.data.memory).not.toBeNull();
    expect(detailJson.data.memory.condensedTurnsCount).toBeGreaterThanOrEqual(1);

    // Save thumbs-up feedback & verify persistence
    const fbRes = await feedbackPost(
      new NextRequest("http://localhost/api/ai/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: chatJson.messageId, feedback: "liked" }),
      })
    );
    expect(fbRes.status).toBe(200);

    const detailAfterFb = await (
      await threadGet(new NextRequest(`http://localhost/api/ai/threads/${threadId}`), {
        params: Promise.resolve({ id: threadId }),
      })
    ).json();
    const assistantMsg = detailAfterFb.data.messages.find(
      (m: { id: string }) => m.id === chatJson.messageId
    );
    expect(assistantMsg.metadata?.feedback).toBe("liked");

    // Memory API reports active memory & turns
    const memJson = await (await memoryGet()).json();
    expect(memJson.data.memoryActive).toBe(true);
    expect(memJson.data.isColdStart).toBe(false);
    expect(memJson.data.sessionMemories).toHaveLength(1);

    // User B cannot vote on User A's message
    mockUser(userB, "Nadia Karim", "nadia.phase11@qbitx.test");
    const badFb = await feedbackPost(
      new NextRequest("http://localhost/api/ai/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: chatJson.messageId, feedback: "disliked" }),
      })
    );
    expect(badFb.status).toBe(404);

    // User A clears memory; thread & messages remain intact
    mockUser(userA, "Rafiq Islam", "rafiq.phase11@qbitx.test");
    const clearRes = await memoryDelete();
    expect(clearRes.status).toBe(200);
    expect((await clearRes.json()).clearedCount).toBe(1);

    const memAfterClear = await (await memoryGet()).json();
    expect(memAfterClear.data.sessionMemories).toEqual([]);

    const threadAfterClear = await (
      await threadGet(new NextRequest(`http://localhost/api/ai/threads/${threadId}`), {
        params: Promise.resolve({ id: threadId }),
      })
    ).json();
    expect(threadAfterClear.data.messages).toHaveLength(2);
  }, 15000);
});
