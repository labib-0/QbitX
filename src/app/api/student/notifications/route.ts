import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const markNotificationsSchema = z.object({
  id: z.string().optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  try {
    const { user } = await requireUser();

    const rows = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(40);

    const mapped = rows.map((r: typeof schema.notifications.$inferSelect) => ({
      ...r,
      read: r.isRead,
      time: r.createdAt.toISOString(),
    }));

    return NextResponse.json({
      success: true,
      data: mapped,
      unreadCount: mapped.filter((n: { read: boolean }) => !n.read).length,
    });
  } catch (error) {
    return handleApiError(error, "/api/student/notifications");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = markNotificationsSchema.parse(body);

    if (validated.markAll) {
      await db
        .update(schema.notifications)
        .set({ isRead: true })
        .where(eq(schema.notifications.userId, user.id));
    } else if (validated.id) {
      await db
        .update(schema.notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(schema.notifications.id, validated.id),
            eq(schema.notifications.userId, user.id)
          )
        );
    }

    const updatedRows = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(40);

    const mapped = updatedRows.map((r: typeof schema.notifications.$inferSelect) => ({
      ...r,
      read: r.isRead,
      time: r.createdAt.toISOString(),
    }));

    return NextResponse.json({
      success: true,
      data: mapped,
      unreadCount: mapped.filter((n: { read: boolean }) => !n.read).length,
    });
  } catch (error) {
    return handleApiError(error, "/api/student/notifications");
  }
}
