import { NextRequest, NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { isDemoAccountEmail } from "@/server/auth/demo-accounts";
import { isDemoModeEnabled } from "@/server/config/demo-mode";
import { db, schema } from "@/server/db";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared } from "@/server/http/rate-limit";

const deleteAccountSchema = z.object({
  confirmText: z.string(),
});

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse } = await applyRateLimitShared(request, {
      keyPrefix: "student:account:delete",
      userId: user.id,
      maxRequests: 5,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const body = await request.json().catch(() => null);
    const parsed = deleteAccountSchema.safeParse(body);
    if (!parsed.success || parsed.data.confirmText !== "DELETE") {
      return NextResponse.json(
        {
          success: false,
          error: 'Confirmation required: send { "confirmText": "DELETE" } to delete this account.',
        },
        { status: 400 }
      );
    }

    // Protect seeded showcase accounts when Demo Mode is active
    if (isDemoAccountEmail(user.email) && isDemoModeEnabled()) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Seeded demo showcase accounts cannot be deleted while QBITX_DEMO_MODE is enabled.",
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const originalRole = user.role;

    // 1. Cancel any active or trialing subscriptions cleanly at period end
    await db
      .update(schema.userSubscriptions)
      .set({
        status: "canceled",
        cancelAtPeriodEnd: true,
        canceledAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.userSubscriptions.userId, user.id),
          or(
            eq(schema.userSubscriptions.status, "active"),
            eq(schema.userSubscriptions.status, "trialing")
          )
        )
      );

    // 2. Remove authentication credentials, sessions, and personal PII tables
    await Promise.all([
      db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id)),
      db.delete(schema.accounts).where(eq(schema.accounts.userId, user.id)),
      db.delete(schema.studentProfiles).where(eq(schema.studentProfiles.userId, user.id)),
      db.delete(schema.mentorProfiles).where(eq(schema.mentorProfiles.userId, user.id)),
      db.delete(schema.githubConnections).where(eq(schema.githubConnections.userId, user.id)),
      db.delete(schema.resumeProfiles).where(eq(schema.resumeProfiles.userId, user.id)),
      db.delete(schema.workspaceNotes).where(eq(schema.workspaceNotes.userId, user.id)),
      db.delete(schema.workspaceBookmarks).where(eq(schema.workspaceBookmarks.userId, user.id)),
      db.delete(schema.notifications).where(eq(schema.notifications.userId, user.id)),
      db
        .delete(schema.directMessages)
        .where(
          or(
            eq(schema.directMessages.senderId, user.id),
            eq(schema.directMessages.recipientId, user.id)
          )
        ),
      db.delete(schema.portfolioItems).where(eq(schema.portfolioItems.userId, user.id)),
      db.delete(schema.careerGoals).where(eq(schema.careerGoals.userId, user.id)),
      db.delete(schema.skillAssessments).where(eq(schema.skillAssessments.userId, user.id)),
      db
        .delete(schema.internshipApplications)
        .where(eq(schema.internshipApplications.userId, user.id)),
      db.delete(schema.mockInterviews).where(eq(schema.mockInterviews.userId, user.id)),
    ]);

    // 3. Scrub display names on retained operational logs & anonymize core user row safely (preserving FK integrity)
    await Promise.all([
      db
        .update(schema.supportTickets)
        .set({ userName: "Deleted User" })
        .where(eq(schema.supportTickets.userId, user.id)),
      db
        .update(schema.auditLogs)
        .set({ actorName: "Deleted User" })
        .where(eq(schema.auditLogs.actorId, user.id)),
      db
        .update(schema.users)
        .set({
          name: "Deleted User",
          email: `deleted-${user.id}-${Date.now()}@anonymized.local`,
          image: null,
          emailVerified: false,
          status: "deleted",
          updatedAt: now,
        })
        .where(eq(schema.users.id, user.id)),
    ]);

    await db.insert(schema.auditLogs).values({
      id: `audit-del-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actorId: null,
      actorName: "Deleted User",
      actorRole: originalRole,
      actionType: "ACCOUNT_DELETED",
      targetType: "user",
      targetId: user.id,
      details: "User confirmed account termination; PII anonymized and subscriptions canceled.",
    });

    const response = NextResponse.json({
      success: true,
      message: "Account deleted and personal data removed.",
    });

    for (const cookieName of [
      "better-auth.session_token",
      "__Secure-better-auth.session_token",
      "better-auth.session_data",
      "__Secure-better-auth.session_data",
    ]) {
      response.cookies.set(cookieName, "", {
        path: "/",
        maxAge: 0,
        httpOnly: true,
        sameSite: "lax",
      });
    }

    return response;
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/account DELETE");
  }
}
