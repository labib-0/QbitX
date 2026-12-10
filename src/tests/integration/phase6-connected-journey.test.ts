import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";

const authMocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireRole: vi.fn(),
  requireAdmin: vi.fn(),
  requireMentor: vi.fn(),
  getServerSession: vi.fn(),
}));

vi.mock("@/server/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/auth/session")>();
  return { ...actual, ...authMocks };
});

import { closeDb, getRawClient, db, schema } from "@/server/db";
import { GET as onboardingGet, POST as onboardingPost } from "@/app/api/student/onboarding/route";
import { GET as journeyGet } from "@/app/api/student/journey/route";
import { POST as aiChatPost } from "@/app/api/ai/chat/route";
import {
  GET as milestonesGet,
  POST as milestonesPost,
  PATCH as milestonesPatch,
} from "@/app/api/projects/[id]/milestones/route";
import { GET as teamsGet, POST as teamsPost } from "@/app/api/teams/route";
import { POST as teamMemberJoin, DELETE as teamMemberLeave } from "@/app/api/teams/[id]/members/route";
import { GET as teamTasksGet, POST as teamTasksPost, PATCH as teamTasksPatch } from "@/app/api/teams/[id]/tasks/route";
import { GET as teamReviewsGet, POST as teamReviewsPost } from "@/app/api/teams/[id]/reviews/route";
import { GET as recommendedMentorsGet } from "@/app/api/mentors/recommended/route";
import {
  syncAssessmentReadiness,
  syncProjectApprovalReadiness,
} from "@/server/career/readiness-sync";

const P6_STU = "usr-p6-student";
const P6_PEER = "usr-p6-peer";
const P6_MENTOR_MATCH = "usr-p6-mentor-match";
const P6_MENTOR_OTHER = "usr-p6-mentor-other";
const P6_COURSE = "crs-p6-backend";
const P6_PROJECT = "proj-p6-ledger";
const P6_MS_1 = "ms-p6-1";

function jsonReq(url: string, method = "GET", body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function asActor(actor: "student" | "peer" | "mentorMatch") {
  const map = {
    student: {
      id: P6_STU,
      name: "Farhan Career",
      email: "farhan.p6@qbitx.test",
      role: "student",
    },
    peer: {
      id: P6_PEER,
      name: "Maliha Peer",
      email: "maliha.p6@qbitx.test",
      role: "student",
    },
    mentorMatch: {
      id: P6_MENTOR_MATCH,
      name: "Dr. Tariq Systems",
      email: "tariq.p6@qbitx.test",
      role: "mentor",
    },
  }[actor];

  const ctx = {
    session: { id: `sess-p6-${actor}`, userId: map.id },
    user: { ...map, status: "active" },
  };
  authMocks.getServerSession.mockResolvedValue(ctx);
  authMocks.requireUser.mockResolvedValue(ctx);
  authMocks.requireMentor.mockResolvedValue(ctx);
  authMocks.requireRole.mockResolvedValue(ctx);
  authMocks.requireAdmin.mockResolvedValue(ctx);
  return ctx;
}

describe("Phase 6 Connected Student-to-Industry Career Engine (v1.7.0)", () => {
  beforeAll(async () => {
    let alreadyMigrated = false;
    try {
      await db.select({ id: schema.careerRoleBlueprints.id }).from(schema.careerRoleBlueprints).limit(1);
      await db.select({ targetRoleSlug: schema.studentProfiles.targetRoleSlug }).from(schema.studentProfiles).limit(1);
      alreadyMigrated = true;
    } catch {
      alreadyMigrated = false;
    }

    if (!alreadyMigrated) {
      const client = getRawClient();
      const migDir = path.join(process.cwd(), "src/server/db/migrations");
      for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
        const sqlContent = fs.readFileSync(path.join(migDir, file), "utf-8");
        for (const stmt of sqlContent.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
          try {
            await client.exec(stmt);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "";
            if (!msg.includes("already exists") && !msg.includes("duplicate")) throw err;
          }
        }
      }
    }

    await db
      .insert(schema.users)
      .values([
        { id: P6_STU, name: "Farhan Career", email: "farhan.p6@qbitx.test", role: "student", status: "active" },
        { id: P6_PEER, name: "Maliha Peer", email: "maliha.p6@qbitx.test", role: "student", status: "active" },
        { id: P6_MENTOR_MATCH, name: "Dr. Tariq Systems", email: "tariq.p6@qbitx.test", role: "mentor", status: "active" },
        { id: P6_MENTOR_OTHER, name: "Sara Art", email: "sara.p6@qbitx.test", role: "mentor", status: "active" },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.mentorProfiles)
      .values([
        {
          id: "mprof-p6-match",
          userId: P6_MENTOR_MATCH,
          fullName: "Dr. Tariq Systems",
          headline: "Principal Backend & Distributed Systems Architect",
          bio: "Specializes in PostgreSQL, ACID double-entry ledgers, Microservices, Concurrency, and Algorithms.",
          expertise: ["PostgreSQL", "Cloud Microservices", "Algorithms", "System Design"],
          company: "BUET / bKash Architecture Lab",
          yearsOfExperience: 10,
          rating: "4.95",
          isApproved: true,
        },
        {
          id: "mprof-p6-other",
          userId: P6_MENTOR_OTHER,
          fullName: "Sara Art",
          headline: "3D Motion Illustrator",
          bio: "Teaches Blender shading and typography design.",
          expertise: ["Blender", "Typography"],
          company: "Creative Studio",
          yearsOfExperience: 2,
          rating: "4.50",
          isApproved: true,
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.officeHourSessions)
      .values({
        id: "oh-p6-slot-1",
        mentorId: P6_MENTOR_MATCH,
        mentorName: "Dr. Tariq Systems",
        title: "Backend & PostgreSQL Architecture Clinic",
        topic: "ACID Transactions & Query Tuning",
        startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 30 * 60 * 1000),
        status: "available",
      })
      .onConflictDoNothing();

    await db
      .insert(schema.tracks)
      .values({
        id: "trk-p6-sys",
        slug: "cloud-systems",
        title: "Cloud Systems Track",
        description: "Backend & distributed systems.",
        isPublished: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.courses)
      .values({
        id: P6_COURSE,
        slug: "p6-cloud-backend",
        title: "Cloud Backend & PostgreSQL Architecture",
        trackId: "trk-p6-sys",
        instructorId: P6_MENTOR_MATCH,
        category: "Data Engineering",
        difficulty: "intermediate",
        isPublished: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.projects)
      .values({
        id: P6_PROJECT,
        slug: "p6-fintech-ledger",
        title: "Distributed Fintech Double-Entry Ledger",
        description: "Build an ACID transactional payment ledger with idempotent webhooks.",
        difficulty: "intermediate",
        technologies: ["PostgreSQL & Drizzle ORM", "Cloud Microservices & Security", "TypeScript"],
        starterRepoUrl: "https://github.com/qbitx/p6-ledger-starter",
        estimatedHours: 24,
        isPublished: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.projectMilestones)
      .values({
        id: P6_MS_1,
        projectId: P6_PROJECT,
        title: "Milestone 1: Double-Entry Journal Schema",
        description: "Model immutable debit/credit ledger rows.",
        orderIndex: 1,
        requirements: ["Add transactional lock check", "Write Vitest balance assertion"],
      })
      .onConflictDoNothing();

    await db
      .insert(schema.projectEnrollments)
      .values({
        id: "penr-p6-stu",
        userId: P6_STU,
        projectId: P6_PROJECT,
        status: "in_progress",
        currentMilestone: 1,
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("1. Onboarding Diagnostic generates baseline Readiness %, Skill Gaps, Academic Bridge & Journey Snapshot", async () => {
    asActor("student");

    const getRes = await onboardingGet(
      jsonReq("http://localhost:3000/api/student/onboarding?roleSlug=backend-systems-engineer")
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.diagnosticQuestions.length).toBeGreaterThanOrEqual(4);

    const postRes = await onboardingPost(
      jsonReq("http://localhost:3000/api/student/onboarding", "POST", {
        university: "NDUB",
        department: "CSE",
        academicYear: "3rd Year",
        experienceLevel: "intermediate",
        targetRoleSlug: "backend-systems-engineer",
        academicSubjects: ["Database Management Systems (DBMS)", "Operating Systems"],
        selectedSkills: ["PostgreSQL"],
        diagnosticAnswers: {
          "diag-be-1": 0,
          "diag-be-2": 1,
          "diag-be-3": 0,
          "diag-be-4": 1,
        },
        weeklyHours: "15",
      })
    );
    expect(postRes.status).toBe(200);
    const postJson = await postRes.json();
    expect(postJson.data.diagnosticScore).toBe(100);
    expect(postJson.data.blueprintTitle).toBe("Backend Systems Engineer");
    expect(postJson.data.readinessScore).toBeGreaterThan(20);
    expect(postJson.data.skillGaps.length).toBeGreaterThan(0);

    const journeyRes = await journeyGet();
    expect(journeyRes.status).toBe(200);
    const journeyJson = await journeyRes.json();
    expect(journeyJson.data.targetRole.slug).toBe("backend-systems-engineer");
    expect(journeyJson.data.academicBridge.some((a: { completed: boolean }) => a.completed)).toBe(true);
    expect(journeyJson.data.nextBestStep.ctaLabel).toBeTruthy();
  });

  it("2. Readiness Sync upgrades skills and promotes mentor-approved projects to verified portfolio", async () => {
    await syncAssessmentReadiness({
      userId: P6_STU,
      assessmentId: "asm-p6-1",
      courseId: P6_COURSE,
      score: 91,
    });

    await db
      .insert(schema.projectSubmissions)
      .values({
        id: "sub-p6-1",
        projectId: P6_PROJECT,
        userId: P6_STU,
        githubRepoUrl: "https://github.com/farhan/p6-fintech-ledger",
        liveDemoUrl: "https://p6-ledger.vercel.app",
        status: "reviewed",
      })
      .onConflictDoNothing();

    await syncProjectApprovalReadiness({
      userId: P6_STU,
      projectId: P6_PROJECT,
      reviewerName: "Dr. Tariq Systems",
      score: 94,
    });

    const skills = await db
      .select()
      .from(schema.skillAssessments)
      .where(eq(schema.skillAssessments.userId, P6_STU));
    expect(skills.some((s) => s.verificationStatus === "mentor_endorsed" || s.verificationStatus === "quiz_verified")).toBe(true);

    const portfolio = await db
      .select()
      .from(schema.portfolioItems)
      .where(eq(schema.portfolioItems.userId, P6_STU));
    expect(portfolio.some((p) => p.title.includes("Distributed Fintech Double-Entry Ledger"))).toBe(true);
  });

  it("3. Context-Aware AI Tutor honors Socratic Debug & Career Coach modes", async () => {
    asActor("student");

    const debugRes = await aiChatPost(
      jsonReq("http://localhost:3000/api/ai/chat", "POST", {
        prompt: "Why does my binary search fail?",
        mode: "socratic_debug",
        provider: "demo",
        context: {
          lessonTitle: "Binary Search Lab",
          codeContext: "function search(nums) { for (let i = 0; i <= nums.length; i++) {} }",
          testError: "Runtime Error: expected 2, got undefined",
        },
      })
    );
    expect(debugRes.status).toBe(200);
    const debugJson = await debugRes.json();
    expect(debugJson.data.content).toContain("Socratic Debugging Guide");
    expect(debugJson.data.content).toContain("Guiding Question:");

    const coachRes = await aiChatPost(
      jsonReq("http://localhost:3000/api/ai/chat", "POST", {
        prompt: "How should I explain ledger idempotency in an interview?",
        mode: "career_coach",
        provider: "demo",
      })
    );
    expect(coachRes.status).toBe(200);
    const coachJson = await coachRes.json();
    expect(coachJson.data.content).toContain("Career & Interview Bridge");
  });

  it("4. Guided Project Milestones track student deliverables and mentor rubric approval", async () => {
    asActor("student");
    const submitRes = await milestonesPost(
      jsonReq(`http://localhost:3000/api/projects/${P6_PROJECT}/milestones`, "POST", {
        milestoneId: P6_MS_1,
        checklistCompleted: ["Add transactional lock check"],
        prUrl: "https://github.com/farhan/p6-fintech-ledger/pull/3",
        submissionNotes: "Implemented advisory lock for transfer mutations.",
        submitForReview: true,
      }),
      { params: Promise.resolve({ id: P6_PROJECT }) }
    );
    expect(submitRes.status).toBe(200);

    asActor("mentorMatch");
    const patchRes = await milestonesPatch(
      jsonReq(`http://localhost:3000/api/projects/${P6_PROJECT}/milestones`, "PATCH", {
        milestoneId: P6_MS_1,
        studentId: P6_STU,
        status: "approved",
        mentorFeedback: "Excellent transactional rollback handling and Vitest assertions.",
      }),
      { params: Promise.resolve({ id: P6_PROJECT }) }
    );
    expect(patchRes.status).toBe(200);

    asActor("student");
    const listRes = await milestonesGet(
      jsonReq(`http://localhost:3000/api/projects/${P6_PROJECT}/milestones`),
      { params: Promise.resolve({ id: P6_PROJECT }) }
    );
    const listJson = await listRes.json();
    expect(listJson.data[0].progress.status).toBe("approved");
    expect(listJson.data[0].progress.reviewedBy).toBe("Dr. Tariq Systems");
  });

  it("5. Collaborative Engineering Squads manage membership, Kanban tasks & peer reviews", async () => {
    asActor("student");
    const createTeamRes = await teamsPost(
      jsonReq("http://localhost:3000/api/teams", "POST", {
        name: "Team Padma Distributed",
        projectId: P6_PROJECT,
        projectTitle: "Distributed Fintech Double-Entry Ledger",
        repoUrl: "https://github.com/farhan/padma-squad",
      })
    );
    expect(createTeamRes.status).toBe(201);
    const teamId = (await createTeamRes.json()).data.id as string;

    asActor("peer");
    const joinRes = await teamMemberJoin(
      jsonReq(`http://localhost:3000/api/teams/${teamId}/members`, "POST", { role: "QA & Security" }),
      { params: Promise.resolve({ id: teamId }) }
    );
    expect(joinRes.status).toBe(200);
    expect((await joinRes.json()).data.members.length).toBe(2);

    const taskCreateRes = await teamTasksPost(
      jsonReq(`http://localhost:3000/api/teams/${teamId}/tasks`, "POST", {
        title: "Add concurrency replay test",
        prUrl: "https://github.com/farhan/padma-squad/pull/4",
      }),
      { params: Promise.resolve({ id: teamId }) }
    );
    expect(taskCreateRes.status).toBe(201);
    const taskId = (await taskCreateRes.json()).data.id as string;

    const taskPatchRes = await teamTasksPatch(
      jsonReq(`http://localhost:3000/api/teams/${teamId}/tasks`, "PATCH", {
        taskId,
        status: "done",
      }),
      { params: Promise.resolve({ id: teamId }) }
    );
    expect(taskPatchRes.status).toBe(200);

    const [teamAfterTask] = await db
      .select()
      .from(schema.capstoneTeams)
      .where(eq(schema.capstoneTeams.id, teamId));
    expect(teamAfterTask.progressPercent).toBe(100);

    const reviewRes = await teamReviewsPost(
      jsonReq(`http://localhost:3000/api/teams/${teamId}/reviews`, "POST", {
        taskId,
        rating: 5,
        comment: "Clean idempotency test case and deterministic assertions.",
      }),
      { params: Promise.resolve({ id: teamId }) }
    );
    expect(reviewRes.status).toBe(201);

    const reviewsList = await (
      await teamReviewsGet(jsonReq(`http://localhost:3000/api/teams/${teamId}/reviews`), {
        params: Promise.resolve({ id: teamId }),
      })
    ).json();
    expect(reviewsList.data.length).toBe(1);

    const tasksList = await (
      await teamTasksGet(jsonReq(`http://localhost:3000/api/teams/${teamId}/tasks`), {
        params: Promise.resolve({ id: teamId }),
      })
    ).json();
    expect(tasksList.data.length).toBe(1);

    const teamsAll = await (await teamsGet()).json();
    expect(teamsAll.data.some((t: { id: string }) => t.id === teamId)).toBe(true);

    const leaveRes = await teamMemberLeave(
      jsonReq(`http://localhost:3000/api/teams/${teamId}/members`, "DELETE"),
      { params: Promise.resolve({ id: teamId }) }
    );
    expect(leaveRes.status).toBe(200);
    const remainingMembers = await db
      .select()
      .from(schema.capstoneTeamMembers)
      .where(and(eq(schema.capstoneTeamMembers.teamId, teamId), eq(schema.capstoneTeamMembers.userId, P6_PEER)));
    expect(remainingMembers.length).toBe(0);
  });

  it("6. Intelligent Mentor Matcher ranks relevant mentors with open office hours first", async () => {
    asActor("student");
    const recRes = await recommendedMentorsGet();
    expect(recRes.status).toBe(200);
    const recJson = await recRes.json();

    const recs = recJson.data.recommendations as Array<{
      userId: string;
      matchScore: number;
      matchReasons: string[];
    }>;
    expect(recs.length).toBeGreaterThanOrEqual(2);
    const topIdx = recs.findIndex((r) => r.userId === P6_MENTOR_MATCH);
    const otherIdx = recs.findIndex((r) => r.userId === P6_MENTOR_OTHER);
    expect(topIdx).toBeGreaterThanOrEqual(0);
    expect(otherIdx).toBeGreaterThan(topIdx);
    expect(recs[topIdx].matchScore).toBeGreaterThan(recs[otherIdx].matchScore);
    expect(recs[topIdx].matchReasons.some((r) => r.includes("office-hour") || r.includes("Covers skill gap"))).toBe(true);
  });
});
