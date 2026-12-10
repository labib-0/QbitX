import { NextRequest, NextResponse } from "next/server";
import { requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const certificateActionSchema = z.object({
  action: z.enum(["approve", "revoke", "issue"]).default("approve"),
  certificateId: z.string().optional(),
  studentId: z.string().optional(),
  courseId: z.string().optional(),
  title: z.string().min(3).max(200).optional(),
  category: z.string().max(100).optional(),
  grade: z.string().max(80).optional(),
  skillsVerified: z.array(z.string()).optional(),
});

function generateVerificationCode(): string {
  const yr = new Date().getFullYear();
  const rnd = Math.floor(10000 + Math.random() * 89999);
  const tag = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `QBX-${yr}-${rnd}-${tag}`;
}

export async function GET() {
  try {
    await requireMentor();

    const certs = await db
      .select()
      .from(schema.certificates)
      .orderBy(desc(schema.certificates.createdAt));

    // Also inspect completed enrollments to surface eligible learners not yet certified
    const completedEnrollments = await db
      .select({
        enrollmentId: schema.enrollments.id,
        userId: schema.users.id,
        studentName: schema.users.name,
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
        progressPercent: schema.enrollments.progressPercent,
      })
      .from(schema.enrollments)
      .innerJoin(schema.users, eq(schema.enrollments.userId, schema.users.id))
      .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
      .where(gte(schema.enrollments.progressPercent, 100));

    const existingKeys = new Set(
      certs.map((c: typeof schema.certificates.$inferSelect) => `${c.studentId}::${c.courseId || ""}`)
    );
    const eligibleCompletions = completedEnrollments.filter(
      (e: { userId: string; courseId: string }) => !existingKeys.has(`${e.userId}::${e.courseId}`)
    );

    return NextResponse.json({
      success: true,
      data: {
        certificates: certs,
        eligibleCompletions,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/mentor/certificates");
  }
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = certificateActionSchema.parse(body);

    const now = new Date();

    if (validated.action === "approve" || validated.action === "revoke") {
      if (!validated.certificateId) {
        return NextResponse.json({ success: false, error: "certificateId is required" }, { status: 400 });
      }

      const existing = await db
        .select()
        .from(schema.certificates)
        .where(eq(schema.certificates.id, validated.certificateId))
        .limit(1);

      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: "Certificate not found" }, { status: 404 });
      }

      const cert = existing[0];
      const nextStatus = validated.action === "approve" ? "issued" : "revoked";

      const [updated] = await db
        .update(schema.certificates)
        .set({
          status: nextStatus,
          issuerId: mentorCtx.user.id,
          issuerName: mentorCtx.user.name,
          issuedAt: nextStatus === "issued" ? cert.issuedAt || now : cert.issuedAt,
        })
        .where(eq(schema.certificates.id, cert.id))
        .returning();

      if (nextStatus === "issued") {
        await db.insert(schema.notifications).values({
          id: `notif-cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: cert.studentId,
          title: "Verified Certificate Issued!",
          message: `Your certificate '${cert.title}' (${cert.verificationCode}) is now active on /verify-certificate.`,
          type: "success",
          linkUrl: `/verify-certificate?id=${cert.verificationCode}`,
          isRead: false,
        });
      }

      await db.insert(schema.auditLogs).values({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actorId: mentorCtx.user.id,
        actorName: mentorCtx.user.name,
        actorRole: mentorCtx.user.role,
        actionType: `CERTIFICATE_${nextStatus.toUpperCase()}`,
        action: `CERTIFICATE_${nextStatus.toUpperCase()}`,
        targetId: updated.id,
        targetType: "certificate",
        details: `${mentorCtx.user.name} set certificate ${updated.verificationCode} to ${nextStatus}`,
        createdAt: now,
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // Issue a brand new verifiable certificate
    if (!validated.studentId || !validated.title) {
      return NextResponse.json(
        { success: false, error: "studentId and title are required to issue a certificate" },
        { status: 400 }
      );
    }

    const studentRows = await db
      .select({ id: schema.users.id, name: schema.users.name })
      .from(schema.users)
      .where(eq(schema.users.id, validated.studentId))
      .limit(1);

    if (studentRows.length === 0) {
      return NextResponse.json({ success: false, error: "Student not found" }, { status: 404 });
    }

    const code = generateVerificationCode();
    const [created] = await db
      .insert(schema.certificates)
      .values({
        id: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        verificationCode: code,
        studentId: studentRows[0].id,
        studentName: studentRows[0].name,
        courseId: validated.courseId || null,
        title: validated.title.trim(),
        category: validated.category || "Course & Project Mastery",
        grade: validated.grade || "Distinction (95%)",
        skillsVerified: validated.skillsVerified || ["TypeScript", "System Design"],
        issuerId: mentorCtx.user.id,
        issuerName: mentorCtx.user.name,
        status: "issued",
        issuedAt: now,
      })
      .returning();

    await db.insert(schema.notifications).values({
      id: `notif-cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: studentRows[0].id,
      title: `Certificate Issued: ${created.title}`,
      message: `Mentor ${mentorCtx.user.name} issued credential ${created.verificationCode}. View or share it from your profile.`,
      type: "success",
      linkUrl: `/verify-certificate?id=${created.verificationCode}`,
      isRead: false,
    });

    await db.insert(schema.auditLogs).values({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorId: mentorCtx.user.id,
      actorName: mentorCtx.user.name,
      actorRole: mentorCtx.user.role,
      actionType: "CERTIFICATE_ISSUED",
      action: "CERTIFICATE_ISSUED",
      targetId: created.id,
      targetType: "certificate",
      details: `Issued verifiable credential ${created.verificationCode} to ${studentRows[0].name}`,
      createdAt: now,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/mentor/certificates");
  }
}
