import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { computeStudentJourneySnapshot } from "@/server/career/roadmap-engine";
import { estimateTokens } from "@/lib/ai/optimization/token-estimator";

export interface LearnerSessionMemoryItem {
  id: string;
  conversationId: string;
  conversationTitle: string;
  summaryText: string;
  condensedTurnsCount: number;
  tokenEstimate: number;
  updatedAt: string;
}

export interface LearnerMemorySnapshot {
  memoryActive: boolean;
  isColdStart: boolean;
  sessionMemories: LearnerSessionMemoryItem[];
  totalRememberedTurns: number;
  learnerContext: {
    userRole: string;
    targetRoleTitle: string | null;
    readinessScore: number | null;
    onboardingCompleted: boolean;
    activeCourses: Array<{
      courseId: string;
      title: string;
      progressPercent: number;
      status: string;
    }>;
    topSkillGaps: Array<{
      skillName: string;
      currentScore: number;
      targetScore: number;
      gap: number;
    }>;
    recentlyCompletedLessons: Array<{
      lessonId: string;
      title: string;
      completedAt: string;
    }>;
  };
}

export function deriveThreadTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Conversation";
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
}

/**
 * Pure Neon-HTTP-safe read of real persisted learner memories and live profile progress.
 * Never fabricates data for cold-start users.
 */
export async function getLearnerMemorySnapshot(
  userId: string,
  userRole = "student"
): Promise<LearnerMemorySnapshot> {
  const [memoriesRows, enrollmentsRows, completedLessonRows, profileRows] = await Promise.all([
    db
      .select({
        id: schema.aiSessionMemories.id,
        conversationId: schema.aiSessionMemories.conversationId,
        conversationTitle: schema.aiConversations.title,
        summaryText: schema.aiSessionMemories.summaryText,
        condensedTurnsCount: schema.aiSessionMemories.condensedTurnsCount,
        tokenEstimate: schema.aiSessionMemories.tokenEstimate,
        updatedAt: schema.aiSessionMemories.updatedAt,
      })
      .from(schema.aiSessionMemories)
      .innerJoin(
        schema.aiConversations,
        eq(schema.aiSessionMemories.conversationId, schema.aiConversations.id)
      )
      .where(eq(schema.aiSessionMemories.userId, userId))
      .orderBy(desc(schema.aiSessionMemories.updatedAt))
      .limit(12),
    db
      .select({
        courseId: schema.courses.id,
        title: schema.courses.title,
        progressPercent: schema.enrollments.progressPercent,
        status: schema.enrollments.status,
      })
      .from(schema.enrollments)
      .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
      .where(eq(schema.enrollments.userId, userId))
      .orderBy(desc(schema.enrollments.enrolledAt))
      .limit(8),
    db
      .select({
        lessonId: schema.lessons.id,
        title: schema.lessons.title,
        completedAt: schema.lessonProgress.completedAt,
      })
      .from(schema.lessonProgress)
      .innerJoin(schema.lessons, eq(schema.lessonProgress.lessonId, schema.lessons.id))
      .where(eq(schema.lessonProgress.userId, userId))
      .orderBy(desc(schema.lessonProgress.completedAt))
      .limit(5),
    db
      .select({
        onboardingCompleted: schema.studentProfiles.onboardingCompleted,
        targetRoleSlug: schema.studentProfiles.targetRoleSlug,
        diagnosticScore: schema.studentProfiles.diagnosticScore,
      })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, userId))
      .limit(1),
  ]);

  const profile = profileRows[0] || null;
  const hasRealProgress =
    enrollmentsRows.length > 0 ||
    completedLessonRows.length > 0 ||
    Boolean(profile?.onboardingCompleted);

  let targetRoleTitle: string | null = null;
  let readinessScore: number | null = null;
  let topSkillGaps: LearnerMemorySnapshot["learnerContext"]["topSkillGaps"] = [];

  if (userRole === "student" && (hasRealProgress || profile?.targetRoleSlug)) {
    try {
      const journey = await computeStudentJourneySnapshot(userId);
      targetRoleTitle = journey.targetRole?.title || null;
      readinessScore =
        typeof journey.readinessScore === "number" ? Math.round(journey.readinessScore) : null;
      topSkillGaps = (journey.skillGaps || []).map((g) => ({
        skillName: g.skillName,
        currentScore: g.currentScore,
        targetScore: g.targetScore,
        gap: g.gap,
      }));
    } catch {
      // Non-fatal: keep memory response clean if blueprint lookup fails
    }
  }

  const sessionMemories: LearnerSessionMemoryItem[] = memoriesRows.map((row) => ({
    id: row.id,
    conversationId: row.conversationId,
    conversationTitle: row.conversationTitle || "Conversation",
    summaryText: row.summaryText,
    condensedTurnsCount: row.condensedTurnsCount,
    tokenEstimate: row.tokenEstimate,
    updatedAt: row.updatedAt.toISOString(),
  }));

  const totalRememberedTurns = sessionMemories.reduce(
    (sum, item) => sum + item.condensedTurnsCount,
    0
  );

  const isColdStart = sessionMemories.length === 0 && !hasRealProgress;

  return {
    memoryActive: sessionMemories.length > 0 || hasRealProgress,
    isColdStart,
    sessionMemories,
    totalRememberedTurns,
    learnerContext: {
      userRole,
      targetRoleTitle,
      readinessScore: hasRealProgress ? readinessScore : null,
      onboardingCompleted: Boolean(profile?.onboardingCompleted),
      activeCourses: enrollmentsRows.map((c) => ({
        courseId: c.courseId,
        title: c.title,
        progressPercent: Math.round(Number(c.progressPercent || 0)),
        status: c.status,
      })),
      topSkillGaps: hasRealProgress ? topSkillGaps : [],
      recentlyCompletedLessons: completedLessonRows
        .filter((l) => l.completedAt)
        .map((l) => ({
          lessonId: l.lessonId,
          title: l.title,
          completedAt: l.completedAt ? l.completedAt.toISOString() : new Date().toISOString(),
        })),
    },
  };
}

/**
 * Formats real persisted learner memory into a compact context string for LLM prompts.
 * Returns empty string for cold-start users with no history/progress.
 */
export function buildLearnerMemoryPrompt(snapshot: LearnerMemorySnapshot): string {
  if (snapshot.isColdStart) return "";

  const lines: string[] = [];
  const ctx = snapshot.learnerContext;

  if (ctx.targetRoleTitle) {
    lines.push(
      `Target Role: ${ctx.targetRoleTitle}${
        ctx.readinessScore !== null ? ` (Readiness: ${ctx.readinessScore}%)` : ""
      }`
    );
  }

  if (ctx.activeCourses.length > 0) {
    const coursesSummary = ctx.activeCourses
      .slice(0, 4)
      .map((c) => `${c.title} (${c.progressPercent}%)`)
      .join(", ");
    lines.push(`Active Courses: ${coursesSummary}`);
  }

  if (ctx.topSkillGaps.length > 0) {
    const gapSummary = ctx.topSkillGaps
      .filter((g) => g.gap > 0)
      .slice(0, 3)
      .map((g) => `${g.skillName} (${g.currentScore}/${g.targetScore})`)
      .join(", ");
    if (gapSummary) {
      lines.push(`Top Open Skill Gaps: ${gapSummary}`);
    }
  }

  if (ctx.recentlyCompletedLessons.length > 0) {
    lines.push(
      `Recently Completed Lessons: ${ctx.recentlyCompletedLessons
        .slice(0, 3)
        .map((l) => l.title)
        .join(", ")}`
    );
  }

  if (snapshot.sessionMemories.length > 0) {
    lines.push("Prior Conversation Memory:");
    for (const mem of snapshot.sessionMemories.slice(0, 3)) {
      const compact = mem.summaryText.replace(/\s+/g, " ").trim().slice(0, 260);
      lines.push(`- [${mem.conversationTitle}]: ${compact}`);
    }
  }

  return lines.join("\n").slice(0, 1800);
}

/**
 * Updates ai_session_memories deterministically after each live conversation turn
 * without requiring db.transaction() (safe on Neon HTTP).
 */
export async function updateConversationMemoryAfterTurn(params: {
  conversationId: string;
  userId: string;
  prompt: string;
  assistantReply: string;
  assistantMessageId?: string;
}): Promise<void> {
  try {
    const cleanPrompt = params.prompt.replace(/\s+/g, " ").trim().slice(0, 120);
    const cleanReply = params.assistantReply
      .replace(/```[\s\S]*?```/g, "[code snippet]")
      .replace(/[#*_`>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);

    if (!cleanPrompt && !cleanReply) return;

    const existingRows = await db
      .select()
      .from(schema.aiSessionMemories)
      .where(eq(schema.aiSessionMemories.conversationId, params.conversationId))
      .limit(1);

    const turnBullet = cleanReply
      ? `- Q: ${cleanPrompt} -> A: ${cleanReply}`
      : `- Q: ${cleanPrompt}`;

    const existing = existingRows[0];
    const now = new Date();
    const maxChars = 1500;

    if (existing) {
      const combined = [existing.summaryText.trim(), turnBullet].filter(Boolean).join("\n");
      const summaryText =
        combined.length <= maxChars
          ? combined
          : combined.slice(combined.length - maxChars).replace(/^[^\n]*\n/, "");

      await db
        .update(schema.aiSessionMemories)
        .set({
          summaryText,
          condensedTurnsCount: existing.condensedTurnsCount + 1,
          tokenEstimate: estimateTokens(summaryText),
          lastCondensedMessageId: params.assistantMessageId || existing.lastCondensedMessageId,
          updatedAt: now,
        })
        .where(eq(schema.aiSessionMemories.id, existing.id));
    } else {
      await db.insert(schema.aiSessionMemories).values({
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        conversationId: params.conversationId,
        userId: params.userId,
        summaryText: turnBullet,
        condensedTurnsCount: 1,
        tokenEstimate: estimateTokens(turnBullet),
        lastCondensedMessageId: params.assistantMessageId || null,
        createdAt: now,
        updatedAt: now,
      });
    }

    await db
      .update(schema.aiConversations)
      .set({ updatedAt: now })
      .where(eq(schema.aiConversations.id, params.conversationId));
  } catch {
    // Non-fatal: never fail user chat response if memory update fails
  }
}

/**
 * Clears all stored ai_session_memories rolling summaries for the authenticated user.
 */
export async function clearLearnerMemories(userId: string): Promise<number> {
  const deleted = await db
    .delete(schema.aiSessionMemories)
    .where(eq(schema.aiSessionMemories.userId, userId))
    .returning({ id: schema.aiSessionMemories.id });
  return deleted.length;
}
