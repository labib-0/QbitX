import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createOrgSchema = z.object({
  name: z.string().min(2).max(160),
  type: z.enum(["university", "corporate", "bootcamp", "research_lab"]).default("university"),
  domain: z.string().max(120).optional(),
  contactEmail: z.string().email().optional().or(z.literal("")),
  city: z.string().max(80).default("Dhaka"),
  activeSeats: z.number().int().min(10).max(50000).default(150),
  memberCount: z.number().int().min(0).default(0),
});

const patchOrgSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["active", "pending", "suspended"]).optional(),
  activeSeats: z.number().int().min(10).max(50000).optional(),
  memberCount: z.number().int().min(0).optional(),
  name: z.string().min(2).max(160).optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const orgs = await db
      .select()
      .from(schema.organizations)
      .orderBy(desc(schema.organizations.createdAt));

    return NextResponse.json({ success: true, data: orgs });
  } catch (error) {
    return handleApiError(error, "/api/admin/organizations");
  }
}

export async function POST(request: NextRequest) {
  try {
    const adminCtx = await requireAdmin();
    const body = await request.json();
    const validated = createOrgSchema.parse(body);

    const orgId = `org-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date();
    const [created] = await db
      .insert(schema.organizations)
      .values({
        id: orgId,
        name: validated.name,
        type: validated.type,
        domain: validated.domain || null,
        contactEmail: validated.contactEmail || null,
        city: validated.city,
        memberCount: validated.memberCount,
        activeSeats: validated.activeSeats,
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: adminCtx.user.id,
      actorName: adminCtx.user.name,
      actorRole: adminCtx.user.role,
      actionType: "ORGANIZATION_CREATED",
      action: "ORGANIZATION_CREATED",
      targetId: created.id,
      targetType: "organization",
      details: `Added partner organization '${created.name}' (${created.type}, ${created.activeSeats} seats)`,
      ipAddress: request.headers.get("x-forwarded-for") || "internal",
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/admin/organizations");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const adminCtx = await requireAdmin();
    const body = await request.json();
    const validated = patchOrgSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.organizations)
      .where(eq(schema.organizations.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Organization not found" }, { status: 404 });
    }

    const now = new Date();
    const [updated] = await db
      .update(schema.organizations)
      .set({
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.activeSeats !== undefined ? { activeSeats: validated.activeSeats } : {}),
        ...(validated.memberCount !== undefined ? { memberCount: validated.memberCount } : {}),
        ...(validated.name ? { name: validated.name } : {}),
        updatedAt: now,
      })
      .where(eq(schema.organizations.id, validated.id))
      .returning();

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: adminCtx.user.id,
      actorName: adminCtx.user.name,
      actorRole: adminCtx.user.role,
      actionType: "ORGANIZATION_UPDATED",
      action: "ORGANIZATION_UPDATED",
      targetId: updated.id,
      targetType: "organization",
      details: `Updated organization '${updated.name}' status=${updated.status}, seats=${updated.activeSeats}`,
      ipAddress: request.headers.get("x-forwarded-for") || "internal",
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/admin/organizations");
  }
}
