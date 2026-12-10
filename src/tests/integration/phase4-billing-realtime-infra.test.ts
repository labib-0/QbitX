import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";

const authMocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireRole: vi.fn(),
  requireAdmin: vi.fn(),
  requireMentor: vi.fn(),
  getServerSession: vi.fn(),
}));

vi.mock("@/server/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/auth/session")>();
  return { ...actual, ...authMocks };
});

import { getRawClient, db, schema } from "@/server/db";
import { UnauthorizedError } from "@/server/auth/session";
import { GET as plansGet } from "@/app/api/billing/plans/route";
import { GET as subGet } from "@/app/api/billing/subscription/route";
import { POST as checkoutPost } from "@/app/api/billing/checkout/route";
import { POST as portalPost } from "@/app/api/billing/portal/route";
import { POST as webhookPost } from "@/app/api/billing/webhook/route";
import { GET as adminBillingGet } from "@/app/api/admin/billing/route";
import { GET as adminHealthGet } from "@/app/api/admin/health/route";
import { POST as aiChatPost } from "@/app/api/ai/chat/route";
import { GET as sseStreamGet } from "@/app/api/realtime/stream/route";
import { checkEntitlement, verifyStripeWebhookSignature } from "@/server/billing";
import { publishRealtimeEvent } from "@/server/realtime/broker";
import { getStorageProvider, LocalStorageProvider } from "@/server/storage";
import { applyRateLimitShared } from "@/server/http/rate-limit";

const BILLING_STU = "usr-p4-student";
const BILLING_OTHER = "usr-p4-other";
const BILLING_ADMIN = "usr-p4-admin";

function jsonReq(url: string, method = "GET", body?: unknown, extraHeaders?: Record<string, string>) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", ...(extraHeaders || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function asActor(actor: "student" | "other" | "admin" | "anon") {
  if (actor === "anon") {
    authMocks.getServerSession.mockResolvedValue(null);
    authMocks.requireUser.mockRejectedValue(new UnauthorizedError("Authentication required"));
    authMocks.requireAdmin.mockRejectedValue(new UnauthorizedError("Authentication required"));
    return null;
  }

  const map = {
    student: { id: BILLING_STU, name: "Tariq Student", role: "student" },
    other: { id: BILLING_OTHER, name: "Farhana Student", role: "student" },
    admin: { id: BILLING_ADMIN, name: "Executive Admin", role: "super_admin" },
  }[actor];

  const ctx = {
    session: { id: `sess-${map.id}` },
    user: { id: map.id, name: map.name, email: `${map.id}@qbitx.test`, role: map.role, status: "active" },
  };
  authMocks.getServerSession.mockResolvedValue(ctx);
  authMocks.requireUser.mockResolvedValue(ctx);
  authMocks.requireAdmin.mockResolvedValue(ctx);
  authMocks.requireMentor.mockResolvedValue(ctx);
  authMocks.requireRole.mockResolvedValue(ctx);
  return ctx;
}

describe("Phase 4 Commercial Billing, Entitlements, SSE Realtime, Storage & Infra", () => {
  beforeAll(async () => {
    const client = getRawClient();
    const migDir = path.join(process.cwd(), "src/server/db/migrations");
    for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
      const sqlContent = fs.readFileSync(path.join(migDir, file), "utf-8");
      for (const stmt of sqlContent.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
        try {
          await client.exec(stmt);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "";
          if (!msg.includes("already exists") && !msg.includes("duplicate")) throw err;
        }
      }
    }

    await db
      .insert(schema.users)
      .values([
        { id: BILLING_STU, name: "Tariq Student", email: `${BILLING_STU}@qbitx.test`, role: "student", status: "active" },
        { id: BILLING_OTHER, name: "Farhana Student", email: `${BILLING_OTHER}@qbitx.test`, role: "student", status: "active" },
        { id: BILLING_ADMIN, name: "Executive Admin", email: `${BILLING_ADMIN}@qbitx.test`, role: "super_admin", status: "active" },
      ])
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await db.delete(schema.billingInvoices).where(eq(schema.billingInvoices.userId, BILLING_STU));
    await db.delete(schema.userSubscriptions).where(eq(schema.userSubscriptions.userId, BILLING_STU));
    await db.delete(schema.billingEvents).where(eq(schema.billingEvents.userId, BILLING_STU));
    await db.delete(schema.aiConversations).where(eq(schema.aiConversations.userId, BILLING_STU));
    await db.delete(schema.users).where(eq(schema.users.id, BILLING_STU));
    await db.delete(schema.users).where(eq(schema.users.id, BILLING_OTHER));
    await db.delete(schema.users).where(eq(schema.users.id, BILLING_ADMIN));
  });

  it("Billing Plans, Demo Checkout Upgrade, Downloadable Invoice Receipts, Portal Actions & Admin MRR", async () => {
    // 1. Public plans endpoint
    const plansRes = await plansGet();
    expect(plansRes.status).toBe(200);
    const plansJson = await plansRes.json();
    expect(plansJson.data.map((p: { slug: string }) => p.slug)).toEqual(["free", "pro", "institution"]);

    // 2. Entitlement check on Free starter blocks premium tracks
    asActor("student");
    const preUpgradeEnt = await checkEntitlement(BILLING_STU, "premium_tracks", { userRole: "student" });
    expect(preUpgradeEnt.allowed).toBe(false);
    expect(preUpgradeEnt.upgradeRequired).toBe(true);

    // 3. Enforce daily AI chat quota (25 msgs/day on Free)
    const quotaConvId = "conv-p4-quota";
    await db
      .insert(schema.aiConversations)
      .values({ id: quotaConvId, userId: BILLING_STU, title: "Quota Check" })
      .onConflictDoNothing();

    const msgBatch = Array.from({ length: 25 }).map((_, i) => ({
      id: `msg-p4-q-${i}`,
      conversationId: quotaConvId,
      role: "user",
      content: `Prompt ${i}`,
      createdAt: new Date(),
    }));
    await db.insert(schema.aiMessages).values(msgBatch).onConflictDoNothing();

    const blockedChatRes = await aiChatPost(
      jsonReq("http://localhost/api/ai/chat", "POST", { prompt: "26th question", conversationId: quotaConvId })
    );
    expect(blockedChatRes.status).toBe(402);
    const blockedChatJson = await blockedChatRes.json();
    expect(blockedChatJson.upgradeRequired).toBe(true);

    // 4. Demo Checkout upgrade to Pro unlocks entitlement + creates invoice
    const coRes = await checkoutPost(
      jsonReq("http://localhost/api/billing/checkout", "POST", { planSlug: "pro" })
    );
    expect(coRes.status).toBe(200);
    expect(coRes.headers.get("X-RateLimit-Limit")).toBeTruthy();
    const coJson = await coRes.json();
    expect(coJson.data.completedImmediately).toBe(true);
    expect(coJson.data.snapshot.activePlan.slug).toBe("pro");
    expect(coJson.data.invoice.amountCents).toBe(2900);

    const postUpgradeEnt = await checkEntitlement(BILLING_STU, "premium_tracks", { userRole: "student" });
    expect(postUpgradeEnt.allowed).toBe(true);

    // 5. Download own receipt cleanly; block cross-user receipt read
    const invId = coJson.data.invoice.id;
    const receiptRes = await subGet(jsonReq(`http://localhost/api/billing/subscription?receiptId=${invId}`));
    expect(receiptRes.status).toBe(200);
    const receiptBody = await receiptRes.text();
    expect(receiptBody).toContain("QBITX BILLING RECEIPT");
    expect(receiptBody).toContain("$29.00 USD");

    asActor("other");
    const foreignReceiptRes = await subGet(jsonReq(`http://localhost/api/billing/subscription?receiptId=${invId}`));
    expect(foreignReceiptRes.status).toBe(404);

    // 6. Cancel and resume via Portal endpoint
    asActor("student");
    const cancelRes = await portalPost(
      jsonReq("http://localhost/api/billing/portal", "POST", { action: "cancel" })
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).data.subscription.cancelAtPeriodEnd).toBe(true);

    const resumeRes = await portalPost(
      jsonReq("http://localhost/api/billing/portal", "POST", { action: "resume" })
    );
    expect(resumeRes.status).toBe(200);
    expect((await resumeRes.json()).data.subscription.status).toBe("active");

    // 7. Admin billing KPIs & health telemetry
    asActor("admin");
    const adminBillRes = await adminBillingGet();
    expect(adminBillRes.status).toBe(200);
    const adminBillJson = await adminBillRes.json();
    expect(adminBillJson.data.mrrCents).toBeGreaterThanOrEqual(2900);
    expect(adminBillJson.data.activePaidSeats).toBeGreaterThanOrEqual(1);

    const healthRes = await adminHealthGet();
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.data.infrastructure.storageMode).toBe("local");
    expect(healthJson.data.infrastructure.billingMode).toBe("demo");
    expect(healthJson.data.infrastructure.rateLimitBackend).toBe("memory");
  });

  it("Stripe Webhook HMAC Signature Verification & Idempotent Event Deduplication", async () => {
    const origSecret = process.env.STRIPE_WEBHOOK_SECRET;
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_qbitx_test_secret_12345";

    try {
      const eventPayload = JSON.stringify({
        id: "evt_stripe_test_unique_1",
        type: "checkout.session.completed",
        data: {
          object: {
            customer: "cus_test_1",
            subscription: "sub_stripe_test_1",
            client_reference_id: BILLING_STU,
            metadata: { userId: BILLING_STU, planSlug: "institution" },
          },
        },
      });

      const ts = Math.floor(Date.now() / 1000);
      const sig = crypto
        .createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
        .update(`${ts}.${eventPayload}`, "utf8")
        .digest("hex");
      const header = `t=${ts},v1=${sig}`;

      expect(verifyStripeWebhookSignature(eventPayload, header, process.env.STRIPE_WEBHOOK_SECRET)).toBe(true);
      expect(verifyStripeWebhookSignature(eventPayload, `t=${ts},v1=0000`, process.env.STRIPE_WEBHOOK_SECRET)).toBe(
        false
      );

      // Reject forged signature
      const badReq = new NextRequest("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "stripe-signature": `t=${ts},v1=deadbeef` },
        body: eventPayload,
      });
      const badRes = await webhookPost(badReq);
      expect(badRes.status).toBe(400);

      // Process valid webhook
      const goodReq1 = new NextRequest("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "stripe-signature": header },
        body: eventPayload,
      });
      const goodRes1 = await webhookPost(goodReq1);
      expect(goodRes1.status).toBe(200);
      const goodJson1 = await goodRes1.json();
      expect(goodJson1.deduplicated).toBe(false);

      // Replay same webhook event id -> idempotent deduplication
      const goodReq2 = new NextRequest("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "stripe-signature": header },
        body: eventPayload,
      });
      const goodRes2 = await webhookPost(goodReq2);
      expect(goodRes2.status).toBe(200);
      expect((await goodRes2.json()).deduplicated).toBe(true);
    } finally {
      if (origSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = origSecret;
    }
  });

  it("SSE Realtime Stream Auth Guard, Connection Handshake, Targeted Event Framing & Abort Cleanup", async () => {
    asActor("anon");
    const unauthRes = await sseStreamGet(new NextRequest("http://localhost/api/realtime/stream"));
    expect(unauthRes.status).toBe(401);

    asActor("student");
    const controller = new AbortController();
    const res = await sseStreamGet(
      new NextRequest("http://localhost/api/realtime/stream?lessonId=les-sse-1", {
        signal: controller.signal,
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    const first = await reader.read();
    expect(first.done).toBe(false);
    const firstText = decoder.decode(first.value);
    expect(firstText).toContain("event: connected");

    // Event for another user must NOT be pushed to this stream
    publishRealtimeEvent({
      type: "notification:new",
      targetUserId: BILLING_OTHER,
      payload: { id: "n-other", title: "Private Alert" },
    });

    // Event for this student MUST arrive cleanly
    publishRealtimeEvent({
      type: "notification:new",
      targetUserId: BILLING_STU,
      payload: { id: "n-self", title: "Live Invoice Paid" },
    });

    const second = await reader.read();
    const secondText = decoder.decode(second.value);
    expect(secondText).toContain("event: notification:new");
    expect(secondText).toContain("Live Invoice Paid");
    expect(secondText).not.toContain("Private Alert");

    controller.abort();
    await reader.cancel().catch(() => {});
  });

  it("Pluggable StorageProvider (Local + S3 SigV4 Adapter) & Upstash Shared Rate-Limit Headers", async () => {
    const localProvider = new LocalStorageProvider();
    const testKey = `vitest-storage-${Date.now()}.txt`;
    const putRes = await localProvider.put({
      fileName: testKey,
      body: Buffer.from("qbitx-storage-ok"),
    });
    expect(putRes.mode).toBe("local");
    const readBuf = await localProvider.get(testKey);
    expect(readBuf?.toString("utf8")).toBe("qbitx-storage-ok");
    await localProvider.delete(testKey);
    expect(await localProvider.get(testKey)).toBeNull();

    // Test S3CompatibleStorageProvider selection & SigV4 signing when configured
    const prevBucket = process.env.STORAGE_S3_BUCKET;
    const prevKey = process.env.STORAGE_S3_ACCESS_KEY_ID;
    const prevSecret = process.env.STORAGE_S3_SECRET_ACCESS_KEY;
    const prevPublic = process.env.STORAGE_S3_PUBLIC_URL;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));

    try {
      process.env.STORAGE_S3_BUCKET = "qbitx-assets";
      process.env.STORAGE_S3_ACCESS_KEY_ID = "AKIAEXAMPLE";
      process.env.STORAGE_S3_SECRET_ACCESS_KEY = "secret-example-key";
      process.env.STORAGE_S3_PUBLIC_URL = "https://cdn.qbitx.test";

      const s3Provider = getStorageProvider();
      expect(s3Provider.mode).toBe("s3");
      const s3Res = await s3Provider.put({
        fileName: "avatar.png",
        body: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        contentType: "image/png",
      });
      expect(s3Res.url).toBe("https://cdn.qbitx.test/avatar.png");
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
      if (prevBucket === undefined) delete process.env.STORAGE_S3_BUCKET;
      else process.env.STORAGE_S3_BUCKET = prevBucket;
      if (prevKey === undefined) delete process.env.STORAGE_S3_ACCESS_KEY_ID;
      else process.env.STORAGE_S3_ACCESS_KEY_ID = prevKey;
      if (prevSecret === undefined) delete process.env.STORAGE_S3_SECRET_ACCESS_KEY;
      else process.env.STORAGE_S3_SECRET_ACCESS_KEY = prevSecret;
      if (prevPublic === undefined) delete process.env.STORAGE_S3_PUBLIC_URL;
      else process.env.STORAGE_S3_PUBLIC_URL = prevPublic;
    }

    // Test Upstash shared rate limiter with 429 headers
    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
    const redisSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([{ result: 3 }, { result: 1 }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );

    try {
      process.env.UPSTASH_REDIS_REST_URL = "https://upstash.qbitx.test";
      process.env.UPSTASH_REDIS_REST_TOKEN = "upstash-token-test";
      const out = await applyRateLimitShared(jsonReq("http://localhost/api/test"), {
        keyPrefix: "p4:redis",
        userId: BILLING_STU,
        maxRequests: 2,
        windowMs: 60_000,
      });
      expect(out.state.backend).toBe("upstash-redis");
      expect(out.blockedResponse).not.toBeNull();
      expect(out.blockedResponse!.status).toBe(429);
      expect(out.blockedResponse!.headers.get("X-RateLimit-Limit")).toBe("2");
      expect(out.blockedResponse!.headers.get("X-RateLimit-Remaining")).toBe("0");
      expect(out.blockedResponse!.headers.get("Retry-After")).toBeTruthy();
    } finally {
      redisSpy.mockRestore();
      if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      if (prevTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    }
  });
});
