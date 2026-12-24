import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { closeDb, db, schema } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { clearRateLimitStore } from "@/server/http/rate-limit";
import {
  EventBus,
  checkDagsterHealth,
  checkTemporalHealth,
  dispatchN8nWebhook,
  signWebhookPayload,
  verifyWebhookSignature,
  workflowEngine,
} from "@/lib/workflows";
import { POST as n8nWebhookPost } from "@/app/api/webhooks/n8n/route";

describe("Phase 5: Workflow Automation (Unified EventBus + n8n + Temporal + Dagster)", () => {
  const originalEnv = { ...process.env };
  const testUserId = "usr-phase5-wf-student";

  beforeAll(async () => {
    await ensureDbSchema();
  });

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.N8N_WEBHOOK_URL;
    delete process.env.N8N_WEBHOOK_SECRET;
    delete process.env.TEMPORAL_BRIDGE_URL;
    delete process.env.DAGSTER_GRAPHQL_URL;
    clearRateLimitStore();

    await db.delete(schema.automationLogs);
    await db.delete(schema.automationJobs);
    await db.delete(schema.notifications).where(eq(schema.notifications.userId, testUserId));
    await db.delete(schema.ragChunks);
    await db.delete(schema.ragDocuments);

    const existing = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, testUserId));
    if (existing.length === 0) {
      await db.insert(schema.users).values({
        id: testUserId,
        name: "Workflow Student",
        email: "workflow.student@qbitx.test",
        role: "student",
        status: "active",
        emailVerified: true,
      });
    }

    const prof = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, testUserId));
    if (prof.length === 0) {
      await db.insert(schema.studentProfiles).values({
        id: `sprof-${testUserId}`,
        userId: testUserId,
        xp: 100,
      });
    } else {
      await db
        .update(schema.studentProfiles)
        .set({ xp: 100 })
        .where(eq(schema.studentProfiles.userId, testUserId));
    }
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await db.delete(schema.users).where(eq(schema.users.id, testUserId));
    await closeDb();
  });

  it("1. Trigger-Condition-Action executes lesson.completed (+25 XP, notification, audit) and skips false conditions", async () => {
    // Condition fails when isCompleted === false -> skipped
    const skippedSummary = await workflowEngine.emit({
      eventType: "lesson.completed",
      actorId: testUserId,
      actorRole: "student",
      targetType: "lesson",
      targetId: "les-skip-1",
      data: { isCompleted: false },
    });
    expect(skippedSummary.skippedRules).toContain("builtin-lesson-completed");
    expect(skippedSummary.matchedRules.length).toBe(0);

    // Condition passes -> awards +25 XP + inserts notification + logs in automation_logs
    const execSummary = await workflowEngine.emit({
      eventType: "lesson.completed",
      actorId: testUserId,
      actorRole: "student",
      targetType: "lesson",
      targetId: "les-pass-1",
      data: { courseId: "crs-1", isCompleted: true },
    });
    expect(execSummary.matchedRules).toContain("builtin-lesson-completed");
    expect(EventBus.getSubscriberCount("*")).toBeGreaterThanOrEqual(1);

    const [profile] = await db
      .select({ xp: schema.studentProfiles.xp })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, testUserId));
    expect(profile.xp).toBe(125);

    const logs = await db.select().from(schema.automationLogs);
    expect(logs.some((l) => l.eventType === "lesson.completed" && l.status === "success")).toBe(true);
  });

  it("2. Executes course.completed + rag.document_updated graceful fallback when external orchestrators are unset", async () => {
    const courseRes = await workflowEngine.emit({
      eventType: "course.completed",
      actorId: testUserId,
      actorRole: "student",
      targetType: "course",
      targetId: "crs-fullstack-1",
      data: { progressPercent: 100 },
    });

    expect(courseRes.matchedRules).toContain("builtin-course-completed");
    expect(courseRes.results[0].output?.n8nStatus).toBe("unconfigured");

    const ragRes = await workflowEngine.emit({
      eventType: "rag.document_updated",
      actorId: "system",
      actorRole: "system",
      targetType: "rag_document",
      targetId: "wf-doc-1",
      data: {
        sourceType: "documentation",
        sourceId: "wf-doc-1",
        title: "Event-Driven RAG Indexing",
        content: "WorkflowEngine falls back cleanly to in-process hybrid RAG indexing when Temporal/Dagster are unset.",
      },
    });

    expect(ragRes.matchedRules).toContain("builtin-rag-document-updated");
    expect(ragRes.results[0].output?.temporalMode).toBe("native_fallback");
    expect(ragRes.results[0].output?.dagsterMode).toBe("native_fallback");
    expect(ragRes.results[0].output?.fallbackIndexed).toBe(true);

    const indexedDocs = await db
      .select()
      .from(schema.ragDocuments)
      .where(eq(schema.ragDocuments.sourceId, "wf-doc-1"));
    expect(indexedDocs.length).toBe(1);
  });

  it("3. Validates HMAC-SHA256 signatures and protects /api/webhooks/n8n", async () => {
    const body = JSON.stringify({
      eventType: "eval.completed",
      actorId: "system",
      targetId: "eval-batch-1",
      data: { hybridRecallAtK: 0.94 },
    });

    // Missing secret configured -> 503
    const noSecretRes = await n8nWebhookPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      })
    );
    expect(noSecretRes.status).toBe(503);

    // Configure secret & test invalid signature -> 401
    process.env.N8N_WEBHOOK_SECRET = "test-n8n-hmac-secret-123";
    const ts = String(Math.floor(Date.now() / 1000));

    const badSigRes = await n8nWebhookPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-qbitx-timestamp": ts,
          "x-qbitx-signature": "sha256=deadbeef",
        },
        body,
      })
    );
    expect(badSigRes.status).toBe(401);

    // Replay timestamp check (> 1 hour old)
    const oldCheck = verifyWebhookSignature({
      secret: process.env.N8N_WEBHOOK_SECRET,
      timestampHeader: String(Math.floor(Date.now() / 1000) - 3600),
      signatureHeader: signWebhookPayload(process.env.N8N_WEBHOOK_SECRET, ts, body),
      rawBody: body,
    });
    expect(oldCheck.valid).toBe(false);

    // Valid HMAC-signed inbound webhook -> 200 & executes eval.completed rule
    const validSig = signWebhookPayload(process.env.N8N_WEBHOOK_SECRET, ts, body);
    const validRes = await n8nWebhookPost(
      new NextRequest("http://localhost:3000/api/webhooks/n8n", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-qbitx-timestamp": ts,
          "x-qbitx-signature": `sha256=${validSig}`,
        },
        body,
      })
    );
    expect(validRes.status).toBe(200);
    const json = await validRes.json();
    expect(json.success).toBe(true);
    expect(json.data.matchedRules).toContain("builtin-eval-completed");
  });

  it("4. Outbound n8n dispatcher and Temporal/Dagster health probes degrade honestly when unconfigured or offline", async () => {
    const n8nUnconf = await dispatchN8nWebhook({
      eventId: "evt-1",
      eventType: "course.completed",
      payload: { courseId: "crs-1" },
    });
    expect(n8nUnconf.status).toBe("unconfigured");

    const tUnconf = await checkTemporalHealth();
    expect(tUnconf.status).toBe("unconfigured");

    const dUnconf = await checkDagsterHealth();
    expect(dUnconf.status).toBe("unconfigured");

    // Mock unreachable configured endpoints -> status === 'fallback'
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("ECONNREFUSED"));

    process.env.TEMPORAL_BRIDGE_URL = "http://127.0.0.1:41999";
    process.env.DAGSTER_GRAPHQL_URL = "http://127.0.0.1:30999/graphql";

    const tOffline = await checkTemporalHealth();
    const dOffline = await checkDagsterHealth();
    expect(tOffline.status).toBe("fallback");
    expect(tOffline.reachable).toBe(false);
    expect(dOffline.status).toBe("fallback");
    expect(dOffline.reachable).toBe(false);

    fetchSpy.mockRestore();
  });
});
