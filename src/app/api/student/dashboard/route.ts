import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { eq, desc, and, asc, inArray, or } from "drizzle-orm";
import { handleApiError } from "@/server/http/api-error";

export async function GET() {
  try {
    const { user } = await requireUser();

    const [
      profiles,
      userEnrollments,
      completedLessons,
      userProjects,
      unreadNotifications,
      recentAnnouncements,
      upcomingOfficeHours,
      issuedCerts,
      githubConns,
      careerGoals,
      skillAssessments,
      internships,
    ] = await Promise.all([
      db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, user.id)),
      db
        .select({
          enrollmentId: schema.enrollments.id,
          courseId: schema.courses.id,
          courseTitle: schema.courses.title,
          courseSlug: schema.courses.slug,
          category: schema.courses.category,
          difficulty: schema.courses.difficulty,
          thumbnailUrl: schema.courses.thumbnailUrl,
          instructorName: schema.courses.instructorName,
          progressPercent: schema.enrollments.progressPercent,
          status: schema.enrollments.status,
          enrolledAt: schema.enrollments.enrolledAt,
        })
        .from(schema.enrollments)
        .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
        .where(eq(schema.enrollments.userId, user.id))
        .orderBy(desc(schema.enrollments.enrolledAt)),
      db
        .select()
        .from(schema.lessonProgress)
        .where(
          and(
            eq(schema.lessonProgress.userId, user.id),
            eq(schema.lessonProgress.isCompleted, true)
          )
        ),
      db
        .select({
          enrollmentId: schema.projectEnrollments.id,
          projectId: schema.projects.id,
          projectTitle: schema.projects.title,
          projectSlug: schema.projects.slug,
          difficulty: schema.projects.difficulty,
          status: schema.projectEnrollments.status,
          currentMilestone: schema.projectEnrollments.currentMilestone,
          startedAt: schema.projectEnrollments.startedAt,
        })
        .from(schema.projectEnrollments)
        .innerJoin(schema.projects, eq(schema.projectEnrollments.projectId, schema.projects.id))
        .where(eq(schema.projectEnrollments.userId, user.id))
        .orderBy(desc(schema.projectEnrollments.startedAt)),
      db
        .select()
        .from(schema.notifications)
        .where(
          and(
            eq(schema.notifications.userId, user.id),
            eq(schema.notifications.isRead, false)
          )
        )
        .orderBy(desc(schema.notifications.createdAt))
        .limit(8),
      db
        .select()
        .from(schema.announcements)
        .where(inArray(schema.announcements.audience, ["all", "students", "cohort"]))
        .orderBy(desc(schema.announcements.isPinned), desc(schema.announcements.createdAt))
        .limit(6),
      db
        .select()
        .from(schema.officeHourSessions)
        .where(
          or(
            eq(schema.officeHourSessions.status, "available"),
            eq(schema.officeHourSessions.bookedByStudentId, user.id)
          )
        )
        .orderBy(asc(schema.officeHourSessions.startTime))
        .limit(6),
      db
        .select()
        .from(schema.certificates)
        .where(
          and(
            eq(schema.certificates.studentId, user.id),
            eq(schema.certificates.status, "issued")
          )
        ),
      db
        .select()
        .from(schema.githubConnections)
        .where(eq(schema.githubConnections.userId, user.id))
        .limit(1),
      db.select().from(schema.careerGoals).where(eq(schema.careerGoals.userId, user.id)),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, user.id)),
      db.select().from(schema.internshipApplications).where(eq(schema.internshipApplications.userId, user.id)),
    ]);

    const profile = profiles[0] || null;
    const totalEnrolled = userEnrollments.length;
    const completedCoursesCount = userEnrollments.filter(
      (e: { status: string }) => e.status === "completed"
    ).length;
    const avgProgress =
      totalEnrolled > 0
        ? Math.round(
            userEnrollments.reduce(
              (acc: number, curr: { progressPercent: number }) =>
                acc + (curr.progressPercent || 0),
              0
            ) / totalEnrolled
          )
        : 0;

    const computedXp = Math.max(
      profile?.xp || 0,
      completedLessons.length * 50 + completedCoursesCount * 500
    );

    const stats = {
      enrolledCoursesCount: totalEnrolled,
      completedCoursesCount,
      completedLessonsCount: completedLessons.length,
      averageProgressPercent: avgProgress,
      activeProjectsCount: userProjects.length,
      certificatesCount: issuedCerts.length,
      level: profile?.level || Math.floor(completedLessons.length / 5) + 1,
      xp: computedXp,
    };

    const avgSkill =
      skillAssessments.length > 0
        ? Math.round(
            skillAssessments.reduce(
              (s: number, k: typeof schema.skillAssessments.$inferSelect) => s + k.score,
              0
            ) / skillAssessments.length
          )
        : 0;
    const completedGoals = careerGoals.filter(
      (g: typeof schema.careerGoals.$inferSelect) => g.status === "completed"
    ).length;
    const goalProgress = careerGoals.length > 0 ? Math.round((completedGoals / careerGoals.length) * 100) : 0;

    return NextResponse.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          image: user.image,
        },
        profile,
        stats,
        activeCourses: userEnrollments,
        recentCourse: userEnrollments[0] || null,
        activeProjects: userProjects,
        unreadNotifications,
        announcements: recentAnnouncements,
        upcomingEvents: upcomingOfficeHours,
        githubConnection: githubConns[0] || null,
        careerSummary: {
          readinessScore: Math.min(100, Math.round(avgSkill * 0.5 + goalProgress * 0.5)),
          goalsCount: careerGoals.length,
          completedGoalsCount: completedGoals,
          skillsCount: skillAssessments.length,
          internshipsCount: internships.length,
        },
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/student/dashboard");
  }
}
