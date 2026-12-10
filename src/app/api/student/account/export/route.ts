import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth/session";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "student:account:export",
      userId: user.id,
      maxRequests: 15,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const [
      userRows,
      studentProfiles,
      mentorProfiles,
      resumeProfiles,
      enrollments,
      lessonProgress,
      workspaceNotes,
      workspaceBookmarks,
      certificates,
      portfolioItems,
      supportTickets,
      billingInvoices,
      careerGoals,
      skillAssessments,
      internshipApplications,
      mockInterviews,
      codeSubmissions,
    ] = await Promise.all([
      db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          email: schema.users.email,
          role: schema.users.role,
          status: schema.users.status,
          emailVerified: schema.users.emailVerified,
          image: schema.users.image,
          createdAt: schema.users.createdAt,
          updatedAt: schema.users.updatedAt,
        })
        .from(schema.users)
        .where(eq(schema.users.id, user.id))
        .limit(1),
      db
        .select()
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.userId, user.id)),
      db
        .select()
        .from(schema.mentorProfiles)
        .where(eq(schema.mentorProfiles.userId, user.id)),
      db
        .select()
        .from(schema.resumeProfiles)
        .where(eq(schema.resumeProfiles.userId, user.id)),
      db
        .select()
        .from(schema.enrollments)
        .where(eq(schema.enrollments.userId, user.id)),
      db
        .select()
        .from(schema.lessonProgress)
        .where(eq(schema.lessonProgress.userId, user.id)),
      db
        .select()
        .from(schema.workspaceNotes)
        .where(eq(schema.workspaceNotes.userId, user.id)),
      db
        .select()
        .from(schema.workspaceBookmarks)
        .where(eq(schema.workspaceBookmarks.userId, user.id)),
      db
        .select()
        .from(schema.certificates)
        .where(eq(schema.certificates.studentId, user.id)),
      db
        .select()
        .from(schema.portfolioItems)
        .where(eq(schema.portfolioItems.userId, user.id)),
      db
        .select()
        .from(schema.supportTickets)
        .where(eq(schema.supportTickets.userId, user.id)),
      db
        .select()
        .from(schema.billingInvoices)
        .where(eq(schema.billingInvoices.userId, user.id)),
      db
        .select()
        .from(schema.careerGoals)
        .where(eq(schema.careerGoals.userId, user.id)),
      db
        .select()
        .from(schema.skillAssessments)
        .where(eq(schema.skillAssessments.userId, user.id)),
      db
        .select()
        .from(schema.internshipApplications)
        .where(eq(schema.internshipApplications.userId, user.id)),
      db
        .select()
        .from(schema.mockInterviews)
        .where(eq(schema.mockInterviews.userId, user.id)),
      db
        .select()
        .from(schema.codeSubmissions)
        .where(eq(schema.codeSubmissions.userId, user.id)),
    ]);

    const exportBundle = {
      exportedAt: new Date().toISOString(),
      platform: "QbitX",
      formatVersion: "1.0",
      account: userRows[0] || {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      profiles: {
        student: studentProfiles[0] || null,
        mentor: mentorProfiles[0] || null,
        resume: resumeProfiles[0] || null,
      },
      learning: {
        enrollments,
        lessonProgress,
        workspaceNotes,
        workspaceBookmarks,
        codeSubmissions,
      },
      credentialsAndPortfolio: {
        certificates,
        portfolioItems,
      },
      career: {
        careerGoals,
        skillAssessments,
        internshipApplications,
        mockInterviews,
      },
      billing: {
        invoices: billingInvoices,
      },
      support: {
        tickets: supportTickets,
      },
    };

    const jsonString = JSON.stringify(exportBundle, null, 2);
    const safeFilename = `qbitx-data-export-${user.id.replace(/[^a-zA-Z0-9_-]/g, "")}.json`;

    const response = new NextResponse(jsonString, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-store",
      },
    });

    return attachRateLimitHeaders(response, state);
  } catch (error: unknown) {
    return handleApiError(error, "/api/student/account/export");
  }
}
