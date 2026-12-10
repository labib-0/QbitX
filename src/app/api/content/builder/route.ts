import { NextRequest, NextResponse } from "next/server";
import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/server/db";
import { requireMentor } from "@/server/auth/session";
import { requireCourseOwnership } from "@/server/auth/course-ownership";
import { handleApiError } from "@/server/http/api-error";

const builderSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_course"),
    title: z.string().min(3).max(180),
    description: z.string().max(1500).optional(),
    category: z.string().max(100).default("Computer Science"),
    difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
  }),
  z.object({
    action: z.literal("save_module_lesson"),
    courseId: z.string().min(1),
    moduleTitle: z.string().min(2).max(160).optional(),
    lessonTitle: z.string().min(2).max(160),
    lessonType: z.enum(["video", "reading", "coding_lab", "quiz"]).default("reading"),
    contentMarkdown: z.string().max(10000).optional(),
  }),
  z.object({
    action: z.literal("validate_publishing"),
    courseId: z.string().min(1),
  }),
  z.object({
    action: z.literal("publish_course"),
    courseId: z.string().min(1),
    publish: z.boolean().default(true),
  }),
]);

async function computeCourseValidation(course: typeof schema.courses.$inferSelect) {
  const mods = await db
    .select()
    .from(schema.modules)
    .where(eq(schema.modules.courseId, course.id));
  const less = await db
    .select()
    .from(schema.lessons)
    .where(eq(schema.lessons.courseId, course.id));
  const asms = await db
    .select()
    .from(schema.assessments)
    .where(eq(schema.assessments.courseId, course.id));

  const asmIds = asms.map((a: typeof schema.assessments.$inferSelect) => a.id);
  const questions =
    asmIds.length > 0
      ? await db
          .select({ assessmentId: schema.assessmentQuestions.assessmentId })
          .from(schema.assessmentQuestions)
          .where(inArray(schema.assessmentQuestions.assessmentId, asmIds))
      : [];

  const issues: Array<{
    id: string;
    severity: "error" | "warning";
    message: string;
    fixActionHint?: string;
  }> = [];

  if (!course.title || course.title.trim().length < 3 || !course.description || course.description.trim().length < 10) {
    issues.push({
      id: "err-metadata",
      severity: "error",
      message: "Course title (>= 3 chars) and description (>= 10 chars) are required before publishing.",
      fixActionHint: "Edit Course Overview metadata.",
    });
  }

  if (mods.length === 0) {
    issues.push({
      id: "err-modules",
      severity: "error",
      message: "Course must contain at least 1 curriculum module.",
      fixActionHint: "Click '+ Module' in the curriculum tree.",
    });
  }

  if (less.length === 0) {
    issues.push({
      id: "err-lessons",
      severity: "error",
      message: "Course must contain at least 1 lesson.",
      fixActionHint: "Add a lesson inside any module.",
    });
  } else {
    const emptyLessons = less.filter(
      (l: typeof schema.lessons.$inferSelect) =>
        (!l.contentMarkdown || l.contentMarkdown.trim().length < 5) &&
        !l.youtubeVideoId &&
        (l.testCases?.length ?? 0) === 0
    );
    if (emptyLessons.length > 0) {
      issues.push({
        id: "err-lesson-content",
        severity: "error",
        message: `${emptyLessons.length} lesson(s) have empty markdown, video, and coding content (${emptyLessons[0].title}).`,
        fixActionHint: "Open each lesson in the editor and add markdown, video ID, or test cases.",
      });
    }
  }

  if (asms.length === 0) {
    issues.push({
      id: "warn-assessment",
      severity: "warning",
      message: "No quiz or assignment assessment attached yet. Adding a graded check increases completion confidence.",
      fixActionHint: "Use 'Add Quiz' or 'Add Assignment' on a lesson.",
    });
  } else {
    const questionCounts = new Map<string, number>();
    for (const q of questions) {
      questionCounts.set(q.assessmentId, (questionCounts.get(q.assessmentId) ?? 0) + 1);
    }
    const emptyQuizzes = asms.filter(
      (a: typeof schema.assessments.$inferSelect) =>
        a.assessmentType === "quiz" && (questionCounts.get(a.id) ?? 0) === 0
    );
    if (emptyQuizzes.length > 0) {
      issues.push({
        id: "err-quiz-questions",
        severity: "error",
        message: `Quiz "${emptyQuizzes[0].title}" has 0 questions.`,
        fixActionHint: "Open Visual Quiz Builder and add at least 1 valid question.",
      });
    }
  }

  const errorsCount = issues.filter((i) => i.severity === "error").length;
  const warningsCount = issues.filter((i) => i.severity === "warning").length;

  const checks = [
    {
      label: "Course Metadata & Outcomes",
      passed: !issues.some((i) => i.id === "err-metadata"),
    },
    { label: "Minimum 1 Curriculum Module", passed: mods.length >= 1 },
    {
      label: "Lessons With Content (>= 1)",
      passed: less.length >= 1 && !issues.some((i) => i.id === "err-lesson-content"),
    },
    {
      label: "Valid Assessment Gate",
      passed: asms.length >= 1 && !issues.some((i) => i.id === "err-quiz-questions"),
    },
  ];

  const readinessScore = Math.round((checks.filter((c) => c.passed).length / checks.length) * 100);
  const warnings = issues.map((i) => i.message);
  const canPublish = errorsCount === 0;

  return {
    courseId: course.id,
    courseTitle: course.title,
    isPublished: course.isPublished,
    canPublish,
    errorsCount,
    warningsCount,
    issues,
    readyToPublish: canPublish,
    readinessScore,
    checks,
    warnings,
  };
}

export async function POST(request: NextRequest) {
  try {
    const mentorCtx = await requireMentor();
    const body = await request.json();
    const validated = builderSchema.parse(body);
    const now = new Date();

    if (validated.action === "create_course") {
      const slugBase = validated.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 48);
      const uniqueSuffix = Date.now().toString(36);
      const courseId = `crs-${uniqueSuffix}`;
      const modId = `mod-${uniqueSuffix}-1`;
      const lessonId = `les-${uniqueSuffix}-1`;

      const [course] = await db
        .insert(schema.courses)
        .values({
          id: courseId,
          slug: `${slugBase || "course"}-${uniqueSuffix}`,
          title: validated.title.trim(),
          description:
            validated.description?.trim() ||
            `Instructor-designed ${validated.category} course authored by ${mentorCtx.user.name}.`,
          category: validated.category,
          difficulty: validated.difficulty,
          instructorId: mentorCtx.user.id,
          instructorName: mentorCtx.user.name,
          durationHours: 12,
          learningOutcomes: [
            `Build production ${validated.category} deliverables`,
            "Verify mastery via automated assessments",
          ],
          isPublished: false,
          status: "draft",
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const [mod] = await db
        .insert(schema.modules)
        .values({
          id: modId,
          courseId: course.id,
          title: "Module 1: Core Foundations",
          description: "Initial curriculum unit ready for authoring.",
          orderIndex: 1,
          isPublished: true,
        })
        .returning();

      const [lesson] = await db
        .insert(schema.lessons)
        .values({
          id: lessonId,
          moduleId: mod.id,
          courseId: course.id,
          title: "Lesson 1.1: Course Architecture Overview",
          lessonType: "reading",
          contentMarkdown: `# ${course.title}\n\nWelcome! Use the Course Builder Studio to add interactive labs, quizzes, and resources.`,
          durationMinutes: 15,
          orderIndex: 1,
          isPublished: true,
        })
        .returning();

      await db.insert(schema.auditLogs).values({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actorId: mentorCtx.user.id,
        actorName: mentorCtx.user.name,
        actorRole: mentorCtx.user.role,
        actionType: "COURSE_DRAFT_CREATED",
        action: "COURSE_DRAFT_CREATED",
        targetId: course.id,
        targetType: "course",
        details: `${mentorCtx.user.name} created draft course '${course.title}'`,
        createdAt: now,
      });

      return NextResponse.json({
        success: true,
        data: { course, modules: [mod], lessons: [lesson] },
      });
    }

    if (validated.action === "save_module_lesson") {
      const ownedCourse = await requireCourseOwnership(validated.courseId, mentorCtx.user);

      const existingModules = await db
        .select()
        .from(schema.modules)
        .where(eq(schema.modules.courseId, ownedCourse.id))
        .orderBy(asc(schema.modules.orderIndex));

      let targetModule = existingModules[0];
      if (!targetModule) {
        const [newMod] = await db
          .insert(schema.modules)
          .values({
            id: `mod-${Date.now()}`,
            courseId: ownedCourse.id,
            title: validated.moduleTitle || "Module 1: Core Unit",
            orderIndex: 1,
            isPublished: true,
          })
          .returning();
        targetModule = newMod;
      }

      const existingLessons = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.moduleId, targetModule.id));

      const [lesson] = await db
        .insert(schema.lessons)
        .values({
          id: `les-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          moduleId: targetModule.id,
          courseId: ownedCourse.id,
          title: validated.lessonTitle.trim(),
          lessonType: validated.lessonType,
          contentMarkdown:
            validated.contentMarkdown ||
            `# ${validated.lessonTitle}\n\nContent authored via Course Builder Studio.`,
          durationMinutes: 20,
          orderIndex: existingLessons.length + 1,
          isPublished: true,
        })
        .returning();

      return NextResponse.json({ success: true, data: lesson }, { status: 201 });
    }

    if (validated.action === "publish_course") {
      const ownedCourse = await requireCourseOwnership(validated.courseId, mentorCtx.user);
      const validation = await computeCourseValidation(ownedCourse);

      if (validated.publish && !validation.canPublish) {
        return NextResponse.json(
          {
            success: false,
            error: "Course failed pre-publish validation checks.",
            data: validation,
          },
          { status: 400 }
        );
      }

      const [updatedCourse] = await db
        .update(schema.courses)
        .set({
          isPublished: validated.publish,
          status: validated.publish ? "published" : "draft",
          updatedAt: now,
        })
        .where(eq(schema.courses.id, ownedCourse.id))
        .returning();

      await db.insert(schema.auditLogs).values({
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actorId: mentorCtx.user.id,
        actorName: mentorCtx.user.name,
        actorRole: mentorCtx.user.role,
        actionType: validated.publish ? "COURSE_PUBLISHED" : "COURSE_UNPUBLISHED",
        action: validated.publish ? "COURSE_PUBLISHED" : "COURSE_UNPUBLISHED",
        targetId: updatedCourse.id,
        targetType: "course",
        details: `${mentorCtx.user.name} ${validated.publish ? "published" : "unpublished"} course '${updatedCourse.title}'`,
        createdAt: now,
      });

      return NextResponse.json({
        success: true,
        data: {
          course: updatedCourse,
          validation: {
            ...validation,
            isPublished: updatedCourse.isPublished,
          },
        },
      });
    }

    // validate_publishing
    const ownedCourse = await requireCourseOwnership(validated.courseId, mentorCtx.user);
    const validation = await computeCourseValidation(ownedCourse);

    return NextResponse.json({
      success: true,
      data: validation,
    });
  } catch (error) {
    return handleApiError(error, "/api/content/builder");
  }
}
