import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { db, schema } from "@/server/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { AIProviderFactory } from "@/services/ai/AIProviderFactory";
import { handleApiError } from "@/server/http/api-error";
import { applyRateLimitShared, attachRateLimitHeaders } from "@/server/http/rate-limit";
import { checkEntitlement } from "@/server/billing";

const INTERVIEW_PROMPTS: Record<string, Array<{ id: string; category: string; prompt: string; rubric: string }>> = {
  Frontend: [
    {
      id: "fe-1",
      category: "React & Rendering Architecture",
      prompt: "Explain React Server Components vs Client Components in Next.js 16 and how you avoid hydration mismatches or unnecessary client bundles.",
      rubric: "Covers zero-bundle server components, 'use client' boundaries, serialization rules, and streaming.",
    },
    {
      id: "fe-2",
      category: "State & Web Performance",
      prompt: "How do you diagnose and eliminate expensive re-renders and layout shift (CLS) in a data-heavy dashboard?",
      rubric: "Mentions profiler/flamegraphs, memoization tradeoffs, key stability, virtualization, and skeleton sizing.",
    },
  ],
  Backend: [
    {
      id: "be-1",
      category: "Database & Concurrency",
      prompt: "How would you design idempotent webhook processing and rate limiting for a high-concurrency payment API using PostgreSQL?",
      rubric: "Covers unique constraints/idempotency keys, atomic transactions, row locking/retries, and sliding-window limits.",
    },
    {
      id: "be-2",
      category: "Indexing & Query Tuning",
      prompt: "Walk through how you debug a slow relational query using EXPLAIN ANALYZE and choose between B-Tree, GIN, and composite indexes.",
      rubric: "Covers sequential vs index scans, selectivity ordering, covering indexes, and write amplification.",
    },
  ],
  "Full-Stack": [
    {
      id: "fs-1",
      category: "End-to-End Auth & RBAC",
      prompt: "Design a secure multi-role session architecture (Student, Mentor, Admin) preventing IDOR and privilege escalation across API Route Handlers.",
      rubric: "Covers server session derivation, ownership checks, role guard helpers, and input schema stripping.",
    },
  ],
  "AI/ML": [
    {
      id: "ai-1",
      category: "RAG & LLM Reliability",
      prompt: "How do you architect a citation-grounded RAG system with latency fallbacks and hallucination guardrails?",
      rubric: "Covers chunking, hybrid retrieval, prompt grounding, structured JSON output, and fallback providers.",
    },
  ],
};

const evaluateInterviewSchema = z.object({
  roleTrack: z.enum(["Frontend", "Backend", "Full-Stack", "AI/ML"]),
  promptText: z.string().min(10).max(1000),
  answerText: z.string().min(15, "Please write at least a few sentences to evaluate.").max(6000),
});

function buildDeterministicInterviewEval(roleTrack: string, answerText: string) {
  const words = answerText.trim().split(/\s+/).length;
  const lower = answerText.toLowerCase();
  const technicalTerms = [
    "transaction",
    "index",
    "latency",
    "cache",
    "auth",
    "rbac",
    "idempotent",
    "component",
    "server",
    "complexity",
    "scale",
    "fallback",
    "schema",
    "test",
    "security",
  ];
  const matchedTerms = technicalTerms.filter((t) => lower.includes(t));
  const lengthScore = Math.min(35, Math.round((words / 60) * 35));
  const depthScore = Math.min(35, matchedTerms.length * 7);
  const score = Math.min(96, Math.max(58, 30 + lengthScore + depthScore));

  const strengths = [
    matchedTerms.length >= 2
      ? `Good technical vocabulary covering ${matchedTerms.slice(0, 4).join(", ")}.`
      : `Clear direct communication on ${roleTrack} fundamentals.`,
    words >= 40
      ? "Well-structured explanation with sufficient implementation detail."
      : "Concise baseline response that highlights core intent.",
  ];
  const improvements = [
    matchedTerms.length < 3
      ? "Include concrete architecture tradeoffs, failure modes, and time/space complexity metrics."
      : "Quantify SLA targets (p95 latency, throughput, or retry bounds) to elevate to senior level.",
    "Add a concrete edge-case or observability signal (metrics/audit trail) in your walkthrough.",
  ];

  return {
    score,
    strengths,
    improvements,
    feedback: `Evaluated your ${roleTrack} interview answer under the QbitX technical rubric (${score}/100). Focus on explicit failure-mode handling and quantitative tradeoffs.`,
  };
}

export async function GET() {
  try {
    const { user } = await requireUser();

    const history = await db
      .select()
      .from(schema.mockInterviews)
      .where(eq(schema.mockInterviews.userId, user.id))
      .orderBy(desc(schema.mockInterviews.createdAt))
      .limit(20);

    return NextResponse.json({
      success: true,
      data: {
        promptsByTrack: INTERVIEW_PROMPTS,
        history,
      },
    });
  } catch (error) {
    return handleApiError(error, "/api/career/interviews GET");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireUser();
    const { blockedResponse, state } = await applyRateLimitShared(request, {
      keyPrefix: "ai:interview",
      userId: user.id,
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (blockedResponse) return blockedResponse;

    const entitlement = await checkEntitlement(user.id, "mock_interview", { userRole: user.role });
    if (!entitlement.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: entitlement.reason,
          upgradeRequired: true,
          entitlement,
        },
        { status: 402 }
      );
    }

    const body = await request.json();
    const validated = evaluateInterviewSchema.parse(body);

    const deterministic = buildDeterministicInterviewEval(validated.roleTrack, validated.answerText);
    let finalEval = deterministic;
    let modelUsed = "DemoAIProvider (Interview Rubric)";

    try {
      const aiRes = await AIProviderFactory.generateChatWithFallback({
        prompt: `Evaluate this ${validated.roleTrack} technical interview answer. Return ONLY raw JSON matching {"score": number, "strengths": string[], "improvements": string[], "feedback": string}.\n\nQuestion: ${validated.promptText}\n\nCandidate Answer: ${validated.answerText}`,
        context: { userId: user.id, userName: user.name, mode: "mock_interview" },
      });

      modelUsed = aiRes.model;
      if (aiRes.configured) {
        const cleaned = aiRes.content.replace(/```json/gi, "").replace(/```/g, "").trim();
        const parsed = JSON.parse(cleaned);
        finalEval = {
          score: Math.min(100, Math.max(0, Number(parsed.score || deterministic.score))),
          strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : deterministic.strengths,
          improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 4) : deterministic.improvements,
          feedback: String(parsed.feedback || deterministic.feedback),
        };
      }
    } catch {
      // Preserve deterministic rubric evaluation cleanly
    }

    const [created] = await db
      .insert(schema.mockInterviews)
      .values({
        id: `miv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        roleTrack: validated.roleTrack,
        promptText: validated.promptText,
        answerText: validated.answerText.trim(),
        score: finalEval.score,
        strengths: finalEval.strengths,
        improvements: finalEval.improvements,
        feedback: finalEval.feedback,
        modelUsed,
      })
      .returning();

    return attachRateLimitHeaders(
      NextResponse.json({ success: true, data: created }, { status: 201 }),
      state
    );
  } catch (error) {
    return handleApiError(error, "/api/career/interviews POST");
  }
}
