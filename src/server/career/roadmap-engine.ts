import { db, schema } from "@/server/db";
import { and, asc, desc, eq } from "drizzle-orm";

export interface BlueprintSkillRequirement {
  name: string;
  category: string;
  targetScore: number;
  courseId?: string;
  projectId?: string;
}

export interface AcademicPrerequisite {
  subject: string;
  industryBridge: string;
}

export interface DiagnosticQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  skillTag: string;
}

export const ACADEMIC_CS_SUBJECTS = [
  "Data Structures & Algorithms",
  "Object-Oriented Programming",
  "Database Management Systems (DBMS)",
  "Operating Systems",
  "Computer Networks",
  "Software Engineering",
  "Linear Algebra & Probability",
  "Artificial Intelligence",
  "Human-Computer Interaction",
];

export const DEFAULT_CAREER_BLUEPRINTS = [
  {
    id: "bp-fullstack-eng",
    slug: "fullstack-engineer",
    title: "Full-Stack Software Engineer",
    description:
      "Design end-to-end TypeScript web apps with Next.js App Router, Drizzle ORM, PostgreSQL, and production REST/SSE APIs.",
    trackSlug: "web-ai-engineering",
    requiredSkills: [
      {
        name: "TypeScript & Next.js 16",
        category: "Frontend & Full-Stack",
        targetScore: 90,
        courseId: "crs-ai-web-eng",
        projectId: "proj-ai-code-reviewer",
      },
      {
        name: "PostgreSQL & Drizzle ORM",
        category: "Data Engineering",
        targetScore: 88,
        courseId: "crs-ai-web-eng",
        projectId: "proj-bkash-ledger",
      },
      {
        name: "Algorithms & System Design",
        category: "Computer Science",
        targetScore: 85,
        courseId: "crs-dsa-mastery",
        projectId: "proj-dhaka-traffic",
      },
      {
        name: "LLM Orchestration & RAG",
        category: "Applied AI",
        targetScore: 80,
        courseId: "crs-ai-web-eng",
        projectId: "proj-ai-code-reviewer",
      },
    ],
    academicPrerequisites: [
      {
        subject: "Object-Oriented Programming",
        industryBridge: "Clean TypeScript service interfaces, domain modeling, and dependency injection",
      },
      {
        subject: "Database Management Systems (DBMS)",
        industryBridge: "PostgreSQL 3NF schemas, composite indexes, and ACID transactions in Drizzle ORM",
      },
      {
        subject: "Software Engineering",
        industryBridge: "Automated testing pyramids, PR reviews, CI/CD pipelines, and observability",
      },
    ],
    recommendedCourseIds: ["crs-ai-web-eng", "crs-dsa-mastery"],
    recommendedProjectIds: ["proj-ai-code-reviewer", "proj-bkash-ledger"],
  },
  {
    id: "bp-backend-sys",
    slug: "backend-systems-engineer",
    title: "Backend Systems Engineer",
    description:
      "Architect resilient APIs, distributed caches, idempotent fintech ledgers, and high-concurrency relational databases.",
    trackSlug: "cloud-systems",
    requiredSkills: [
      {
        name: "PostgreSQL & Drizzle ORM",
        category: "Data Engineering",
        targetScore: 92,
        courseId: "crs-cloud-backend",
        projectId: "proj-bkash-ledger",
      },
      {
        name: "Cloud Microservices & Security",
        category: "Cloud Systems",
        targetScore: 90,
        courseId: "crs-cloud-backend",
        projectId: "proj-bkash-ledger",
      },
      {
        name: "Algorithms & System Design",
        category: "Computer Science",
        targetScore: 90,
        courseId: "crs-dsa-mastery",
        projectId: "proj-distributed-kv-cache",
      },
      {
        name: "Concurrency & Distributed Systems",
        category: "Cloud Systems",
        targetScore: 85,
        courseId: "crs-cloud-backend",
        projectId: "proj-distributed-kv-cache",
      },
    ],
    academicPrerequisites: [
      {
        subject: "Operating Systems",
        industryBridge: "Worker processes, thread pools, memory pressure, and Docker container scheduling",
      },
      {
        subject: "Computer Networks",
        industryBridge: "HTTP/2, SSE streams, rate limiting, TLS termination, and webhook HMAC verification",
      },
      {
        subject: "Database Management Systems (DBMS)",
        industryBridge: "Row-level locking, MVCC isolation levels, and query plan tuning",
      },
    ],
    recommendedCourseIds: ["crs-cloud-backend", "crs-dsa-mastery"],
    recommendedProjectIds: ["proj-bkash-ledger", "proj-distributed-kv-cache"],
  },
  {
    id: "bp-ai-ml-eng",
    slug: "ai-ml-engineer",
    title: "AI & ML Engineer",
    description:
      "Build production LLM workflows, structured RAG pipelines, NLP tokenizers, and intelligent evaluation harnesses.",
    trackSlug: "web-ai-engineering",
    requiredSkills: [
      {
        name: "LLM Orchestration & RAG",
        category: "Applied AI",
        targetScore: 92,
        courseId: "crs-bengali-nlp",
        projectId: "proj-bangla-ocr",
      },
      {
        name: "Python & NLP Engineering",
        category: "Applied AI",
        targetScore: 88,
        courseId: "crs-bengali-nlp",
        projectId: "proj-bangla-ocr",
      },
      {
        name: "Algorithms & System Design",
        category: "Computer Science",
        targetScore: 85,
        courseId: "crs-dsa-mastery",
        projectId: "proj-dhaka-traffic",
      },
      {
        name: "TypeScript & Next.js 16",
        category: "Frontend & Full-Stack",
        targetScore: 80,
        courseId: "crs-ai-web-eng",
        projectId: "proj-ai-code-reviewer",
      },
    ],
    academicPrerequisites: [
      {
        subject: "Linear Algebra & Probability",
        industryBridge: "Vector embeddings, cosine similarity search, and transformer attention scoring",
      },
      {
        subject: "Data Structures & Algorithms",
        industryBridge: "Beam search, graph traversal for GraphRAG, and tokenizer prefix trees",
      },
      {
        subject: "Artificial Intelligence",
        industryBridge: "Prompt evaluation rubrics, grounded context retrieval, and hallucination checks",
      },
    ],
    recommendedCourseIds: ["crs-bengali-nlp", "crs-ai-web-eng"],
    recommendedProjectIds: ["proj-bangla-ocr", "proj-ai-code-reviewer"],
  },
  {
    id: "bp-frontend-eng",
    slug: "frontend-engineer",
    title: "Frontend Engineer",
    description:
      "Craft responsive, accessible, real-time React 19 + Next.js interfaces with strong state architecture and performance discipline.",
    trackSlug: "web-ai-engineering",
    requiredSkills: [
      {
        name: "TypeScript & Next.js 16",
        category: "Frontend & Full-Stack",
        targetScore: 94,
        courseId: "crs-ai-web-eng",
        projectId: "proj-chaldal-inventory",
      },
      {
        name: "UI Architecture & Accessibility",
        category: "Frontend & Full-Stack",
        targetScore: 88,
        courseId: "crs-ai-web-eng",
        projectId: "proj-chaldal-inventory",
      },
      {
        name: "State Sync & Realtime UX",
        category: "Frontend & Full-Stack",
        targetScore: 86,
        courseId: "crs-ai-web-eng",
        projectId: "proj-ai-code-reviewer",
      },
      {
        name: "Algorithms & System Design",
        category: "Computer Science",
        targetScore: 80,
        courseId: "crs-dsa-mastery",
        projectId: "proj-dhaka-traffic",
      },
    ],
    academicPrerequisites: [
      {
        subject: "Human-Computer Interaction",
        industryBridge: "WCAG keyboard navigation, focus trapping, skeleton states, and perceived latency",
      },
      {
        subject: "Data Structures & Algorithms",
        industryBridge: "Tree reconciliation, graph visualization state, and search debouncing",
      },
    ],
    recommendedCourseIds: ["crs-ai-web-eng", "crs-dsa-mastery"],
    recommendedProjectIds: ["proj-chaldal-inventory", "proj-ai-code-reviewer"],
  },
  {
    id: "bp-devops-cloud",
    slug: "devops-cloud-engineer",
    title: "DevOps & Cloud Engineer",
    description:
      "Automate containerized CI/CD workflows, PostgreSQL failover parity, zero-downtime builds, and production observability.",
    trackSlug: "cloud-systems",
    requiredSkills: [
      {
        name: "Cloud Microservices & Security",
        category: "Cloud Systems",
        targetScore: 92,
        courseId: "crs-cloud-backend",
        projectId: "proj-bkash-ledger",
      },
      {
        name: "Docker, CI/CD & Linux",
        category: "Cloud Systems",
        targetScore: 90,
        courseId: "crs-cloud-backend",
        projectId: "proj-distributed-kv-cache",
      },
      {
        name: "PostgreSQL & Drizzle ORM",
        category: "Data Engineering",
        targetScore: 86,
        courseId: "crs-cloud-backend",
        projectId: "proj-bkash-ledger",
      },
      {
        name: "Observability & Reliability",
        category: "Cloud Systems",
        targetScore: 85,
        courseId: "crs-cloud-backend",
        projectId: "proj-distributed-kv-cache",
      },
    ],
    academicPrerequisites: [
      {
        subject: "Operating Systems",
        industryBridge: "Multi-stage container images, process signals, cron daemons, and filesystem mounts",
      },
      {
        subject: "Computer Networks",
        industryBridge: "Reverse proxies, CSP headers, rate limiting, and health probes",
      },
    ],
    recommendedCourseIds: ["crs-cloud-backend", "crs-dsa-mastery"],
    recommendedProjectIds: ["proj-distributed-kv-cache", "proj-bkash-ledger"],
  },
];

const QUESTION_BANK: Record<string, DiagnosticQuestion[]> = {
  "fullstack-engineer": [
    {
      id: "diag-fs-1",
      question: "In Next.js App Router, which approach avoids exposing database credentials to the browser?",
      options: [
        "Execute queries inside Server Components / API Route Handlers",
        "Pass DATABASE_URL inside NEXT_PUBLIC_env variables",
        "Run raw SQL directly in a client useEffect hook",
        "Store connection strings in localStorage",
      ],
      correctIndex: 0,
      skillTag: "TypeScript & Next.js 16",
    },
    {
      id: "diag-fs-2",
      question: "Which PostgreSQL index guarantees uniqueness for `(user_id, course_id)` enrollment pairs?",
      options: ["Hash index on status", "Composite UNIQUE INDEX on (user_id, course_id)", "Full-text GIN index", "Sequential scan"],
      correctIndex: 1,
      skillTag: "PostgreSQL & Drizzle ORM",
    },
    {
      id: "diag-fs-3",
      question: "What is the time complexity of binary search on a sorted array of N items?",
      options: ["O(N)", "O(N log N)", "O(log N)", "O(1)"],
      correctIndex: 2,
      skillTag: "Algorithms & System Design",
    },
    {
      id: "diag-fs-4",
      question: "Why validate webhook payloads with Zod before persisting them?",
      options: [
        "To enforce runtime type safety and reject malformed inputs cleanly",
        "To bypass TypeScript strict checking",
        "To skip HTTP status codes",
        "To disable CSRF protection",
      ],
      correctIndex: 0,
      skillTag: "TypeScript & Next.js 16",
    },
  ],
  "backend-systems-engineer": [
    {
      id: "diag-be-1",
      question: "How do you prevent double-charging when a payment webhook is retried twice?",
      options: [
        "Store an idempotency key / event ID with a UNIQUE constraint",
        "Sleep for 5 seconds before inserting",
        "Delete older user rows first",
        "Run GET instead of POST",
      ],
      correctIndex: 0,
      skillTag: "Cloud Microservices & Security",
    },
    {
      id: "diag-be-2",
      question: "Which data structure pair enables O(1) get and put operations in an LRU cache?",
      options: [
        "Sorted Array + Binary Tree",
        "Hash Map + Doubly Linked List",
        "Stack + Priority Queue",
        "Adjacency Matrix",
      ],
      correctIndex: 1,
      skillTag: "Algorithms & System Design",
    },
    {
      id: "diag-be-3",
      question: "Which PostgreSQL mechanism ensures balanced debit and credit updates succeed or roll back together?",
      options: ["ACID Transaction", "SELECT DISTINCT", "JSONB coercion", "Client-side retry"],
      correctIndex: 0,
      skillTag: "PostgreSQL & Drizzle ORM",
    },
    {
      id: "diag-be-4",
      question: "Which header verifies Stripe or payment webhook authenticity safely?",
      options: ["User-Agent", "HMAC-SHA256 signature verification", "Cache-Control", "Referer"],
      correctIndex: 1,
      skillTag: "Cloud Microservices & Security",
    },
  ],
  "ai-ml-engineer": [
    {
      id: "diag-ai-1",
      question: "What is the primary purpose of Retrieval-Augmented Generation (RAG)?",
      options: [
        "Ground LLM answers with up-to-date retrieved domain documents",
        "Eliminate database storage completely",
        "Replace HTTP APIs with CSS animations",
        "Disable model tokenization",
      ],
      correctIndex: 0,
      skillTag: "LLM Orchestration & RAG",
    },
    {
      id: "diag-ai-2",
      question: "Which metric commonly compares similarity between two dense embedding vectors?",
      options: ["Cosine similarity", "Bubble sort swaps", "HTTP 404 rate", "CSS grid gap"],
      correctIndex: 0,
      skillTag: "Python & NLP Engineering",
    },
    {
      id: "diag-ai-3",
      question: "Why enforce structured JSON schema validation on LLM code-review outputs?",
      options: [
        "To reliably render findings, severity badges, and persist metrics in DB",
        "To increase token cost intentionally",
        "To remove error handling",
        "To prevent TypeScript compilation",
      ],
      correctIndex: 0,
      skillTag: "LLM Orchestration & RAG",
    },
    {
      id: "diag-ai-4",
      question: "Which Big-O complexity describes breadth-first search (BFS) on a graph with V vertices and E edges?",
      options: ["O(V + E)", "O(V^3)", "O(1)", "O(2^V)"],
      correctIndex: 0,
      skillTag: "Algorithms & System Design",
    },
  ],
};

export function getDiagnosticQuestions(roleSlug: string): DiagnosticQuestion[] {
  return QUESTION_BANK[roleSlug] || QUESTION_BANK["fullstack-engineer"];
}

export function scoreDiagnosticAnswers(roleSlug: string, answers: Record<string, number>) {
  const questions = getDiagnosticQuestions(roleSlug);
  let correctCount = 0;
  for (const q of questions) {
    if (answers[q.id] === q.correctIndex) {
      correctCount += 1;
    }
  }
  const totalQuestions = questions.length;
  const diagnosticScore = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 70;
  return { correctCount, totalQuestions, diagnosticScore };
}

async function resolveBlueprint(targetRoleSlug?: string | null) {
  const rows = await db
    .select()
    .from(schema.careerRoleBlueprints)
    .where(eq(schema.careerRoleBlueprints.isActive, true))
    .orderBy(asc(schema.careerRoleBlueprints.title));

  if (rows.length > 0) {
    const match =
      (targetRoleSlug ? rows.find((b) => b.slug === targetRoleSlug) : undefined) || rows[0];
    return { blueprint: match, allBlueprints: rows };
  }

  // Fallback for minimal test databases where seed hasn't populated blueprints yet
  for (const bp of DEFAULT_CAREER_BLUEPRINTS) {
    await db.insert(schema.careerRoleBlueprints).values({ ...bp, isActive: true }).onConflictDoNothing();
  }
  const seeded = await db
    .select()
    .from(schema.careerRoleBlueprints)
    .where(eq(schema.careerRoleBlueprints.isActive, true))
    .orderBy(asc(schema.careerRoleBlueprints.title));

  const fallback = DEFAULT_CAREER_BLUEPRINTS.find((b) => b.slug === targetRoleSlug) || DEFAULT_CAREER_BLUEPRINTS[0];
  return {
    blueprint: seeded.find((b) => b.slug === targetRoleSlug) || seeded[0] || { ...fallback, isActive: true, createdAt: new Date(), updatedAt: new Date() },
    allBlueprints: seeded,
  };
}

export async function generateStudentRoadmapAndGapAnalysis(params: {
  userId: string;
  targetRoleSlug: string;
  academicSubjects?: string[];
  selectedSkills?: string[];
  diagnosticAnswers?: Record<string, number>;
  experienceLevel?: string;
  autoEnrollRecommendedCourse?: boolean;
}) {
  const { blueprint } = await resolveBlueprint(params.targetRoleSlug);
  const answers = params.diagnosticAnswers || {};
  const { correctCount, totalQuestions, diagnosticScore } = scoreDiagnosticAnswers(blueprint.slug, answers);

  const selectedSet = new Set((params.selectedSkills || []).map((s) => s.toLowerCase()));
  const academicSet = new Set((params.academicSubjects || []).map((s) => s.toLowerCase()));
  const requiredSkills = (blueprint.requiredSkills || []) as BlueprintSkillRequirement[];

  const existingSkills = await db
    .select()
    .from(schema.skillAssessments)
    .where(eq(schema.skillAssessments.userId, params.userId));

  const existingByName = new Map(existingSkills.map((s) => [s.skillName.toLowerCase(), s]));

  // Academic foundation bonus scales baseline readiness slightly
  const prereqMatchCount = ((blueprint.academicPrerequisites || []) as AcademicPrerequisite[]).filter((p) =>
    academicSet.has(p.subject.toLowerCase())
  ).length;
  const academicBoost = Math.min(12, prereqMatchCount * 4);
  const expOffset = params.experienceLevel === "advanced" ? 12 : params.experienceLevel === "intermediate" ? 6 : 0;

  for (const reqSkill of requiredSkills) {
    const existing = existingByName.get(reqSkill.name.toLowerCase());
    const hasSkillSelected = Array.from(selectedSet).some(
      (sel) => reqSkill.name.toLowerCase().includes(sel) || sel.includes(reqSkill.name.toLowerCase())
    );
    const computedBaseline = Math.min(
      reqSkill.targetScore - 4,
      Math.max(40, Math.round(diagnosticScore * 0.55) + academicBoost + expOffset + (hasSkillSelected ? 15 : 0))
    );

    if (!existing) {
      await db.insert(schema.skillAssessments).values({
        id: `sk-${params.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        skillName: reqSkill.name,
        category: reqSkill.category,
        score: computedBaseline,
        targetScore: reqSkill.targetScore,
        verificationStatus: Object.keys(answers).length > 0 ? "quiz_verified" : "self_assessed",
        verifiedSource: Object.keys(answers).length > 0 ? `Onboarding Diagnostic (${diagnosticScore}%)` : "Onboarding Profile",
        evidenceSummary:
          Object.keys(answers).length > 0
            ? `Baseline established via role diagnostic (${correctCount}/${totalQuestions} correct)`
            : "Self-assessed during career track selection",
        lastVerifiedAt: Object.keys(answers).length > 0 ? new Date() : null,
      });
    } else if (existing.verificationStatus === "self_assessed" && computedBaseline > existing.score) {
      await db
        .update(schema.skillAssessments)
        .set({
          score: computedBaseline,
          targetScore: reqSkill.targetScore,
          updatedAt: new Date(),
        })
        .where(eq(schema.skillAssessments.id, existing.id));
    }
  }

  // Replace not_started goals for new target role if switching tracks cleanly
  const existingGoals = await db
    .select()
    .from(schema.careerGoals)
    .where(eq(schema.careerGoals.userId, params.userId));

  const hasSameRoleGoals = existingGoals.some(
    (g) => g.trackId === blueprint.slug && g.targetRole === blueprint.title
  );

  if (!hasSameRoleGoals) {
    // Keep completed/in-progress goals, prune stale auto-created not_started goals
    for (const g of existingGoals) {
      if (g.status === "not_started") {
        await db.delete(schema.careerGoals).where(eq(schema.careerGoals.id, g.id));
      }
    }

    const milestones = [
      {
        title: `Complete core ${blueprint.title} curriculum & assessments`,
        category: "Core Curriculum",
        orderIndex: 1,
      },
      {
        title: `Bridge CS foundations (${prereqMatchCount > 0 ? `${prereqMatchCount} prerequisite(s) mapped` : "DSA, DBMS & OS"}) to production patterns`,
        category: "Academic Bridge",
        orderIndex: 2,
      },
      {
        title: `Ship a milestone-verified Capstone Project & earn Mentor endorsement`,
        category: "Capstone Project",
        orderIndex: 3,
      },
      {
        title: `Complete peer code review & pass Mock Technical Interview`,
        category: "Career Readiness",
        orderIndex: 4,
      },
    ];

    for (const m of milestones) {
      await db.insert(schema.careerGoals).values({
        id: `cg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        trackId: blueprint.slug,
        targetRole: blueprint.title,
        milestoneTitle: m.title,
        category: m.category,
        status: m.orderIndex === 1 ? "in_progress" : "not_started",
        progressPercent: m.orderIndex === 1 ? 15 : 0,
        orderIndex: m.orderIndex,
      });
    }
  }

  // Optionally enroll student into the primary recommended course for this blueprint
  const recommendedCourseId = (blueprint.recommendedCourseIds || [])[0] || null;
  if (params.autoEnrollRecommendedCourse !== false && recommendedCourseId) {
    const courseExists = await db
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(eq(schema.courses.id, recommendedCourseId))
      .limit(1);

    if (courseExists.length > 0) {
      const existingEnrollment = await db
        .select({ id: schema.enrollments.id })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.userId, params.userId),
            eq(schema.enrollments.courseId, recommendedCourseId)
          )
        )
        .limit(1);

      if (existingEnrollment.length === 0) {
        await db
          .insert(schema.enrollments)
          .values({
            id: `enr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            userId: params.userId,
            courseId: recommendedCourseId,
            status: "active",
            progressPercent: 0,
          })
          .onConflictDoNothing();
      }
    }
  }

  const snapshot = await computeStudentJourneySnapshot(params.userId);
  return {
    diagnosticScore,
    correctCount,
    totalQuestions,
    blueprintTitle: blueprint.title,
    blueprintSlug: blueprint.slug,
    recommendedCourseId,
    recommendedProjectId: (blueprint.recommendedProjectIds || [])[0] || null,
    readinessScore: snapshot.readinessScore,
    skillGaps: snapshot.skillGaps,
  };
}

export async function computeStudentJourneySnapshot(userId: string) {
  const [profiles, userSkills, goals, userEnrollments, projEnrollments, milestoneRows, teamMemberships, portfolioRows, allCourses, allProjects] =
    await Promise.all([
      db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, userId)).limit(1),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, userId)),
      db.select().from(schema.careerGoals).where(eq(schema.careerGoals.userId, userId)).orderBy(asc(schema.careerGoals.orderIndex)),
      db
        .select({
          courseId: schema.courses.id,
          title: schema.courses.title,
          status: schema.enrollments.status,
          progressPercent: schema.enrollments.progressPercent,
        })
        .from(schema.enrollments)
        .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
        .where(eq(schema.enrollments.userId, userId)),
      db
        .select({
          projectId: schema.projects.id,
          title: schema.projects.title,
          status: schema.projectEnrollments.status,
          currentMilestone: schema.projectEnrollments.currentMilestone,
        })
        .from(schema.projectEnrollments)
        .innerJoin(schema.projects, eq(schema.projectEnrollments.projectId, schema.projects.id))
        .where(eq(schema.projectEnrollments.userId, userId)),
      db.select().from(schema.studentMilestoneProgress).where(eq(schema.studentMilestoneProgress.userId, userId)),
      db
        .select({
          teamId: schema.capstoneTeams.id,
          teamName: schema.capstoneTeams.name,
        })
        .from(schema.capstoneTeamMembers)
        .innerJoin(schema.capstoneTeams, eq(schema.capstoneTeamMembers.teamId, schema.capstoneTeams.id))
        .where(eq(schema.capstoneTeamMembers.userId, userId)),
      db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, userId)).orderBy(desc(schema.portfolioItems.createdAt)),
      db.select({ id: schema.courses.id, title: schema.courses.title }).from(schema.courses),
      db.select({ id: schema.projects.id, title: schema.projects.title }).from(schema.projects),
    ]);

  const profile = profiles[0] || null;
  const courseTitleById = new Map(allCourses.map((c) => [c.id, c.title]));
  const projectTitleById = new Map(allProjects.map((p) => [p.id, p.title]));

  let resolvedSlug = profile?.targetRoleSlug || null;
  if (!resolvedSlug && profile?.track) {
    const t = profile.track.toLowerCase();
    if (t.includes("cloud") || t.includes("backend")) resolvedSlug = "backend-systems-engineer";
    else if (t.includes("ai") && !t.includes("web")) resolvedSlug = "ai-ml-engineer";
    else resolvedSlug = "fullstack-engineer";
  }

  const { blueprint, allBlueprints } = await resolveBlueprint(resolvedSlug);
  const requiredSkills = (blueprint.requiredSkills || []) as BlueprintSkillRequirement[];
  const skillByLower = new Map(userSkills.map((s) => [s.skillName.toLowerCase(), s]));

  // Calculate skill gaps against blueprint requirements
  const skillGaps = requiredSkills
    .map((reqSkill) => {
      const matched =
        skillByLower.get(reqSkill.name.toLowerCase()) ||
        userSkills.find(
          (s) =>
            s.skillName.toLowerCase().includes(reqSkill.name.toLowerCase()) ||
            reqSkill.name.toLowerCase().includes(s.skillName.toLowerCase())
        );
      const currentScore = matched?.score ?? 0;
      const gap = Math.max(0, reqSkill.targetScore - currentScore);
      const actionHref = reqSkill.courseId
        ? `/student/workspace?courseId=${reqSkill.courseId}`
        : "/courses";

      return {
        skillName: reqSkill.name,
        category: reqSkill.category,
        currentScore,
        targetScore: reqSkill.targetScore,
        gap,
        verificationStatus: matched?.verificationStatus || "missing",
        courseId: reqSkill.courseId || null,
        courseTitle: reqSkill.courseId ? courseTitleById.get(reqSkill.courseId) || "Recommended Course" : null,
        projectId: reqSkill.projectId || null,
        projectTitle: reqSkill.projectId ? projectTitleById.get(reqSkill.projectId) || "Guided Project" : null,
        actionHref,
      };
    })
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 3);

  // Academic CS to Industry Bridge mapping
  const academicCompleted = new Set((profile?.academicSubjects || []).map((s) => s.toLowerCase()));
  const prereqs = (blueprint.academicPrerequisites || []) as AcademicPrerequisite[];
  const academicBridge = prereqs.map((item) => ({
    subject: item.subject,
    completed: academicCompleted.has(item.subject.toLowerCase()),
    industryBridge: item.industryBridge,
  }));

  // Composite readiness score (0..100)
  const avgSkillPercent =
    requiredSkills.length > 0
      ? requiredSkills.reduce((acc, req) => {
          const matched = skillByLower.get(req.name.toLowerCase());
          const score = matched?.score ?? 25;
          return acc + Math.min(100, Math.round((score / Math.max(1, req.targetScore)) * 100));
        }, 0) / requiredSkills.length
      : userSkills.length > 0
      ? userSkills.reduce((acc, s) => acc + s.score, 0) / userSkills.length
      : 45;

  const goalCompletionPercent =
    goals.length > 0
      ? (goals.filter((g) => g.status === "completed").length / goals.length) * 100
      : 0;

  const verifiedSkillsCount = userSkills.filter(
    (s) => s.verificationStatus && s.verificationStatus !== "self_assessed"
  ).length;
  const evidenceScore = Math.min(
    100,
    verifiedSkillsCount * 22 + milestoneRows.filter((m) => m.status === "approved").length * 18
  );
  const diagPercent = profile?.diagnosticScore ?? 0;

  const isColdStartUser =
    !profile?.onboardingCompleted &&
    userSkills.length === 0 &&
    goals.length === 0 &&
    userEnrollments.length === 0;

  const rawReadiness = isColdStartUser
    ? 0
    : Math.round(
        avgSkillPercent * 0.5 + goalCompletionPercent * 0.25 + evidenceScore * 0.15 + diagPercent * 0.1
      );
  const readinessScore = Number.isFinite(rawReadiness)
    ? Math.min(100, Math.max(0, rawReadiness))
    : 0;

  // Deterministic "Next Best Step"
  const activeCourse =
    userEnrollments.find((e) => e.status === "active" && e.progressPercent < 100) || userEnrollments[0];
  const activeProject = projEnrollments.find((p) => p.status === "in_progress");

  let nextBestStep: {
    stepKey: string;
    title: string;
    description: string;
    ctaLabel: string;
    actionType: "route" | "tab";
    target: string;
  };

  if (!profile?.onboardingCompleted) {
    nextBestStep = {
      stepKey: "diagnostic",
      title: "Complete Your Career Diagnostic",
      description:
        "Map your CS coursework and solve a 2-minute skill diagnostic to generate a tailored industry roadmap.",
      ctaLabel: "Launch Diagnostic",
      actionType: "route",
      target: "/onboarding",
    };
  } else if (activeCourse && activeCourse.progressPercent < 100) {
    nextBestStep = {
      stepKey: "resume_lesson",
      title: `Close Your Top Gap via ${activeCourse.title}`,
      description:
        skillGaps[0] && skillGaps[0].gap > 0
          ? `Boost "${skillGaps[0].skillName}" (${skillGaps[0].currentScore}/${skillGaps[0].targetScore}) by finishing your next lesson (${activeCourse.progressPercent}% done).`
          : `Continue "${activeCourse.title}" (${activeCourse.progressPercent}% complete) in your AI-assisted workspace.`,
      ctaLabel: "Resume in Workspace",
      actionType: "route",
      target: `/student/workspace?courseId=${activeCourse.courseId}`,
    };
  } else if (activeProject) {
    nextBestStep = {
      stepKey: "project_milestone",
      title: `Advance Capstone Milestone: ${activeProject.title}`,
      description: `Submit Milestone ${activeProject.currentMilestone} with a GitHub PR link to earn Project-Verified skill proof.`,
      ctaLabel: "Open Capstone Milestones",
      actionType: "tab",
      target: "Projects",
    };
  } else if (teamMemberships.length === 0) {
    nextBestStep = {
      stepKey: "join_team",
      title: "Join or Create a Collaborative Engineering Squad",
      description: "Practice real PR workflows, Kanban sprint tracking, and peer code reviews with classmates.",
      ctaLabel: "Explore Team Workspace",
      actionType: "tab",
      target: "Learning Families",
    };
  } else {
    nextBestStep = {
      stepKey: "mentor_portfolio",
      title: "Review With a Recommended Mentor & Export Portfolio",
      description: "Lock in your mentor endorsement and export a verified LaTeX CV for recruiters.",
      ctaLabel: "Open Career Center",
      actionType: "tab",
      target: "Career Center",
    };
  }

  return {
    targetRole: {
      slug: blueprint.slug,
      title: blueprint.title,
      description: blueprint.description,
      trackSlug: blueprint.trackSlug,
    },
    availableBlueprints: allBlueprints.map((b) => ({
      slug: b.slug,
      title: b.title,
      trackSlug: b.trackSlug,
    })),
    readinessScore,
    diagnosticSummary: {
      completed: Boolean(profile?.onboardingCompleted),
      score: profile?.diagnosticScore ?? null,
      academicSubjectsCount: profile?.academicSubjects?.length ?? 0,
      weeklyHours: profile?.weeklyHours || "10",
    },
    skillGaps,
    academicBridge,
    nextBestStep,
    verifiedSkillsSummary: {
      total: userSkills.length,
      mentorEndorsed: userSkills.filter((s) => s.verificationStatus === "mentor_endorsed").length,
      projectVerified: userSkills.filter((s) => s.verificationStatus === "project_verified").length,
      quizVerified: userSkills.filter((s) => s.verificationStatus === "quiz_verified").length,
      selfAssessed: userSkills.filter((s) => !s.verificationStatus || s.verificationStatus === "self_assessed").length,
    },
    verifiedPortfolioCount: portfolioRows.length,
    activeTeamsCount: teamMemberships.length,
  };
}
