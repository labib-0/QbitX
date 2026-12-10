import { db, schema } from "@/server/db";
import { and, desc, eq } from "drizzle-orm";

const VERIFICATION_RANK: Record<string, number> = {
  self_assessed: 1,
  quiz_verified: 2,
  project_verified: 3,
  mentor_endorsed: 4,
};

function upgradeStatus(current: string | null | undefined, candidate: string): string {
  const curRank = VERIFICATION_RANK[current || "self_assessed"] || 1;
  const candRank = VERIFICATION_RANK[candidate] || 1;
  return candRank > curRank ? candidate : current || candidate;
}

export async function syncCourseLessonReadiness(params: {
  userId: string;
  courseId: string;
  lessonId: string;
  isCourseFinished: boolean;
}) {
  try {
    const [courseRows, existingSkills, goals] = await Promise.all([
      db.select().from(schema.courses).where(eq(schema.courses.id, params.courseId)).limit(1),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, params.userId)),
      db.select().from(schema.careerGoals).where(eq(schema.careerGoals.userId, params.userId)),
    ]);

    const course = courseRows[0];
    if (!course) return;

    const categoryLower = course.category.toLowerCase();
    const titleTokens = course.title.toLowerCase().split(/\s+/).filter((t) => t.length > 3);

    for (const sk of existingSkills) {
      const skLower = sk.skillName.toLowerCase();
      const catLower = sk.category.toLowerCase();
      const isRelevant =
        catLower.includes(categoryLower) ||
        categoryLower.includes(catLower) ||
        titleTokens.some((tok) => skLower.includes(tok));

      if (isRelevant) {
        const increment = params.isCourseFinished ? 8 : 3;
        const nextScore = Math.min(sk.targetScore || 95, Math.max(sk.score, sk.score + increment));
        const nextStatus = params.isCourseFinished
          ? upgradeStatus(sk.verificationStatus, "quiz_verified")
          : sk.verificationStatus || "self_assessed";

        await db
          .update(schema.skillAssessments)
          .set({
            score: nextScore,
            verificationStatus: nextStatus,
            verifiedSource: params.isCourseFinished
              ? `Completed Course: ${course.title}`
              : sk.verifiedSource || `Active Course: ${course.title}`,
            evidenceSummary: params.isCourseFinished
              ? `Completed 100% of ${course.title}`
              : sk.evidenceSummary,
            lastVerifiedAt: params.isCourseFinished ? new Date() : sk.lastVerifiedAt,
            updatedAt: new Date(),
          })
          .where(eq(schema.skillAssessments.id, sk.id));
      }
    }

    if (params.isCourseFinished) {
      const curriculumGoal = goals.find(
        (g) =>
          g.status !== "completed" &&
          (g.category.toLowerCase().includes("curriculum") || g.milestoneTitle.toLowerCase().includes("curriculum"))
      );
      if (curriculumGoal) {
        await db
          .update(schema.careerGoals)
          .set({ status: "completed", progressPercent: 100, updatedAt: new Date() })
          .where(eq(schema.careerGoals.id, curriculumGoal.id));
      }
    }
  } catch (err) {
    console.warn("[readiness-sync] Non-fatal lesson sync warning:", err);
  }
}

export async function syncAssessmentReadiness(params: {
  userId: string;
  assessmentId: string;
  courseId?: string | null;
  score: number;
}) {
  try {
    const courseRows = params.courseId
      ? await db.select().from(schema.courses).where(eq(schema.courses.id, params.courseId)).limit(1)
      : [];
    const course = courseRows[0];
    const existingSkills = await db
      .select()
      .from(schema.skillAssessments)
      .where(eq(schema.skillAssessments.userId, params.userId));

    const matchKey = `${course?.title || ""} ${course?.category || ""}`.toLowerCase();
    let updatedAny = false;

    for (const sk of existingSkills) {
      const tokens = sk.skillName.toLowerCase().split(/[\s&,/]+/).filter((t) => t.length > 2);
      const matches = tokens.some((tok) => matchKey.includes(tok)) || matchKey.includes(sk.category.toLowerCase());

      if (matches) {
        updatedAny = true;
        const nextScore = Math.max(sk.score, Math.min(96, Math.round(params.score)));
        await db
          .update(schema.skillAssessments)
          .set({
            score: nextScore,
            verificationStatus: upgradeStatus(sk.verificationStatus, "quiz_verified"),
            verifiedSource: `Assessment Passed (${params.score}%)`,
            evidenceSummary: `Scored ${params.score}% in ${course?.title || "QbitX Technical Assessment"}`,
            lastVerifiedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(schema.skillAssessments.id, sk.id));
      }
    }

    if (!updatedAny && course) {
      await db.insert(schema.skillAssessments).values({
        id: `sk-quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        skillName: course.category,
        category: course.category,
        score: Math.min(96, Math.round(params.score)),
        targetScore: 90,
        verificationStatus: "quiz_verified",
        verifiedSource: `Assessment Passed (${params.score}%)`,
        evidenceSummary: `Scored ${params.score}% on ${course.title} assessment`,
        lastVerifiedAt: new Date(),
      });
    }
  } catch (err) {
    console.warn("[readiness-sync] Non-fatal assessment sync warning:", err);
  }
}

export async function syncProjectApprovalReadiness(params: {
  userId: string;
  projectId: string;
  reviewerName: string;
  score: number;
}) {
  try {
    const [projRows, subs, existingPortfolio, existingSkills, goals] = await Promise.all([
      db.select().from(schema.projects).where(eq(schema.projects.id, params.projectId)).limit(1),
      db
        .select()
        .from(schema.projectSubmissions)
        .where(
          and(
            eq(schema.projectSubmissions.userId, params.userId),
            eq(schema.projectSubmissions.projectId, params.projectId)
          )
        )
        .orderBy(desc(schema.projectSubmissions.submittedAt))
        .limit(1),
      db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, params.userId)),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, params.userId)),
      db.select().from(schema.careerGoals).where(eq(schema.careerGoals.userId, params.userId)),
    ]);

    const project = projRows[0];
    if (!project) return;

    const latestSub = subs[0];

    // 1. Auto-promote approved capstone project into verified portfolio items (idempotent)
    const alreadyInPortfolio = existingPortfolio.find(
      (item) =>
        item.title.toLowerCase() === project.title.toLowerCase() ||
        (latestSub?.githubRepoUrl && item.githubUrl === latestSub.githubRepoUrl)
    );

    if (!alreadyInPortfolio) {
      await db.insert(schema.portfolioItems).values({
        id: `port-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        title: project.title,
        description: `${project.description} (Mentor-Verified Capstone • Score ${params.score}/100 by ${params.reviewerName})`,
        techStack: project.technologies || [],
        githubUrl: latestSub?.githubRepoUrl || project.starterRepoUrl || null,
        projectUrl: latestSub?.liveDemoUrl || null,
        featured: true,
      });
    } else {
      await db
        .update(schema.portfolioItems)
        .set({
          featured: true,
          githubUrl: latestSub?.githubRepoUrl || alreadyInPortfolio.githubUrl,
          projectUrl: latestSub?.liveDemoUrl || alreadyInPortfolio.projectUrl,
        })
        .where(eq(schema.portfolioItems.id, alreadyInPortfolio.id));
    }

    // 2. Upgrade matching skills to project_verified (or mentor_endorsed if score >= 90)
    const techTokens = (project.technologies || []).map((t) => t.toLowerCase());
    const targetVerification = params.score >= 90 ? "mentor_endorsed" : "project_verified";
    let matchedCount = 0;

    for (const sk of existingSkills) {
      const skLower = sk.skillName.toLowerCase();
      if (techTokens.some((tech) => skLower.includes(tech) || tech.includes(skLower))) {
        matchedCount += 1;
        await db
          .update(schema.skillAssessments)
          .set({
            score: Math.max(sk.score, Math.min(98, params.score)),
            verificationStatus: upgradeStatus(sk.verificationStatus, targetVerification),
            endorsedBy: params.reviewerName,
            verifiedSource: `Capstone Approved (${params.score}/100)`,
            evidenceSummary: `Verified on project "${project.title}" (Score ${params.score}/100)`,
            lastVerifiedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(schema.skillAssessments.id, sk.id));
      }
    }

    // Ensure at least primary technology becomes verified if no skill matched by substring
    if (matchedCount === 0 && project.technologies && project.technologies.length > 0) {
      await db.insert(schema.skillAssessments).values({
        id: `sk-prj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        skillName: project.technologies[0],
        category: "Engineering",
        score: Math.min(98, Math.max(82, params.score)),
        targetScore: 95,
        endorsedBy: params.reviewerName,
        verificationStatus: targetVerification,
        verifiedSource: `Capstone Approved (${params.score}/100)`,
        evidenceSummary: `Verified on project "${project.title}" (Score ${params.score}/100)`,
        lastVerifiedAt: new Date(),
      });
    }

    // 3. Complete capstone career goal milestone if open
    const capstoneGoal = goals.find(
      (g) =>
        g.status !== "completed" &&
        (g.category.toLowerCase().includes("capstone") ||
          g.milestoneTitle.toLowerCase().includes("capstone") ||
          g.milestoneTitle.toLowerCase().includes("project"))
    );
    if (capstoneGoal) {
      await db
        .update(schema.careerGoals)
        .set({ status: "completed", progressPercent: 100, updatedAt: new Date() })
        .where(eq(schema.careerGoals.id, capstoneGoal.id));
    }
  } catch (err) {
    console.warn("[readiness-sync] Non-fatal project approval sync warning:", err);
  }
}
