import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq, and, or, gte, desc } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    const { user } = await requireUser();

    // 1. Persisted issued certificates from PostgreSQL
    const dbCerts = await db
      .select()
      .from(schema.certificates)
      .where(
        and(
          eq(schema.certificates.studentId, user.id),
          eq(schema.certificates.status, "issued")
        )
      )
      .orderBy(desc(schema.certificates.issuedAt));

    const seenCourseIds = new Set(
      dbCerts.map((c: typeof schema.certificates.$inferSelect) => c.courseId).filter(Boolean)
    );

    const formattedDbCerts = dbCerts.map((c: typeof schema.certificates.$inferSelect) => {
      const issuedDate = c.issuedAt
        ? new Date(c.issuedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : new Date(c.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

      return {
        id: c.id,
        credentialId: c.verificationCode,
        title: c.title,
        courseTitle: c.title,
        issuer: "QbitX Engineering Academy",
        instructor: c.issuerName || "Faculty Instructor",
        studentName: c.studentName || user.name,
        grade: c.grade,
        date: issuedDate,
        status: "Verified",
        skills: Array.isArray(c.skillsVerified) ? c.skillsVerified : [],
        shareUrl: `/verify-certificate?id=${encodeURIComponent(c.verificationCode)}`,
      };
    });

    // 2. Also include any newly completed course enrollments not yet materialized as certificates
    const completedEnrollments = await db
      .select({
        enrollmentId: schema.enrollments.id,
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
        category: schema.courses.category,
        difficulty: schema.courses.difficulty,
        instructorName: schema.courses.instructorName,
        learningOutcomes: schema.courses.learningOutcomes,
        completedAt: schema.enrollments.completedAt,
        enrolledAt: schema.enrollments.enrolledAt,
      })
      .from(schema.enrollments)
      .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
      .where(
        and(
          eq(schema.enrollments.userId, user.id),
          or(
            eq(schema.enrollments.status, "completed"),
            gte(schema.enrollments.progressPercent, 100)
          )
        )
      );

    for (const enr of completedEnrollments) {
      if (seenCourseIds.has(enr.courseId)) continue;
      const credId = `QBITX-${enr.courseId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()}-${user.id.replace(/[^a-zA-Z0-9]/g, "").substring(0, 8).toUpperCase()}`;

      // Materialize idempotently so /verify-certificate can validate it!
      await db
        .insert(schema.certificates)
        .values({
          id: `cert-auto-${enr.enrollmentId}`,
          verificationCode: credId,
          studentId: user.id,
          studentName: user.name,
          courseId: enr.courseId,
          title: `${enr.courseTitle} Certificate of Completion`,
          category: enr.category,
          grade: "Verified Completion (100%)",
          skillsVerified:
            Array.isArray(enr.learningOutcomes) && enr.learningOutcomes.length > 0
              ? enr.learningOutcomes
              : [enr.category, enr.difficulty],
          issuerName: enr.instructorName || "QbitX Faculty",
          status: "issued",
          issuedAt: enr.completedAt || new Date(),
        })
        .onConflictDoNothing();

      const issuedDate = enr.completedAt
        ? new Date(enr.completedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : new Date(enr.enrolledAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

      formattedDbCerts.push({
        id: `cert-auto-${enr.enrollmentId}`,
        credentialId: credId,
        title: `${enr.courseTitle} Certificate of Completion`,
        courseTitle: enr.courseTitle,
        issuer: "QbitX Engineering Academy",
        instructor: enr.instructorName || "Faculty Instructor",
        studentName: user.name,
        grade: "Verified Completion (100%)",
        date: issuedDate,
        status: "Verified",
        skills:
          Array.isArray(enr.learningOutcomes) && enr.learningOutcomes.length > 0
            ? enr.learningOutcomes
            : [enr.category, enr.difficulty],
        shareUrl: `/verify-certificate?id=${encodeURIComponent(credId)}`,
      });
    }

    return NextResponse.json({
      success: true,
      count: formattedDbCerts.length,
      data: formattedDbCerts,
    });
  } catch (error) {
    return handleApiError(error, "/api/student/certificates");
  }
}
