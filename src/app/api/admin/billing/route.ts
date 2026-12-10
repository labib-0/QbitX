import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { ensureDefaultPlans, getBillingMode } from "@/server/billing";
import { desc, eq } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    await requireAdmin();
    const plans = await ensureDefaultPlans();
    const planMap = new Map(plans.map((p) => [p.slug, p]));

    const [allSubs, recentInvoices, allUsers] = await Promise.all([
      db.select().from(schema.userSubscriptions),
      db
        .select({
          id: schema.billingInvoices.id,
          invoiceNumber: schema.billingInvoices.invoiceNumber,
          userId: schema.billingInvoices.userId,
          userName: schema.users.name,
          userEmail: schema.users.email,
          planSlug: schema.billingInvoices.planSlug,
          amountCents: schema.billingInvoices.amountCents,
          currency: schema.billingInvoices.currency,
          status: schema.billingInvoices.status,
          provider: schema.billingInvoices.provider,
          description: schema.billingInvoices.description,
          issuedAt: schema.billingInvoices.issuedAt,
        })
        .from(schema.billingInvoices)
        .leftJoin(schema.users, eq(schema.billingInvoices.userId, schema.users.id))
        .orderBy(desc(schema.billingInvoices.issuedAt))
        .limit(15),
      db.select({ id: schema.users.id }).from(schema.users),
    ]);

    const activeSubs = allSubs.filter((s) => s.status === "active" || s.status === "trialing");
    let mrrCents = 0;
    let activePaidSeats = 0;
    const distCounts = new Map<string, number>([
      ["free", 0],
      ["pro", 0],
      ["institution", 0],
    ]);

    for (const sub of activeSubs) {
      const plan = planMap.get(sub.planSlug);
      const priceCents = plan?.priceCents ?? 0;
      if (priceCents > 0) {
        mrrCents += priceCents;
        activePaidSeats += 1;
      }
      distCounts.set(sub.planSlug, (distCounts.get(sub.planSlug) ?? 0) + 1);
    }

    // Users without an explicit subscription row belong to Free Starter
    const explicitUserSet = new Set(activeSubs.map((s) => s.userId));
    const implicitFreeCount = Math.max(0, allUsers.length - explicitUserSet.size);
    distCounts.set("free", (distCounts.get("free") ?? 0) + implicitFreeCount);

    const totalRevenueCents = recentInvoices
      .filter((inv) => inv.status === "paid")
      .reduce((acc, inv) => acc + inv.amountCents, 0);

    return NextResponse.json({
      success: true,
      data: {
        billingMode: getBillingMode(),
        mrrCents,
        mrrFormatted: `$${(mrrCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        arrCents: mrrCents * 12,
        totalRevenueCents,
        activePaidSeats,
        totalUsers: allUsers.length,
        planDistribution: Array.from(distCounts.entries()).map(([slug, count]) => ({
          slug,
          name: planMap.get(slug)?.name || slug,
          count,
          priceCents: planMap.get(slug)?.priceCents ?? 0,
        })),
        recentInvoices,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/admin/billing GET");
  }
}
