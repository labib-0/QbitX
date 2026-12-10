import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const createTicketSchema = z.object({
  subject: z.string().min(3).max(160),
  category: z.string().max(80).default("Technical Help"),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  description: z.string().min(5).max(2000),
  preferredSlot: z.string().max(120).optional(),
});

const patchTicketSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  resolutionNote: z.string().max(1000).optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();
    const isStaff = ["mentor", "admin", "super_admin"].includes(user.role);

    const tickets = isStaff
      ? await db.select().from(schema.supportTickets).orderBy(desc(schema.supportTickets.createdAt))
      : await db
          .select()
          .from(schema.supportTickets)
          .where(eq(schema.supportTickets.userId, user.id))
          .orderBy(desc(schema.supportTickets.createdAt));

    return NextResponse.json({ success: true, data: tickets });
  } catch (error) {
    return handleApiError(error, "/api/support");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = createTicketSchema.parse(body);

    const now = new Date();
    const [created] = await db
      .insert(schema.supportTickets)
      .values({
        id: `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        userName: user.name,
        subject: validated.subject.trim(),
        category: validated.category.trim(),
        priority: validated.priority,
        description: validated.description.trim(),
        preferredSlot: validated.preferredSlot?.trim() || null,
        status: "open",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await db.insert(schema.notifications).values({
      id: `notif-tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      title: `Support Ticket #${created.id.slice(-5)} Received`,
      message: `${created.subject} (${created.category}) is queued for mentor/support follow-up.`,
      type: "info",
      linkUrl: "/student/dashboard",
      isRead: false,
    });

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      actionType: "SUPPORT_TICKET_CREATED",
      action: "SUPPORT_TICKET_CREATED",
      targetId: created.id,
      targetType: "support_ticket",
      details: `${user.name} submitted ${created.category} request: '${created.subject}'`,
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/support");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = patchTicketSchema.parse(body);

    const existing = await db
      .select()
      .from(schema.supportTickets)
      .where(eq(schema.supportTickets.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Ticket not found" }, { status: 404 });
    }

    const ticket = existing[0];
    const isStaff = ["mentor", "admin", "super_admin"].includes(user.role);
    if (!isStaff && ticket.userId !== user.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [updated] = await db
      .update(schema.supportTickets)
      .set({
        ...(validated.status ? { status: validated.status } : {}),
        ...(validated.resolutionNote !== undefined ? { resolutionNote: validated.resolutionNote } : {}),
        ...(isStaff ? { assignedToId: user.id } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.supportTickets.id, ticket.id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/support");
  }
}
