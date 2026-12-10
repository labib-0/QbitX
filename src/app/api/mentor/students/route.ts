import { NextResponse } from "next/server";
import { requireMentor } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    await requireMentor();

    const students = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        image: schema.users.image,
        status: schema.users.status,
        createdAt: schema.users.createdAt,
        university: schema.studentProfiles.university,
        department: schema.studentProfiles.department,
        track: schema.studentProfiles.track,
        xp: schema.studentProfiles.xp,
        level: schema.studentProfiles.level,
      })
      .from(schema.users)
      .leftJoin(schema.studentProfiles, eq(schema.users.id, schema.studentProfiles.userId))
      .where(eq(schema.users.role, "student"))
      .orderBy(desc(schema.users.createdAt));

    const allEnrollments = await db.select().from(schema.enrollments);
    const allAttempts = await db.select().from(schema.assessmentAttempts);

    const enriched = students.map(
      (s: {
        id: string;
        name: string;
        email: string;
        image: string | null;
        status: string;
        createdAt: Date;
        university: string | null;
        department: string | null;
        track: string | null;
        xp: number | null;
        level: number | null;
      }) => {
        const enrs = allEnrollments.filter(
          (e: typeof schema.enrollments.$inferSelect) => e.userId === s.id
        );
        const atts = allAttempts.filter(
          (a: typeof schema.assessmentAttempts.$inferSelect) => a.userId === s.id
        );
        const avgProgress =
          enrs.length > 0
            ? Math.round(
                enrs.reduce(
                  (acc: number, cur: typeof schema.enrollments.$inferSelect) =>
                    acc + (cur.progressPercent || 0),
                  0
                ) / enrs.length
              )
            : 0;
        const avgScore =
          atts.length > 0
            ? Math.round(
                atts.reduce(
                  (acc: number, cur: typeof schema.assessmentAttempts.$inferSelect) =>
                    acc + (cur.score || 0),
                  0
                ) / atts.length
              )
            : null;

      return {
        ...s,
        university: s.university || "QbitX Partner University",
        track: s.track || "Full-Stack & AI Engineering",
        enrolledCourses: enrs.length,
        avgProgress,
        avgQuizScore: avgScore,
        riskStatus: avgProgress < 45 ? "at_risk" : avgProgress < 75 ? "watch" : "thriving",
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (error) {
    return handleApiError(error, "/api/mentor/students");
  }
}
