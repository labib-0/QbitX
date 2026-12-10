import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const moderateSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["approve", "hide", "warn", "dismiss"]),
  notes: z.string().max(500).optional(),
});

const ACTION_TO_STATUS: Record<z.infer<typeof moderateSchema>["action"], string> = {
  approve: "approved",
  hide: "hidden",
  warn: "warned",
  dismiss: "dismissed",
};

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status")?.trim();

    const rows =
      statusFilter && statusFilter !== "all"
        ? await db
            .select()
            .from(schema.moderationReports)
            .where(eq(schema.moderationReports.status, statusFilter))
            .orderBy(desc(schema.moderationReports.createdAt))
        : await db
            .select()
            .from(schema.moderationReports)
            .orderBy(desc(schema.moderationReports.createdAt));

    const summary = {
      total: rows.length,
      pending: rows.filter((r: typeof schema.moderationReports.$inferSelect) => r.status === "pending").length,
      hidden: rows.filter((r: typeof schema.moderationReports.$inferSelect) => r.status === "hidden").length,
      warned: rows.filter((r: typeof schema.moderationReports.$inferSelect) => r.status === "warned").length,
      approved: rows.filter((r: typeof schema.moderationReports.$inferSelect) => r.status === "approved").length,
    };

    return NextResponse.json({ success: true, data: rows, summary });
  } catch (error) {
    return handleApiError(error, "/api/admin/moderation");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const adminCtx = await requireAdmin();
    const body = await request.json();
    const validated = moderateSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.moderationReports)
      .where(eq(schema.moderationReports.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Moderation report not found" }, { status: 404 });
    }

    const report = existing[0];
    const nextStatus = ACTION_TO_STATUS[validated.action];
    const now = new Date();

    const [updated] = await db
      .update(schema.moderationReports)
      .set({
        status: nextStatus,
        moderatorId: adminCtx.user.id,
        moderatorNotes: validated.notes || `Resolved by ${adminCtx.user.name} (${validated.action})`,
        resolvedAt: now,
      })
      .where(eq(schema.moderationReports.id, validated.id))
      .returning();

    if (validated.action === "warn" && report.reportedUserId) {
      await db.insert(schema.notifications).values({
        id: `notif-warn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: report.reportedUserId,
        title: "Community & Academic Conduct Warning",
        message: validated.notes || `Content flagged under review (${report.targetTitle}). Please keep submissions compliant with QbitX guidelines.`,
        type: "warning",
        linkUrl: "/student/dashboard",
        isRead: false,
      });
    }

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: adminCtx.user.id,
      actorName: adminCtx.user.name,
      actorRole: adminCtx.user.role,
      actionType: `MODERATION_${validated.action.toUpperCase()}`,
      action: `MODERATION_${validated.action.toUpperCase()}`,
      targetId: report.id,
      targetType: "moderation_report",
      details: `${adminCtx.user.name} marked report '${report.targetTitle}' as ${nextStatus}`,
      ipAddress: request.headers.get("x-forwarded-for") || "internal",
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/admin/moderation");
  }
}
