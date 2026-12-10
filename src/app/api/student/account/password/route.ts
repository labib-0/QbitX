import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128, "New password must be at most 128 characters"),
  revokeOtherSessions: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const { user, session } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "student:password:post",
      userId: user.id,
      maxRequests: 10,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const body = await request.json();
    const parsed = passwordChangeSchema.parse(body);

    const credAccounts = await db
      .select({
        id: schema.accounts.id,
        password: schema.accounts.password,
      })
      .from(schema.accounts)
      .where(
        and(
          eq(schema.accounts.userId, user.id),
          eq(schema.accounts.providerId, "credential")
        )
      )
      .limit(1);

    const account = credAccounts[0];
    if (!account || !account.password) {
      return NextResponse.json(
        {
          success: false,
          error: "Password updates are only supported for email/password accounts.",
        },
        { status: 400 }
      );
    }

    const isCurrentValid = await verifyPassword({
      password: parsed.currentPassword,
      hash: account.password,
    });

    if (!isCurrentValid) {
      return NextResponse.json(
        { success: false, error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    const hashedNewPassword = await hashPassword(parsed.newPassword);

    await db
      .update(schema.accounts)
      .set({
        password: hashedNewPassword,
        updatedAt: new Date(),
      })
      .where(eq(schema.accounts.id, account.id));

    let revokedOtherSessions = 0;
    if (parsed.revokeOtherSessions) {
      const revoked = await db
        .delete(schema.sessions)
        .where(
          and(
            eq(schema.sessions.userId, user.id),
            ne(schema.sessions.id, session.id)
          )
        )
        .returning({ id: schema.sessions.id });
      revokedOtherSessions = revoked.length;
    }

    await db.insert(schema.auditLogs).values({
      id: `audit-pwd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      actionType: "PASSWORD_UPDATED",
      targetType: "user",
      targetId: user.id,
      details: `User changed account password (revoked ${revokedOtherSessions} other sessions).`,
    });

    return attachRateLimitHeaders(
      NextResponse.json({
        success: true,
        message: "Password updated successfully.",
        data: { revokedOtherSessions },
      }),
      state
    );
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/account/password");
  }
}
