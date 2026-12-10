import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { getUserBillingSnapshot } from "@/server/billing";
import { db, schema } from "@/server/db";
import { and, eq } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const receiptId = searchParams.get("receiptId");

    if (receiptId) {
      const isAdmin = user.role === "admin" || user.role === "super_admin";
      const rows = await db
        .select()
        .from(schema.billingInvoices)
        .where(
          isAdmin
            ? eq(schema.billingInvoices.id, receiptId)
            : and(
                eq(schema.billingInvoices.id, receiptId),
                eq(schema.billingInvoices.userId, user.id)
              )
        )
        .limit(1);

      const inv = rows[0];
      if (!inv) {
        return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });
      }

      const amountUsd = `$${(inv.amountCents / 100).toFixed(2)} ${inv.currency.toUpperCase()}`;
      const receiptText = [
        "==================================================",
        "               QBITX BILLING RECEIPT               ",
        "==================================================",
        `Invoice Number : ${inv.invoiceNumber}`,
        `Customer       : ${user.name} <${user.email}>`,
        `Plan Tier      : ${inv.planSlug.toUpperCase()}`,
        `Description    : ${inv.description}`,
        `Amount         : ${amountUsd}`,
        `Status         : ${inv.status.toUpperCase()}`,
        `Provider       : ${inv.provider.toUpperCase()}`,
        `Issued At      : ${inv.issuedAt.toISOString()}`,
        `Paid At        : ${inv.paidAt ? inv.paidAt.toISOString() : "Pending"}`,
        "==================================================",
      ].join("\n");

      return new NextResponse(receiptText, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${inv.invoiceNumber}.txt"`,
        },
      });
    }

    const snapshot = await getUserBillingSnapshot(user.id);
    return NextResponse.json({
      success: true,
      data: snapshot,
    });
  } catch (error) {
    return handleApiError(error, "/api/billing/subscription GET");
  }
}
