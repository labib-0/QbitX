import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const saveCodeSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  language: z.string().max(40).default("javascript"),
  code: z.string().min(1).max(30000),
  passed: z.boolean().default(false),
  testsPassed: z.number().int().min(0).default(0),
  testsTotal: z.number().int().min(0).default(0),
  stdout: z.string().max(15000).optional(),
  aiReviewSummary: z.string().max(4000).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const lessonId = searchParams.get("lessonId")?.trim();

    if (lessonId) {
      const rows = await db
        .select()
        .from(schema.codeSubmissions)
        .where(
          and(
            eq(schema.codeSubmissions.userId, user.id),
            eq(schema.codeSubmissions.lessonId, lessonId)
          )
        )
        .limit(1);

      return NextResponse.json({ success: true, data: rows[0] || null });
    }

    const allRows = await db
      .select()
      .from(schema.codeSubmissions)
      .where(eq(schema.codeSubmissions.userId, user.id))
      .orderBy(desc(schema.codeSubmissions.updatedAt))
      .limit(20);

    return NextResponse.json({ success: true, data: allRows });
  } catch (error) {
    return handleApiError(error, "/api/workspace/code GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = saveCodeSchema.parse(body);
    const now = new Date();

    const existing = await db
      .select()
      .from(schema.codeSubmissions)
      .where(
        and(
          eq(schema.codeSubmissions.userId, user.id),
          eq(schema.codeSubmissions.lessonId, validated.lessonId)
        )
      )
      .limit(1);

    let saved;
    if (existing.length > 0) {
      const [updated] = await db
        .update(schema.codeSubmissions)
        .set({
          language: validated.language,
          code: validated.code,
          passed: validated.passed || existing[0].passed,
          testsPassed: validated.testsPassed,
          testsTotal: validated.testsTotal,
          stdout: validated.stdout || existing[0].stdout,
          aiReviewSummary: validated.aiReviewSummary || existing[0].aiReviewSummary,
          updatedAt: now,
        })
        .where(eq(schema.codeSubmissions.id, existing[0].id))
        .returning();
      saved = updated;
    } else {
      const [created] = await db
        .insert(schema.codeSubmissions)
        .values({
          id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          courseId: validated.courseId,
          lessonId: validated.lessonId,
          language: validated.language,
          code: validated.code,
          passed: validated.passed,
          testsPassed: validated.testsPassed,
          testsTotal: validated.testsTotal,
          stdout: validated.stdout || null,
          aiReviewSummary: validated.aiReviewSummary || null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      saved = created;
    }

    await db.insert(schema.learningEvents).values({
      id: `evt-code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      courseId: validated.courseId,
      lessonId: validated.lessonId,
      eventType: validated.passed ? "code_lab_passed" : "code_executed",
      metadata: {
        language: validated.language,
        testsPassed: validated.testsPassed,
        testsTotal: validated.testsTotal,
      },
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (error) {
    return handleApiError(error, "/api/workspace/code POST");
  }
}
