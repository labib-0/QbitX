import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { auditLogs, featureFlags } from "@/server/db/schema";
import { eq, asc } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const DEFAULT_FLAGS = [
  { id: "flag-1", key: "ai_mentor", name: "AI Mentor Engine 24/7", description: "Enable AI Assistant for students & mentors", isEnabled: true },
  { id: "flag-2", key: "team_kanban", name: "Team Capstone Kanban", description: "Enable team sprint progress tracking", isEnabled: true },
  { id: "flag-3", key: "cert_auto_issue", name: "Certificate Auto-Issuance", description: "Automatically issue certificates on 100% progress", isEnabled: false },
  { id: "flag-4", key: "maintenance_mode", name: "Platform Maintenance Mode", description: "Restrict non-admin access for system upgrades", isEnabled: false },
];

async function ensureDefaultFlags() {
  const db = getDb();
  const existing = await db.select().from(featureFlags).orderBy(asc(featureFlags.id));
  if (existing.length > 0) return existing;

  for (const flag of DEFAULT_FLAGS) {
    await db
      .insert(featureFlags)
      .values({
        ...flag,
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  }
  return db.select().from(featureFlags).orderBy(asc(featureFlags.id));
}

const updateFlagSchema = z.object({
  id: z.string().min(1),
  isEnabled: z.boolean(),
});

export async function GET() {
  try {
    await requireAdmin();
    const flags = await ensureDefaultFlags();
    return NextResponse.json({ success: true, data: flags });
  } catch (error: unknown) {
    return handleApiError(error, "/api/admin/settings");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const adminContext = await requireAdmin();
    const body = await request.json();
    const validated = updateFlagSchema.parse(body);

    await ensureDefaultFlags();
    const db = getDb();
    const existingRows = await db
      .select()
      .from(featureFlags)
      .where(eq(featureFlags.id, validated.id))
      .limit(1);

    const target = existingRows[0];
    if (!target) {
      return NextResponse.json({ success: false, error: "Feature flag not found" }, { status: 404 });
    }

    const now = new Date();
    const [updated] = await db
      .update(featureFlags)
      .set({
        isEnabled: validated.isEnabled,
        updatedBy: adminContext.user.id,
        updatedAt: now,
      })
      .where(eq(featureFlags.id, validated.id))
      .returning();

    await db.insert(auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actorId: adminContext.user.id,
      actorName: adminContext.user.name,
      actorRole: adminContext.user.role,
      actionType: "FEATURE_FLAG_TOGGLED",
      action: "FEATURE_FLAG_TOGGLED",
      targetId: target.id,
      targetType: "feature_flag",
      details: `Admin changed feature flag '${target.name}' (${target.key}) to ${validated.isEnabled ? "ENABLED" : "DISABLED"}`,
      ipAddress: request.headers.get("x-forwarded-for") || "internal",
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: unknown) {
    return handleApiError(error, "/api/admin/settings");
  }
}
