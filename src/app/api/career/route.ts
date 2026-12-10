import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { handleApiError } from "@/server/http/api-error";

const ROADMAP_TEMPLATES: Record<string, Array<{ title: string; category: string }>> = {
  "fullstack-ai": [
    { title: "Next.js 16 App Router & Server Persistence", category: "Full-Stack" },
    { title: "Relational Schema & Drizzle ORM Migrations", category: "Databases" },
    { title: "Multi-Provider LLM Integration & Code Review", category: "Applied AI" },
    { title: "Production Load Testing & Mock System Design", category: "Interview Prep" },
  ],
  "cloud-devops": [
    { title: "Dockerized Microservices & CI/CD Workflows", category: "DevOps" },
    { title: "Distributed Locking & Idempotent Webhooks", category: "Cloud Systems" },
    { title: "Observability, SLOs & Incident Playbooks", category: "Reliability" },
  ],
  "ai-ml-nlp": [
    { title: "Bengali Corpus Cleaning & Transformer Fine-Tuning", category: "NLP" },
    { title: "Vector Search & Citation-Grounded RAG Pipelines", category: "Generative AI" },
    { title: "Model Evaluation & Guardrails Deployment", category: "MLOps" },
  ],
};

const postCareerSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("goal"),
    trackId: z.string().default("fullstack-ai"),
    targetRole: z.string().min(2).max(120).default("Full-Stack & AI Engineer"),
    milestoneTitle: z.string().min(3).max(200),
    category: z.string().max(80).default("Technical"),
    targetDate: z.string().max(40).optional(),
  }),
  z.object({
    type: z.literal("init_roadmap"),
    trackId: z.enum(["fullstack-ai", "cloud-devops", "ai-ml-nlp"]).default("fullstack-ai"),
    targetRole: z.string().min(2).max(120).default("Full-Stack & AI Engineer"),
  }),
  z.object({
    type: z.literal("skill"),
    skillName: z.string().min(2).max(100),
    category: z.string().max(80).default("Engineering"),
    score: z.number().int().min(0).max(100),
    targetScore: z.number().int().min(10).max(100).default(90),
  }),
  z.object({
    type: z.literal("internship"),
    company: z.string().min(2).max(140),
    roleTitle: z.string().min(2).max(160),
    location: z.string().max(120).default("Dhaka / Remote"),
    compensation: z.string().max(80).optional(),
    status: z.enum(["saved", "applied", "interviewing", "offer", "rejected"]).default("applied"),
    notes: z.string().max(500).optional(),
    jobUrl: z.string().max(300).optional(),
  }),
]);

const patchCareerSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("goal"),
    id: z.string().min(1),
    status: z.enum(["not_started", "in_progress", "completed"]),
    progressPercent: z.number().int().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("skill"),
    id: z.string().min(1),
    score: z.number().int().min(0).max(100).optional(),
    targetScore: z.number().int().min(10).max(100).optional(),
    endorsedBy: z.string().max(120).optional(),
  }),
  z.object({
    type: z.literal("internship"),
    id: z.string().min(1),
    status: z.enum(["saved", "applied", "interviewing", "offer", "rejected"]),
    notes: z.string().max(500).optional(),
  }),
]);

export async function GET() {
  try {
    const { user } = await requireUser();

    const [goals, skills, internships, portfolioItems, certificates] = await Promise.all([
      db
        .select()
        .from(schema.careerGoals)
        .where(eq(schema.careerGoals.userId, user.id))
        .orderBy(asc(schema.careerGoals.orderIndex), asc(schema.careerGoals.createdAt)),
      db
        .select()
        .from(schema.skillAssessments)
        .where(eq(schema.skillAssessments.userId, user.id))
        .orderBy(desc(schema.skillAssessments.score)),
      db
        .select()
        .from(schema.internshipApplications)
        .where(eq(schema.internshipApplications.userId, user.id))
        .orderBy(desc(schema.internshipApplications.updatedAt)),
      db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, user.id)),
      db.select().from(schema.certificates).where(eq(schema.certificates.studentId, user.id)),
    ]);

    const completedGoals = goals.filter(
      (g: typeof schema.careerGoals.$inferSelect) => g.status === "completed"
    ).length;
    const roadmapProgress =
      goals.length > 0 ? Math.round((completedGoals / goals.length) * 100) : 0;
    const avgSkillScore =
      skills.length > 0
        ? Math.round(
            skills.reduce(
              (s: number, k: typeof schema.skillAssessments.$inferSelect) => s + k.score,
              0
            ) / skills.length
          )
        : 0;
    const readinessScore = Math.min(
      100,
      Math.round(roadmapProgress * 0.4 + avgSkillScore * 0.4 + Math.min(20, portfolioItems.length * 5 + certificates.length * 5))
    );

    return NextResponse.json({
      success: true,
      data: {
        goals,
        skills,
        internships,
        portfolioItems,
        certificates,
        stats: {
          readinessScore,
          roadmapProgress,
          avgSkillScore,
          activeApplications: internships.filter(
            (i: typeof schema.internshipApplications.$inferSelect) =>
              i.status === "applied" || i.status === "interviewing"
          ).length,
          offersCount: internships.filter(
            (i: typeof schema.internshipApplications.$inferSelect) => i.status === "offer"
          ).length,
        },
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/career");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = postCareerSchema.parse(body);
    const now = new Date();

    if (validated.type === "init_roadmap") {
      const template = ROADMAP_TEMPLATES[validated.trackId] || ROADMAP_TEMPLATES["fullstack-ai"];
      const created = [];
      for (let i = 0; i < template.length; i++) {
        const item = template[i];
        const [row] = await db
          .insert(schema.careerGoals)
          .values({
            id: `cg-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            userId: user.id,
            trackId: validated.trackId,
            targetRole: validated.targetRole,
            milestoneTitle: item.title,
            category: item.category,
            status: i === 0 ? "in_progress" : "not_started",
            progressPercent: i === 0 ? 30 : 0,
            orderIndex: i + 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        created.push(row);
      }
      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    if (validated.type === "goal") {
      const existingGoals = await db
        .select()
        .from(schema.careerGoals)
        .where(eq(schema.careerGoals.userId, user.id));

      const [created] = await db
        .insert(schema.careerGoals)
        .values({
          id: `cg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          trackId: validated.trackId,
          targetRole: validated.targetRole,
          milestoneTitle: validated.milestoneTitle.trim(),
          category: validated.category,
          status: "in_progress",
          progressPercent: 10,
          targetDate: validated.targetDate || null,
          orderIndex: existingGoals.length + 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    if (validated.type === "skill") {
      const [created] = await db
        .insert(schema.skillAssessments)
        .values({
          id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          skillName: validated.skillName.trim(),
          category: validated.category,
          score: validated.score,
          targetScore: validated.targetScore,
          verifiedSource: "Self & Workspace Assessment",
          updatedAt: now,
        })
        .returning();

      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    // internship
    const [created] = await db
      .insert(schema.internshipApplications)
      .values({
        id: `intapp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        company: validated.company.trim(),
        roleTitle: validated.roleTitle.trim(),
        location: validated.location,
        compensation: validated.compensation || null,
        status: validated.status,
        matchScore: 88,
        appliedAt: validated.status === "applied" ? now : null,
        notes: validated.notes || null,
        jobUrl: validated.jobUrl || null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "/api/career");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const body = await request.json();
    const validated = patchCareerSchema.parse(body);
    const now = new Date();
    const isMentor = ["mentor", "admin", "super_admin"].includes(user.role);

    if (validated.type === "goal") {
      const existing = await db
        .select()
        .from(schema.careerGoals)
        .where(eq(schema.careerGoals.id, validated.id))
        .limit(1);

      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: "Goal not found" }, { status: 404 });
      }
      if (!isMentor && existing[0].userId !== user.id) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }

      const nextProgress =
        validated.progressPercent ??
        (validated.status === "completed" ? 100 : validated.status === "in_progress" ? 50 : 0);

      const [updated] = await db
        .update(schema.careerGoals)
        .set({
          status: validated.status,
          progressPercent: nextProgress,
          updatedAt: now,
        })
        .where(eq(schema.careerGoals.id, validated.id))
        .returning();

      return NextResponse.json({ success: true, data: updated });
    }

    if (validated.type === "skill") {
      const existing = await db
        .select()
        .from(schema.skillAssessments)
        .where(eq(schema.skillAssessments.id, validated.id))
        .limit(1);

      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: "Skill record not found" }, { status: 404 });
      }
      if (!isMentor && existing[0].userId !== user.id) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }

      const [updated] = await db
        .update(schema.skillAssessments)
        .set({
          ...(validated.score !== undefined ? { score: validated.score } : {}),
          ...(validated.targetScore !== undefined ? { targetScore: validated.targetScore } : {}),
          ...(isMentor && validated.endorsedBy ? { endorsedBy: validated.endorsedBy } : {}),
          updatedAt: now,
        })
        .where(eq(schema.skillAssessments.id, validated.id))
        .returning();

      return NextResponse.json({ success: true, data: updated });
    }

    // internship
    const existing = await db
      .select()
      .from(schema.internshipApplications)
      .where(eq(schema.internshipApplications.id, validated.id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
    }
    if (!isMentor && existing[0].userId !== user.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [updated] = await db
      .update(schema.internshipApplications)
      .set({
        status: validated.status,
        ...(validated.notes !== undefined ? { notes: validated.notes } : {}),
        ...(validated.status === "applied" && !existing[0].appliedAt ? { appliedAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(schema.internshipApplications.id, validated.id))
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return handleApiError(error, "/api/career");
  }
}
