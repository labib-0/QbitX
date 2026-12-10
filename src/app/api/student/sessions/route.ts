import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";

const revokeSchema = z
  .object({
    sessionId: z.string().min(1).optional(),
    revokeOthers: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.sessionId || data.revokeOthers), {
    message: "Specify sessionId or revokeOthers: true",
  });

export async function GET(request: NextRequest) {
  try {
    const { user, session } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "student:sessions:get",
      userId: user.id,
      maxRequests: 60,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const rows = await db
      .select({
        id: schema.sessions.id,
        ipAddress: schema.sessions.ipAddress,
        userAgent: schema.sessions.userAgent,
        createdAt: schema.sessions.createdAt,
        updatedAt: schema.sessions.updatedAt,
        expiresAt: schema.sessions.expiresAt,
      })
      .from(schema.sessions)
      .where(eq(schema.sessions.userId, user.id))
      .orderBy(desc(schema.sessions.updatedAt));

    const now = new Date();
    const data = rows.map((row) => ({
      id: row.id,
      ipAddress: row.ipAddress || "Unknown IP",
      userAgent: row.userAgent || "Web Browser",
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      isCurrent: row.id === session.id,
      isExpired: row.expiresAt <= now,
    }));

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        data,
      }),
      state
    );
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/sessions GET");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user, session } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "student:sessions:delete",
      userId: user.id,
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const body = await request.json().catch(() => ({}));
    const parsed = revokeSchema.parse(body);

    if (parsed.revokeOthers) {
      const deleted = await db
        .delete(schema.sessions)
        .where(
          and(
            eq(schema.sessions.userId, user.id),
            ne(schema.sessions.id, session.id)
          )
        )
        .returning({ id: schema.sessions.id });

      await db.insert(schema.auditLogs).values({
        id: `audit-sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        actionType: "OTHER_SESSIONS_REVOKED",
        targetType: "session",
        targetId: session.id,
        details: `Revoked ${deleted.length} other session(s).`,
      });

      return attachRateLimitHeaders(
        NextResponse.json({
          success: true,
          message: `Signed out of ${deleted.length} other session(s).`,
          data: { revokedCount: deleted.length },
        }),
        state
      );
    }

    if (parsed.sessionId === session.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Cannot revoke your currently active session here. Use Sign Out instead.",
        },
        { status: 400 }
      );
    }

    const deleted = await db
      .delete(schema.sessions)
      .where(
        and(
          eq(schema.sessions.id, parsed.sessionId!),
          eq(schema.sessions.userId, user.id)
        )
      )
      .returning({ id: schema.sessions.id });

    if (deleted.length === 0) {
      return NextResponse.json(
        { success: false, error: "Session not found or already revoked." },
        { status: 404 }
      );
    }

    await db.insert(schema.auditLogs).values({
      id: `audit-sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      actionType: "SESSION_REVOKED",
      targetType: "session",
      targetId: parsed.sessionId!,
      details: "User revoked a secondary active session.",
    });

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        message: "Session revoked successfully.",
        data: { revokedCount: deleted.length, sessionId: parsed.sessionId },
      }),
      state
    );
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/sessions DELETE");
  }
}
