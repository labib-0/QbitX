import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";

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
import { ForbiddenError, UnauthorizedError } from "@/server/auth/session";
import { GET as liveHealthGet } from "@/app/api/health/live/route";
import { POST as onboardingPost } from "@/app/api/student/onboarding/route";
import { GET as journeyGet } from "@/app/api/student/journey/route";
import { GET as dashboardGet } from "@/app/api/student/dashboard/route";
import { GET as careerGet } from "@/app/api/career/route";
import { GET as recommendedMentorsGet } from "@/app/api/mentors/recommended/route";
import { GET as mentorMilestonesGet } from "@/app/api/mentor/milestones/route";
import {
  POST as projectMilestonesPost,
  PATCH as projectMilestonesPatch,
} from "@/app/api/projects/[id]/milestones/route";

const P7_COLDSTART = "usr-p7-coldstart";
const P7_STU = "usr-p7-student";
const P7_MENTOR = "usr-p7-mentor";
const P7_PROJECT = "proj-p7-loop";
const P7_MS_1 = "ms-p7-1";

function jsonReq(url: string, method = "GET", body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function asActor(actor: "coldstart" | "student" | "mentor" | "anon") {
  if (actor === "anon") {
    authMocks.getServerSession.mockResolvedValue(null);
    authMocks.requireUser.mockRejectedValue(new UnauthorizedError("Authentication required"));
    authMocks.requireMentor.mockRejectedValue(new UnauthorizedError("Authentication required"));
    authMocks.requireAdmin.mockRejectedValue(new UnauthorizedError("Authentication required"));
    authMocks.requireRole.mockRejectedValue(new UnauthorizedError("Authentication required"));
    return null;
  }

  const map = {
    coldstart: {
      id: P7_COLDSTART,
      name: "Tanvir Fresh",
      email: "tanvir.coldstart.p7@qbitx.test",
      role: "student",
    },
    student: {
      id: P7_STU,
      name: "Nabila Capstone",
      email: "nabila.p7@qbitx.test",
      role: "student",
    },
    mentor: {
      id: P7_MENTOR,
      name: "Dr. Arif Reviewer",
      email: "arif.mentor.p7@qbitx.test",
      role: "mentor",
    },
  }[actor];

  const ctx = {
    session: { id: `sess-p7-${actor}`, userId: map.id },
    user: { ...map, status: "active" },
  };

  authMocks.getServerSession.mockResolvedValue(ctx);
  authMocks.requireUser.mockResolvedValue(ctx);
  authMocks.requireRole.mockImplementation(async (allowedRoles: string[]) => {
    if (!allowedRoles.includes(map.role)) {
      throw new ForbiddenError("Insufficient permissions");
    }
    return ctx;
  });

  if (map.role === "mentor") {
    authMocks.requireMentor.mockResolvedValue(ctx);
  } else {
    authMocks.requireMentor.mockRejectedValue(new ForbiddenError("Mentor privileges required"));
  }
  authMocks.requireAdmin.mockRejectedValue(new ForbiddenError("Admin privileges required"));

  return ctx;
}

describe("Phase 7 Cold-Start Hardening, Liveness Probe & Mentor Milestone Loop (v1.8.0)", () => {
  beforeAll(async () => {
    let alreadyMigrated = false;
    try {
      await db.select({ id: schema.careerRoleBlueprints.id }).from(schema.careerRoleBlueprints).limit(1);
      await db
        .select({ targetRoleSlug: schema.studentProfiles.targetRoleSlug })
        .from(schema.studentProfiles)
        .limit(1);
      alreadyMigrated = true;
    } catch {
      alreadyMigrated = false;
    }

    if (!alreadyMigrated) {
      const client = getRawClient();
      const migDir = path.join(process.cwd(), "src/server/db/migrations");
      for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
        const sqlContent = fs.readFileSync(path.join(migDir, file), "utf-8");
        for (const stmt of sqlContent
          .split("--> statement-breakpoint")
          .map((s) => s.trim())
          .filter(Boolean)) {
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
        {
          id: P7_COLDSTART,
          name: "Tanvir Fresh",
          email: "tanvir.coldstart.p7@qbitx.test",
          role: "student",
          status: "active",
        },
        {
          id: P7_STU,
          name: "Nabila Capstone",
          email: "nabila.p7@qbitx.test",
          role: "student",
          status: "active",
        },
        {
          id: P7_MENTOR,
          name: "Dr. Arif Reviewer",
          email: "arif.mentor.p7@qbitx.test",
          role: "mentor",
          status: "active",
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.mentorProfiles)
      .values({
        id: "mprof-p7-arif",
        userId: P7_MENTOR,
        fullName: "Dr. Arif Reviewer",
        headline: "Staff Systems & PostgreSQL Engineer",
        bio: "Mentors backend architecture, Drizzle migrations, and milestone delivery.",
        expertise: ["PostgreSQL", "TypeScript", "System Design"],
        company: "Dhaka Systems Lab",
        yearsOfExperience: 9,
        rating: "4.92",
        isApproved: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.projects)
      .values({
        id: P7_PROJECT,
        slug: "p7-milestone-gateway",
        title: "Resilient API Rate Limiter & Gateway",
        description: "Build a token-bucket rate limiter backed by PostgreSQL and telemetry logs.",
        difficulty: "intermediate",
        technologies: ["TypeScript", "PostgreSQL"],
        starterRepoUrl: "https://github.com/qbitx/p7-gateway-starter",
        estimatedHours: 16,
        isPublished: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.projectMilestones)
      .values({
        id: P7_MS_1,
        projectId: P7_PROJECT,
        title: "Milestone 1: Token Bucket Persistence Schema",
        description: "Create atomic bucket quota checks and HTTP Retry-After headers.",
        orderIndex: 1,
        requirements: ["Schema migration", "Unit tests with Retry-After verification"],
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await db.delete(schema.studentProfiles).where(eq(schema.studentProfiles.userId, P7_COLDSTART));
    await db.delete(schema.studentMilestoneProgress).where(eq(schema.studentMilestoneProgress.projectId, P7_PROJECT));
    await db.delete(schema.projectEnrollments).where(eq(schema.projectEnrollments.projectId, P7_PROJECT));
    await db.delete(schema.notifications).where(eq(schema.notifications.userId, P7_STU));
    await db.delete(schema.skillAssessments).where(eq(schema.skillAssessments.userId, P7_STU));
    await db.delete(schema.portfolioItems).where(eq(schema.portfolioItems.userId, P7_STU));
    await closeDb();
  });

  it("1. Zero-DB liveness probe (/api/health/live) returns HTTP 200 and finite uptime", async () => {
    const res = await liveHealthGet();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(typeof json.timestamp).toBe("string");
    expect(typeof json.uptimeSeconds).toBe("number");
    expect(Number.isFinite(json.uptimeSeconds)).toBe(true);
    expect(json.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it("2. Cold-start brand-new user receives safe HTTP 200 responses with 0% readiness and zero NaN values", async () => {
    asActor("coldstart");

    // Simulate signup-time profile initialization (initialSetupOnly: true) — must keep 0% readiness & diagnostic incomplete
    const initProfRes = await onboardingPost(
      jsonReq("http://localhost:3000/api/student/onboarding", "POST", {
        initialSetupOnly: true,
        university: "BUET",
        department: "CSE",
        academicYear: "2nd Year",
        experienceLevel: "beginner",
        track: "Web & AI Engineering",
      })
    );
    expect(initProfRes.status).toBe(200);

    const [journeyRes, dashRes, careerRes, mentorRecRes] = await Promise.all([
      journeyGet(),
      dashboardGet(),
      careerGet(),
      recommendedMentorsGet(),
    ]);

    expect(journeyRes.status).toBe(200);
    expect(dashRes.status).toBe(200);
    expect(careerRes.status).toBe(200);
    expect(mentorRecRes.status).toBe(200);

    const journeyJson = await journeyRes.json();
    const journey = journeyJson.data;
    expect(journey.readinessScore).toBe(0);
    expect(Number.isFinite(journey.readinessScore)).toBe(true);
    expect(journey.diagnosticSummary.completed).toBe(false);
    expect(journey.nextBestStep.stepKey).toBe("diagnostic");
    expect(journey.skillGaps.length).toBeGreaterThan(0);

    const dashJson = await dashRes.json();
    const dash = dashJson.data;
    expect(dash.activeCourses).toEqual([]);
    expect(dash.recentCourse).toBeNull();
    expect(dash.stats.enrolledCoursesCount).toBe(0);
    expect(dash.stats.averageProgressPercent).toBe(0);
    expect(dash.careerSummary.readinessScore).toBe(0);

    const careerJson = await careerRes.json();
    expect(careerJson.data.goals).toEqual([]);
    expect(careerJson.data.skills).toEqual([]);
    expect(careerJson.data.stats.readinessScore).toBe(0);
    expect(careerJson.data.stats.roadmapProgress).toBe(0);
    expect(careerJson.data.stats.avgSkillScore).toBe(0);

    const recJson = await mentorRecRes.json();
    expect(Array.isArray(recJson.data.recommendations)).toBe(true);
  });

  it("3. Student milestone submit -> Mentor queue -> Approve & endorse skills -> Notification + Portfolio loop", async () => {
    // Student cannot read mentor milestone queue
    asActor("student");
    const blockedQueue = await mentorMilestonesGet(
      jsonReq("http://localhost:3000/api/mentor/milestones?status=submitted")
    );
    expect(blockedQueue.status).toBe(403);

    // Student submits Milestone 1 deliverable
    const submitRes = await projectMilestonesPost(
      jsonReq(`http://localhost:3000/api/projects/${P7_PROJECT}/milestones`, "POST", {
        milestoneId: P7_MS_1,
        checklistCompleted: ["Schema migration", "Unit tests with Retry-After verification"],
        prUrl: "https://github.com/nabila-dev/p7-gateway/pull/1",
        submissionNotes: "Implemented sliding-window token bucket with PostgreSQL row lock.",
        submitForReview: true,
      }),
      { params: Promise.resolve({ id: P7_PROJECT }) }
    );
    expect(submitRes.status).toBe(200);
    const submitJson = await submitRes.json();
    expect(submitJson.data.status).toBe("submitted");

    // Student cannot approve their own milestone
    const selfApproveRes = await projectMilestonesPatch(
      jsonReq(`http://localhost:3000/api/projects/${P7_PROJECT}/milestones`, "PATCH", {
        milestoneId: P7_MS_1,
        studentId: P7_STU,
        status: "approved",
        mentorFeedback: "Self approval attempt",
        endorseSkills: true,
      }),
      { params: Promise.resolve({ id: P7_PROJECT }) }
    );
    expect(selfApproveRes.status).toBe(403);

    // Mentor sees submitted milestone in queue
    asActor("mentor");
    const queueRes = await mentorMilestonesGet(
      jsonReq("http://localhost:3000/api/mentor/milestones?status=submitted")
    );
    expect(queueRes.status).toBe(200);
    const queueJson = await queueRes.json();
    const submittedRow = (queueJson.data as Array<{
      projectId: string;
      milestoneId: string;
      studentId: string;
      status: string;
      prUrl: string | null;
    }>).find(
      (r) => r.projectId === P7_PROJECT && r.milestoneId === P7_MS_1 && r.studentId === P7_STU
    );
    expect(submittedRow).toBeDefined();
    expect(submittedRow?.status).toBe("submitted");
    expect(submittedRow?.prUrl).toBe("https://github.com/nabila-dev/p7-gateway/pull/1");

    // Mentor approves milestone and endorses skills
    const approveRes = await projectMilestonesPatch(
      jsonReq(`http://localhost:3000/api/projects/${P7_PROJECT}/milestones`, "PATCH", {
        milestoneId: P7_MS_1,
        studentId: P7_STU,
        status: "approved",
        mentorFeedback: "Solid ACID quota enforcement and clear Retry-After tests.",
        endorseSkills: true,
      }),
      { params: Promise.resolve({ id: P7_PROJECT }) }
    );
    expect(approveRes.status).toBe(200);
    const approveJson = await approveRes.json();
    expect(approveJson.data.status).toBe("approved");
    expect(approveJson.data.reviewedBy).toBe("Dr. Arif Reviewer");

    // Verify mentor queue reflects status change cleanly
    const approvedQueueRes = await mentorMilestonesGet(
      jsonReq("http://localhost:3000/api/mentor/milestones?status=approved")
    );
    expect(approvedQueueRes.status).toBe(200);
    const approvedQueueJson = await approvedQueueRes.json();
    expect(
      (approvedQueueJson.data as Array<{ milestoneId: string; studentId: string }>).some(
        (r) => r.milestoneId === P7_MS_1 && r.studentId === P7_STU
      )
    ).toBe(true);

    // Verify readiness sync upgraded student's skills & auto-promoted verified capstone portfolio
    const [skills, portfolio, notifs] = await Promise.all([
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, P7_STU)),
      db.select().from(schema.portfolioItems).where(eq(schema.portfolioItems.userId, P7_STU)),
      db
        .select()
        .from(schema.notifications)
        .where(
          and(
            eq(schema.notifications.userId, P7_STU),
            eq(schema.notifications.title, "Project Milestone Approved")
          )
        )
        .orderBy(desc(schema.notifications.createdAt)),
    ]);

    expect(skills.some((s) => s.verificationStatus === "mentor_endorsed")).toBe(true);
    expect(portfolio.some((p) => p.title === "Resilient API Rate Limiter & Gateway")).toBe(true);
    expect(notifs.length).toBeGreaterThanOrEqual(1);
    expect(notifs[0].message).toContain("Solid ACID quota enforcement");
  });
});
