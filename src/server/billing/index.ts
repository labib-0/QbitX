import crypto from "node:crypto";
import { db, schema } from "@/server/db";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import type { PlanEntitlements } from "@/server/db/schema";
import { isDemoModeEnabled } from "@/server/config/demo-mode";

export type BillingMode = "stripe" | "demo";

export type EntitlementFeatureKey =
  | "ai_chat"
  | "ai_code_review"
  | "mock_interview"
  | "premium_tracks"
  | "latex_cv"
  | "team_seats";

export const DEFAULT_PLAN_DEFINITIONS: Array<typeof schema.subscriptionPlans.$inferInsert> = [
  {
    id: "plan-free",
    slug: "free",
    name: "Free Starter",
    tagline: "Everything you need to kickstart your software engineering journey.",
    priceCents: 0,
    currency: "usd",
    interval: "month",
    features: [
      "Access to foundational projects & guilds",
      "25 AI Mentor messages per day",
      "50 AI Mock Interviews per month",
      "Public portfolio & LaTeX CV generator",
    ],
    entitlements: {
      aiMessagesPerDay: 25,
      mockInterviewsPerMonth: 50,
      maxTeamSeats: 3,
      premiumTracks: false,
      latexCvExport: true,
      codeReviewUnlimited: false,
    },
    stripePriceId: null,
    isActive: true,
    sortOrder: 0,
  },
  {
    id: "plan-pro",
    slug: "pro",
    name: "QbitX Pro",
    tagline: "Advanced AI mentorship, unlimited interviews, and capstone code reviews.",
    priceCents: 2900,
    currency: "usd",
    interval: "month",
    features: [
      "All Free features included",
      "500 AI Mentor & Debugging messages/day",
      "200 AI Mock Interviews & resume scoring/mo",
      "Premium System Design & Microservices tracks",
      "Unlimited sandboxed AI Code Reviews",
    ],
    entitlements: {
      aiMessagesPerDay: 500,
      mockInterviewsPerMonth: 200,
      maxTeamSeats: 15,
      premiumTracks: true,
      latexCvExport: true,
      codeReviewUnlimited: true,
    },
    stripePriceId: process.env.STRIPE_PRICE_ID_PRO || null,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "plan-institution",
    slug: "institution",
    name: "University & Guild",
    tagline: "Custom cohort plans for universities, labs, and engineering bootcamps.",
    priceCents: 19900,
    currency: "usd",
    interval: "month",
    features: [
      "All Pro features across up to 500 seats",
      "Custom organization tracks & cohort supervision",
      "Dedicated analytics, audit logs & PASS intervention center",
      "White-labeled portfolio verification",
    ],
    entitlements: {
      aiMessagesPerDay: 5000,
      mockInterviewsPerMonth: 1000,
      maxTeamSeats: 500,
      premiumTracks: true,
      latexCvExport: true,
      codeReviewUnlimited: true,
    },
    stripePriceId: process.env.STRIPE_PRICE_ID_INSTITUTION || null,
    isActive: true,
    sortOrder: 2,
  },
];

export function getBillingMode(): BillingMode {
  return process.env.STRIPE_SECRET_KEY ? "stripe" : "demo";
}

export async function ensureDefaultPlans() {
  const existing = await db
    .select()
    .from(schema.subscriptionPlans)
    .orderBy(asc(schema.subscriptionPlans.sortOrder));

  if (existing.length > 0) {
    return existing;
  }

  for (const plan of DEFAULT_PLAN_DEFINITIONS) {
    await db.insert(schema.subscriptionPlans).values(plan).onConflictDoNothing();
  }

  return db
    .select()
    .from(schema.subscriptionPlans)
    .orderBy(asc(schema.subscriptionPlans.sortOrder));
}

export async function getActivePlans() {
  const plans = await ensureDefaultPlans();
  return plans.filter((p) => p.isActive);
}

export async function getUserUsageMetrics(userId: string) {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const startOfMonth = new Date();
  startOfMonth.setUTCDate(1);
  startOfMonth.setUTCHours(0, 0, 0, 0);

  const [aiConvs, reviewRows, interviewRows] = await Promise.all([
    db
      .select({ id: schema.aiConversations.id })
      .from(schema.aiConversations)
      .where(eq(schema.aiConversations.userId, userId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.aiCodeReviews)
      .where(
        and(
          eq(schema.aiCodeReviews.userId, userId),
          gte(schema.aiCodeReviews.createdAt, startOfDay)
        )
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.mockInterviews)
      .where(
        and(
          eq(schema.mockInterviews.userId, userId),
          gte(schema.mockInterviews.createdAt, startOfMonth)
        )
      ),
  ]);

  let aiMessagesToday = 0;
  if (aiConvs.length > 0) {
    const convIds = aiConvs.map((c) => c.id);
    const allMsgs = await db
      .select({
        conversationId: schema.aiMessages.conversationId,
        role: schema.aiMessages.role,
        createdAt: schema.aiMessages.createdAt,
      })
      .from(schema.aiMessages)
      .where(
        and(
          eq(schema.aiMessages.role, "user"),
          gte(schema.aiMessages.createdAt, startOfDay)
        )
      );
    const ownedSet = new Set(convIds);
    aiMessagesToday = allMsgs.filter((m) => ownedSet.has(m.conversationId)).length;
  }

  return {
    aiMessagesToday,
    codeReviewsToday: Number(reviewRows[0]?.count ?? 0),
    mockInterviewsThisMonth: Number(interviewRows[0]?.count ?? 0),
  };
}

export async function getUserBillingSnapshot(userId: string) {
  const plans = await getActivePlans();
  const freePlan = plans.find((p) => p.slug === "free") || plans[0];

  const subscriptions = await db
    .select()
    .from(schema.userSubscriptions)
    .where(eq(schema.userSubscriptions.userId, userId))
    .orderBy(desc(schema.userSubscriptions.updatedAt))
    .limit(1);

  const activeSub = subscriptions[0] || null;
  const activePlan =
    (activeSub && activeSub.status === "active"
      ? plans.find((p) => p.id === activeSub.planId || p.slug === activeSub.planSlug)
      : null) || freePlan;

  const invoices = await db
    .select()
    .from(schema.billingInvoices)
    .where(eq(schema.billingInvoices.userId, userId))
    .orderBy(desc(schema.billingInvoices.issuedAt))
    .limit(20);

  const usage = await getUserUsageMetrics(userId);

  return {
    mode: getBillingMode(),
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
    activePlan,
    subscription: activeSub,
    entitlements: activePlan.entitlements,
    usage,
    invoices,
  };
}

export interface EntitlementCheckResult {
  allowed: boolean;
  feature: EntitlementFeatureKey;
  planSlug: string;
  limit: number;
  used: number;
  remaining: number;
  upgradeRequired: boolean;
  reason?: string;
}

export async function checkEntitlement(
  userId: string,
  featureKey: EntitlementFeatureKey,
  options?: { userRole?: string; requestedSeats?: number }
): Promise<EntitlementCheckResult> {
  // Staff roles retain platform access for course authoring & moderation duties
  if (options?.userRole && ["admin", "super_admin"].includes(options.userRole)) {
    return {
      allowed: true,
      feature: featureKey,
      planSlug: "institution",
      limit: 9999,
      used: 0,
      remaining: 9999,
      upgradeRequired: false,
    };
  }

  const snapshot = await getUserBillingSnapshot(userId);
  const entitlements: PlanEntitlements = snapshot.entitlements;
  const planSlug = snapshot.activePlan.slug;

  switch (featureKey) {
    case "ai_chat": {
      const limit = entitlements.aiMessagesPerDay;
      const used = snapshot.usage.aiMessagesToday;
      const remaining = Math.max(0, limit - used);
      const allowed = used < limit;
      return {
        allowed,
        feature: featureKey,
        planSlug,
        limit,
        used,
        remaining,
        upgradeRequired: !allowed,
        ...(allowed
          ? {}
          : {
              reason: `Daily AI mentor quota (${limit} messages/day) reached on the ${snapshot.activePlan.name} plan. Upgrade to QbitX Pro for 500 messages/day.`,
            }),
      };
    }

    case "ai_code_review": {
      const limit = entitlements.codeReviewUnlimited ? 500 : 50;
      const used = snapshot.usage.codeReviewsToday;
      const remaining = Math.max(0, limit - used);
      const allowed = used < limit;
      return {
        allowed,
        feature: featureKey,
        planSlug,
        limit,
        used,
        remaining,
        upgradeRequired: !allowed,
        ...(allowed
          ? {}
          : {
              reason: `Daily AI code review quota (${limit}/day) reached on the ${snapshot.activePlan.name} plan. Upgrade to QbitX Pro for unlimited reviews.`,
            }),
      };
    }

    case "mock_interview": {
      const limit = entitlements.mockInterviewsPerMonth;
      const used = snapshot.usage.mockInterviewsThisMonth;
      const remaining = Math.max(0, limit - used);
      const allowed = used < limit;
      return {
        allowed,
        feature: featureKey,
        planSlug,
        limit,
        used,
        remaining,
        upgradeRequired: !allowed,
        ...(allowed
          ? {}
          : {
              reason: `Monthly AI Mock Interview limit (${limit}/mo) reached. Upgrade to QbitX Pro for 100 interviews/mo.`,
            }),
      };
    }

    case "premium_tracks": {
      const allowed = entitlements.premiumTracks;
      return {
        allowed,
        feature: featureKey,
        planSlug,
        limit: allowed ? 1 : 0,
        used: 0,
        remaining: allowed ? 1 : 0,
        upgradeRequired: !allowed,
        ...(allowed
          ? {}
          : {
              reason: "Upgrade to QbitX Pro or University & Guild to unlock premium specialization tracks.",
            }),
      };
    }

    case "latex_cv": {
      const allowed = entitlements.latexCvExport;
      return {
        allowed,
        feature: featureKey,
        planSlug,
        limit: allowed ? 1 : 0,
        used: 0,
        remaining: allowed ? 1 : 0,
        upgradeRequired: !allowed,
        ...(allowed
          ? {}
          : {
              reason: "LaTeX CV export requires an active QbitX plan.",
            }),
      };
    }

    case "team_seats": {
      const requested = options?.requestedSeats ?? 1;
      const limit = entitlements.maxTeamSeats;
      const allowed = requested <= limit;
      return {
        allowed,
        feature: featureKey,
        planSlug,
        limit,
        used: requested,
        remaining: Math.max(0, limit - requested),
        upgradeRequired: !allowed,
        ...(allowed
          ? {}
          : {
              reason: `Team seat request (${requested}) exceeds your plan limit (${limit} seats). Upgrade your plan to expand cohort capacity.`,
            }),
      };
    }
  }
}

function nextInvoiceNumber() {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `QBX-${new Date().getUTCFullYear()}-${Date.now().toString().slice(-4)}${rand}`;
}

export async function activateUserSubscription(params: {
  userId: string;
  planSlug: string;
  provider?: BillingMode;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  externalInvoiceId?: string | null;
  externalEventId?: string | null;
}) {
  const plans = await getActivePlans();
  const targetPlan = plans.find((p) => p.slug === params.planSlug);
  if (!targetPlan) {
    throw new Error(`Unknown subscription plan: ${params.planSlug}`);
  }

  const now = new Date();
  const nextPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const provider = params.provider || getBillingMode();

  const existingSubs = await db
    .select()
    .from(schema.userSubscriptions)
    .where(eq(schema.userSubscriptions.userId, params.userId))
    .orderBy(desc(schema.userSubscriptions.updatedAt))
    .limit(1);

  let subscription: typeof schema.userSubscriptions.$inferSelect;
  if (existingSubs[0]) {
    const [updated] = await db
      .update(schema.userSubscriptions)
      .set({
        planId: targetPlan.id,
        planSlug: targetPlan.slug,
        status: "active",
        provider,
        stripeCustomerId: params.stripeCustomerId ?? existingSubs[0].stripeCustomerId,
        stripeSubscriptionId: params.stripeSubscriptionId ?? existingSubs[0].stripeSubscriptionId,
        currentPeriodStart: now,
        currentPeriodEnd: nextPeriodEnd,
        cancelAtPeriodEnd: false,
        canceledAt: null,
        updatedAt: now,
      })
      .where(eq(schema.userSubscriptions.id, existingSubs[0].id))
      .returning();
    subscription = updated;
  } else {
    const [inserted] = await db
      .insert(schema.userSubscriptions)
      .values({
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        planId: targetPlan.id,
        planSlug: targetPlan.slug,
        status: "active",
        provider,
        stripeCustomerId: params.stripeCustomerId || null,
        stripeSubscriptionId: params.stripeSubscriptionId || null,
        currentPeriodStart: now,
        currentPeriodEnd: nextPeriodEnd,
        cancelAtPeriodEnd: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    subscription = inserted;
  }

  let invoice: typeof schema.billingInvoices.$inferSelect | null = null;
  if (targetPlan.priceCents > 0) {
    const invId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const [createdInv] = await db
      .insert(schema.billingInvoices)
      .values({
        id: invId,
        invoiceNumber: nextInvoiceNumber(),
        userId: params.userId,
        subscriptionId: subscription.id,
        planSlug: targetPlan.slug,
        amountCents: targetPlan.priceCents,
        currency: targetPlan.currency,
        status: "paid",
        provider,
        externalInvoiceId: params.externalInvoiceId || null,
        hostedUrl: `/api/billing/subscription?receiptId=${encodeURIComponent(invId)}`,
        description: `${targetPlan.name} (${targetPlan.interval}ly subscription)`,
        issuedAt: now,
        paidAt: now,
        createdAt: now,
      })
      .returning();
    invoice = createdInv;
  }

  const eventId =
    params.externalEventId ||
    `demo-evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  await db
    .insert(schema.billingEvents)
    .values({
      id: `bevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      externalEventId: eventId,
      provider,
      eventType: "subscription.activated",
      userId: params.userId,
      payload: {
        planSlug: targetPlan.slug,
        priceCents: targetPlan.priceCents,
        invoiceId: invoice?.id ?? null,
      },
      processedAt: now,
      createdAt: now,
    })
    .onConflictDoNothing();

  return { subscription, plan: targetPlan, invoice };
}

export async function createCheckoutSession(params: {
  userId: string;
  userEmail: string;
  planSlug: string;
  origin: string;
}) {
  const plans = await getActivePlans();
  const targetPlan = plans.find((p) => p.slug === params.planSlug);
  if (!targetPlan) {
    throw new Error("Invalid subscription plan selected.");
  }

  if (targetPlan.priceCents === 0) {
    const activated = await activateUserSubscription({
      userId: params.userId,
      planSlug: targetPlan.slug,
      provider: "demo",
    });
    return {
      mode: "demo" as const,
      completedImmediately: true,
      checkoutUrl: `${params.origin}/student/dashboard?billing=updated&plan=${targetPlan.slug}`,
      ...activated,
    };
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  const priceId =
    targetPlan.stripePriceId ||
    (targetPlan.slug === "pro" ? process.env.STRIPE_PRICE_ID_PRO : process.env.STRIPE_PRICE_ID_INSTITUTION);

  if (stripeSecret && priceId) {
    const form = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      customer_email: params.userEmail,
      client_reference_id: params.userId,
      "metadata[userId]": params.userId,
      "metadata[planSlug]": targetPlan.slug,
      success_url: `${params.origin}/student/dashboard?billing=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${params.origin}/student/dashboard?billing=canceled`,
    });

    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });

    const stripeJson = (await stripeRes.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!stripeRes.ok || !stripeJson.url) {
      throw new Error(stripeJson.error?.message || "Failed to create Stripe checkout session.");
    }

    return {
      mode: "stripe" as const,
      completedImmediately: false,
      sessionId: stripeJson.id,
      checkoutUrl: stripeJson.url,
      plan: targetPlan,
    };
  }

  if (!isDemoModeEnabled()) {
    const err = new Error(
      "Commercial paid checkout requires STRIPE_SECRET_KEY and plan price IDs when QBITX_DEMO_MODE=false."
    );
    err.name = "ServiceUnavailableError";
    throw err;
  }

  // Deterministic Demo Checkout fallback when Stripe keys or price IDs are not set
  const activated = await activateUserSubscription({
    userId: params.userId,
    planSlug: targetPlan.slug,
    provider: "demo",
  });

  return {
    mode: "demo" as const,
    completedImmediately: true,
    checkoutUrl: `${params.origin}/student/dashboard?billing=demo-success&plan=${targetPlan.slug}`,
    ...activated,
  };
}

export async function manageUserSubscriptionPortal(params: {
  userId: string;
  action: "cancel" | "resume" | "switch";
  targetPlanSlug?: string;
  origin: string;
}) {
  const existing = await db
    .select()
    .from(schema.userSubscriptions)
    .where(eq(schema.userSubscriptions.userId, params.userId))
    .orderBy(desc(schema.userSubscriptions.updatedAt))
    .limit(1);

  const sub = existing[0];

  // If caller has a live Stripe customer ID and asks for portal without inline mutation
  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (stripeSecret && sub?.stripeCustomerId && params.action !== "switch") {
    const portalForm = new URLSearchParams({
      customer: sub.stripeCustomerId,
      return_url: `${params.origin}/student/dashboard`,
    });
    const res = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: portalForm.toString(),
    });
    const json = (await res.json()) as { url?: string };
    if (res.ok && json.url) {
      return { mode: "stripe" as const, portalUrl: json.url };
    }
  }

  if (params.action === "switch") {
    if (!params.targetPlanSlug) {
      throw new Error("targetPlanSlug is required to switch plans.");
    }
    const plans = await ensureDefaultPlans();
    const targetPlan = plans.find((p) => p.slug === params.targetPlanSlug);
    if (!targetPlan) {
      throw new Error("Invalid subscription plan selected.");
    }
    if (targetPlan.priceCents > 0 && !isDemoModeEnabled() && !stripeSecret) {
      const err = new Error(
        "Switching to a paid tier requires Stripe Checkout when QBITX_DEMO_MODE=false."
      );
      err.name = "ServiceUnavailableError";
      throw err;
    }
    const activated = await activateUserSubscription({
      userId: params.userId,
      planSlug: params.targetPlanSlug,
      provider: "demo",
    });
    return { mode: "demo" as const, ...activated };
  }

  const now = new Date();
  if (!sub) {
    throw new Error("No active paid subscription found to update.");
  }

  if (params.action === "cancel") {
    const [updated] = await db
      .update(schema.userSubscriptions)
      .set({
        cancelAtPeriodEnd: true,
        status: "active",
        canceledAt: now,
        updatedAt: now,
      })
      .where(eq(schema.userSubscriptions.id, sub.id))
      .returning();

    await db.insert(schema.billingEvents).values({
      id: `bevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      externalEventId: `demo-cancel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      provider: "demo",
      eventType: "subscription.canceled",
      userId: params.userId,
      payload: { subscriptionId: sub.id, previousPlan: sub.planSlug },
      processedAt: now,
      createdAt: now,
    });

    return { mode: "demo" as const, subscription: updated };
  }

  // Resume
  const [resumed] = await db
    .update(schema.userSubscriptions)
    .set({
      cancelAtPeriodEnd: false,
      status: "active",
      canceledAt: null,
      updatedAt: now,
    })
    .where(eq(schema.userSubscriptions.id, sub.id))
    .returning();

  return { mode: "demo" as const, subscription: resumed };
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((part) => part.trim());
  let timestampStr = "";
  const signatures: string[] = [];

  for (const part of parts) {
    const [k, v] = part.split("=");
    if (k === "t" && v) timestampStr = v;
    if (k === "v1" && v) signatures.push(v);
  }

  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp) || signatures.length === 0) return false;

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (ageSeconds > toleranceSeconds) return false;

  const signedPayload = `${timestampStr}.${rawBody}`;
  const expectedSig = crypto
    .createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSig, "hex");
  return signatures.some((sig) => {
    try {
      const actualBuf = Buffer.from(sig, "hex");
      return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    } catch {
      return false;
    }
  });
}

export async function processStripeWebhookPayload(payload: {
  id: string;
  type: string;
  data?: { object?: Record<string, unknown> };
}) {
  // Idempotent deduplication check
  const existing = await db
    .select({ id: schema.billingEvents.id })
    .from(schema.billingEvents)
    .where(eq(schema.billingEvents.externalEventId, payload.id))
    .limit(1);

  if (existing.length > 0) {
    return { deduplicated: true, eventType: payload.type };
  }

  const obj = payload.data?.object || {};
  const metadata = (obj.metadata as Record<string, unknown> | undefined) || {};
  const userId =
    (typeof metadata.userId === "string" ? metadata.userId : null) ||
    (typeof obj.client_reference_id === "string" ? obj.client_reference_id : null);
  const planSlug = typeof metadata.planSlug === "string" ? metadata.planSlug : "pro";

  if (payload.type === "checkout.session.completed" && userId) {
    await activateUserSubscription({
      userId,
      planSlug,
      provider: "stripe",
      stripeCustomerId: typeof obj.customer === "string" ? obj.customer : null,
      stripeSubscriptionId: typeof obj.subscription === "string" ? obj.subscription : null,
      externalEventId: payload.id,
    });
    return { deduplicated: false, handled: true, eventType: payload.type };
  }

  if (payload.type === "customer.subscription.deleted") {
    const stripeSubId = typeof obj.id === "string" ? obj.id : null;
    if (stripeSubId) {
      await db
        .update(schema.userSubscriptions)
        .set({
          status: "canceled",
          canceledAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schema.userSubscriptions.stripeSubscriptionId, stripeSubId));
    }
  }

  await db
    .insert(schema.billingEvents)
    .values({
      id: `bevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      externalEventId: payload.id,
      provider: "stripe",
      eventType: payload.type,
      userId,
      payload: obj,
      processedAt: new Date(),
      createdAt: new Date(),
    })
    .onConflictDoNothing();

  return { deduplicated: false, handled: true, eventType: payload.type };
}
