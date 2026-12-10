import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";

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
import { UnauthorizedError } from "@/server/auth/session";
import {
  getPublicCatalog,
  getPublicCourseSyllabus,
  getPublicMentorDirectory,
  getSitemapPublicEntities,
} from "@/server/catalog/public-catalog";
import { POST as cronPost, GET as cronGet } from "@/app/api/cron/run/route";
import { GET as sessionsGet, DELETE as sessionsDelete } from "@/app/api/student/sessions/route";
import { POST as passwordPost } from "@/app/api/student/account/password/route";
import { GET as exportGet } from "@/app/api/student/account/export/route";
import { DELETE as accountDelete } from "@/app/api/student/account/route";

const P5_STU = "usr-p5-student";
const P5_MENTOR = "usr-p5-mentor";
const P5_ADMIN = "usr-p5-admin";
const P5_TRACK = "trk-p5-pub";
const P5_CRS_PUB = "crs-p5-public";
const P5_CRS_PRIV = "crs-p5-draft";
const P5_MOD = "mod-p5-1";
const P5_LES = "les-p5-1";
const P5_SESS_CURR = "sess-p5-curr";
const P5_SESS_OTHER = "sess-p5-other";

function jsonReq(url: string, method = "GET", body?: unknown, headers?: Record<string, string>) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function asActor(actor: "student" | "demoStudent" | "admin" | "anon") {
  if (actor === "anon") {
    authMocks.getServerSession.mockResolvedValue(null);
    authMocks.requireUser.mockRejectedValue(new UnauthorizedError("Authentication required"));
    authMocks.requireAdmin.mockRejectedValue(new UnauthorizedError("Authentication required"));
    return null;
  }

  const map = {
    student: {
      id: P5_STU,
      name: "Nadia Privacy",
      email: "nadia.privacy@qbitx.test",
      role: "student",
      sessionId: P5_SESS_CURR,
    },
    demoStudent: {
      id: "usr-student-demo",
      name: "Demo Student",
      email: "student@qbitx.com",
      role: "student",
      sessionId: "sess-demo-stu",
    },
    admin: {
      id: P5_ADMIN,
      name: "Sys Admin",
      email: "admin.p5@qbitx.test",
      role: "super_admin",
      sessionId: "sess-p5-admin",
    },
  }[actor];

  const ctx = {
    session: { id: map.sessionId, userId: map.id },
    user: { id: map.id, name: map.name, email: map.email, role: map.role, status: "active" },
  };
  authMocks.getServerSession.mockResolvedValue(ctx);
  authMocks.requireUser.mockResolvedValue(ctx);
  authMocks.requireAdmin.mockResolvedValue(ctx);
  authMocks.requireMentor.mockResolvedValue(ctx);
  authMocks.requireRole.mockResolvedValue(ctx);
  return ctx;
}

describe("Phase 5 Public Discovery, Scheduled Cron, Account Security & Privacy", () => {
  const origCronSecret = process.env.CRON_SECRET;

  beforeAll(async () => {
    let alreadyMigrated = false;
    try {
      await db.select({ id: schema.cronRuns.id }).from(schema.cronRuns).limit(1);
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

    const passwordHash = await hashPassword("OldPassword123!");

    await db
      .insert(schema.users)
      .values([
        { id: P5_STU, name: "Nadia Privacy", email: "nadia.privacy@qbitx.test", role: "student", status: "active" },
        { id: P5_MENTOR, name: "Prof. Farhan Hasan", email: "farhan.mentor@qbitx.test", role: "mentor", status: "active" },
        { id: P5_ADMIN, name: "Sys Admin", email: "admin.p5@qbitx.test", role: "super_admin", status: "active" },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.accounts)
      .values({
        id: "acc-p5-stu",
        userId: P5_STU,
        accountId: P5_STU,
        providerId: "credential",
        password: passwordHash,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.sessions)
      .values([
        {
          id: P5_SESS_CURR,
          userId: P5_STU,
          token: "secret-session-token-curr-do-not-leak",
          userAgent: "Playwright Chrome Desktop",
          ipAddress: "10.0.0.1",
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
        {
          id: P5_SESS_OTHER,
          userId: P5_STU,
          token: "secret-session-token-other-do-not-leak",
          userAgent: "Mobile Safari",
          ipAddress: "10.0.0.2",
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
        {
          id: "sess-p5-expired",
          userId: P5_STU,
          token: "expired-token-p5",
          expiresAt: new Date(Date.now() - 60 * 60 * 1000),
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.verifications)
      .values({
        id: "verif-p5-expired",
        identifier: "nadia.privacy@qbitx.test",
        value: "expired-verif-token",
        expiresAt: new Date(Date.now() - 60 * 60 * 1000),
      })
      .onConflictDoNothing();

    await db
      .insert(schema.mentorProfiles)
      .values({
        id: "mprof-p5",
        userId: P5_MENTOR,
        fullName: "Prof. Farhan Hasan",
        expertise: ["Distributed Systems", "Rust"],
        yearsOfExperience: 9,
        bio: "Distributed systems faculty & architecture reviewer.",
        companyOrUniversity: "BUET",
        isApproved: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.tracks)
      .values({
        id: P5_TRACK,
        slug: "systems-track-p5",
        title: "Systems Engineering Track",
        isPublished: true,
        orderIndex: 1,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.courses)
      .values([
        {
          id: P5_CRS_PUB,
          slug: "distributed-consensus-p5",
          title: "Distributed Consensus & Raft Lab",
          description: "Master leader election and replicated state machines.",
          category: "Systems",
          difficulty: "advanced",
          requiredTier: "pro",
          trackId: P5_TRACK,
          instructorId: P5_MENTOR,
          instructorName: "Prof. Farhan Hasan",
          durationHours: 16,
          isPublished: true,
        },
        {
          id: P5_CRS_PRIV,
          slug: "unpublished-draft-p5",
          title: "Secret Draft Course",
          category: "Systems",
          difficulty: "beginner",
          isPublished: false,
        },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.modules)
      .values({
        id: P5_MOD,
        courseId: P5_CRS_PUB,
        title: "Module 1: Raft Fundamentals",
        orderIndex: 1,
        isPublished: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.lessons)
      .values({
        id: P5_LES,
        moduleId: P5_MOD,
        courseId: P5_CRS_PUB,
        title: "Lesson 1.1: Leader Election",
        description: "Terms, RequestVote RPCs, and randomized election timeouts.",
        lessonType: "coding",
        durationMinutes: 30,
        contentMarkdown: "SECRET_GATED_MARKDOWN_CONTENT_DO_NOT_LEAK",
        solutionCode: "const SECRET_SOLUTION_KEY = 42;",
        orderIndex: 1,
        isPublished: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.enrollments)
      .values({
        id: "enr-p5-stalled",
        userId: P5_STU,
        courseId: P5_CRS_PUB,
        status: "active",
        progressPercent: 10,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.subscriptionPlans)
      .values({
        id: "plan-pro",
        slug: "pro",
        name: "QbitX Pro",
        tagline: "Pro",
        priceCents: 2900,
        interval: "month",
        features: ["Unlimited AI"],
        entitlements: {
          aiMessagesPerDay: 500,
          mockInterviewsPerMonth: 200,
          maxTeamSeats: 1,
          premiumTracks: true,
          latexCvExport: true,
          codeReviewUnlimited: true,
        },
        sortOrder: 2,
        isActive: true,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.userSubscriptions)
      .values({
        id: "sub-p5-stu",
        userId: P5_STU,
        planId: "plan-pro",
        planSlug: "pro",
        status: "active",
        provider: "demo",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      })
      .onConflictDoNothing();

    await db
      .insert(schema.automationJobs)
      .values({
        id: "job-p5-queued",
        ruleName: "Welcome Digest",
        eventType: "user.registered",
        targetUserId: P5_STU,
        status: "queued",
        attempts: 0,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.officeHourSessions)
      .values({
        id: "oh-p5-soon",
        mentorId: P5_MENTOR,
        mentorName: "Prof. Farhan Hasan",
        title: "Raft Architecture Clinic",
        topic: "Consensus",
        startTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
        endTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
        status: "booked",
        bookedByStudentId: P5_STU,
        bookedByStudentName: "Nadia Privacy",
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    process.env.CRON_SECRET = origCronSecret;
    await closeDb();
  });

  describe("Public Course Catalog, Syllabus Isolation & Mentor Directory", () => {
    it("filters published catalog cleanly and hides unpublished draft courses", async () => {
      const allRes = await getPublicCatalog();
      const ids = allRes.courses.map((c) => c.id);
      expect(ids).toContain(P5_CRS_PUB);
      expect(ids).not.toContain(P5_CRS_PRIV);

      const filtered = await getPublicCatalog({ q: "Raft", difficulty: "advanced", track: P5_TRACK });
      expect(filtered.courses.length).toBe(1);
      expect(filtered.courses[0].requiredTier).toBe("pro");
    });

    it("returns public course syllabus without leaking gated markdown or solution keys", async () => {
      const syllabus = await getPublicCourseSyllabus(P5_CRS_PUB);
      expect(syllabus).not.toBeNull();
      expect(syllabus!.modules.length).toBe(1);
      expect(syllabus!.modules[0].lessons[0].title).toContain("Leader Election");

      const serialized = JSON.stringify(syllabus);
      expect(serialized).not.toContain("SECRET_GATED_MARKDOWN_CONTENT_DO_NOT_LEAK");
      expect(serialized).not.toContain("SECRET_SOLUTION_KEY");

      const draftSyllabus = await getPublicCourseSyllabus(P5_CRS_PRIV);
      expect(draftSyllabus).toBeNull();
    });

    it("lists approved mentors with authored courses and exposes sitemap entities", async () => {
      const dir = await getPublicMentorDirectory({ expertise: "Distributed Systems" });
      const found = dir.mentors.find((m) => m.userId === P5_MENTOR);
      expect(found).toBeDefined();
      expect(found!.courses.some((c) => c.id === P5_CRS_PUB)).toBe(true);

      const entities = await getSitemapPublicEntities();
      expect(entities.courses.some((c) => c.id === P5_CRS_PUB)).toBe(true);
    });
  });

  describe("Scheduled Automation Worker (/api/cron/run)", () => {
    it("enforces bearer secret / admin auth and runs maintenance idempotently", async () => {
      process.env.CRON_SECRET = "test-cron-secret-phase5";
      asActor("anon");

      // Missing auth -> 401
      const unauthRes = await cronPost(jsonReq("http://localhost:3000/api/cron/run", "POST"));
      expect(unauthRes.status).toBe(401);

      // Invalid bearer token -> 401
      const badTokenRes = await cronGet(
        jsonReq("http://localhost:3000/api/cron/run", "GET", undefined, {
          authorization: "Bearer wrong-secret",
        })
      );
      expect(badTokenRes.status).toBe(401);

      // Non-admin student without secret -> 403
      asActor("student");
      const studentRes = await cronPost(jsonReq("http://localhost:3000/api/cron/run", "POST"));
      expect(studentRes.status).toBe(403);

      // First authorized cron run with CRON_SECRET
      asActor("anon");
      const firstRes = await cronPost(
        jsonReq("http://localhost:3000/api/cron/run", "POST", undefined, {
          authorization: "Bearer test-cron-secret-phase5",
        })
      );
      expect(firstRes.status).toBe(200);
      const firstJson = await firstRes.json();
      expect(firstJson.success).toBe(true);
      expect(firstJson.data.processedJobs).toBeGreaterThanOrEqual(1);
      expect(firstJson.data.interventionsCreated).toBeGreaterThanOrEqual(1);
      expect(firstJson.data.remindersSent).toBeGreaterThanOrEqual(1);
      expect(firstJson.data.tokensPruned).toBeGreaterThanOrEqual(2);

      // Second run immediately after -> idempotent: 0 duplicate interventions & 0 duplicate reminders
      const secondRes = await cronGet(
        jsonReq("http://localhost:3000/api/cron/run", "GET", undefined, {
          authorization: "Bearer test-cron-secret-phase5",
        })
      );
      expect(secondRes.status).toBe(200);
      const secondJson = await secondRes.json();
      expect(secondJson.data.processedJobs).toBe(0);
      expect(secondJson.data.interventionsCreated).toBe(0);
      expect(secondJson.data.remindersSent).toBe(0);
    });
  });

  describe("Account Security, Sessions, Data Export & Safe Anonymization", () => {
    it("lists active sessions without token leaks and revokes secondary sessions cleanly", async () => {
      asActor("student");
      const res = await sessionsGet(jsonReq("http://localhost:3000/api/student/sessions", "GET"));
      expect(res.status).toBe(200);
      const bodyStr = await res.text();
      expect(bodyStr).not.toContain("secret-session-token-curr-do-not-leak");
      const json = JSON.parse(bodyStr);
      expect(json.data.some((s: { id: string; isCurrent: boolean }) => s.id === P5_SESS_CURR && s.isCurrent)).toBe(true);

      // Cannot revoke active current session
      const blockCurr = await sessionsDelete(
        jsonReq("http://localhost:3000/api/student/sessions", "DELETE", { sessionId: P5_SESS_CURR })
      );
      expect(blockCurr.status).toBe(400);

      // Revoke secondary session cleanly
      const revRes = await sessionsDelete(
        jsonReq("http://localhost:3000/api/student/sessions", "DELETE", { sessionId: P5_SESS_OTHER })
      );
      expect(revRes.status).toBe(200);
      const remSessions = await db.select().from(schema.sessions).where(eq(schema.sessions.id, P5_SESS_OTHER));
      expect(remSessions.length).toBe(0);
    });

    it("rotates password safely via Better-Auth crypto after verifying current password", async () => {
      asActor("student");

      const badRes = await passwordPost(
        jsonReq("http://localhost:3000/api/student/account/password", "POST", {
          currentPassword: "WrongPassword999!",
          newPassword: "NewSecurePassword123!",
        })
      );
      expect(badRes.status).toBe(400);

      const okRes = await passwordPost(
        jsonReq("http://localhost:3000/api/student/account/password", "POST", {
          currentPassword: "OldPassword123!",
          newPassword: "NewSecurePassword123!",
        })
      );
      expect(okRes.status).toBe(200);

      const updatedAcc = await db
        .select({ password: schema.accounts.password })
        .from(schema.accounts)
        .where(eq(schema.accounts.id, "acc-p5-stu"));
      const validNew = await verifyPassword({
        password: "NewSecurePassword123!",
        hash: updatedAcc[0].password!,
      });
      expect(validNew).toBe(true);
    });

    it("exports user data archive cleanly without exposing credential hashes or session tokens", async () => {
      asActor("student");
      const res = await exportGet(jsonReq("http://localhost:3000/api/student/account/export", "GET"));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-disposition")).toContain(`qbitx-data-export-${P5_STU}.json`);
      const text = await res.text();
      expect(text).toContain("nadia.privacy@qbitx.test");
      expect(text).toContain(P5_CRS_PUB);
      expect(text).not.toContain("secret-session-token");
      expect(text).not.toContain("NewSecurePassword123!");
    });

    it("requires DELETE confirmation, blocks seeded demo account in Demo Mode, and safely anonymizes real accounts", async () => {
      // Missing confirmation -> 400
      asActor("student");
      const noConfirm = await accountDelete(
        jsonReq("http://localhost:3000/api/student/account", "DELETE", { confirmText: "WRONG" })
      );
      expect(noConfirm.status).toBe(400);

      // Demo account guard -> 403
      asActor("demoStudent");
      const demoBlocked = await accountDelete(
        jsonReq("http://localhost:3000/api/student/account", "DELETE", { confirmText: "DELETE" })
      );
      expect(demoBlocked.status).toBe(403);

      // Real user confirmed deletion -> 200, cancels subscription, removes creds/sessions, anonymizes user, clears cookies
      asActor("student");
      const okDel = await accountDelete(
        jsonReq("http://localhost:3000/api/student/account", "DELETE", { confirmText: "DELETE" })
      );
      expect(okDel.status).toBe(200);
      expect(okDel.headers.get("set-cookie")).toContain("better-auth.session_token=");

      const [anonUser] = await db.select().from(schema.users).where(eq(schema.users.id, P5_STU));
      expect(anonUser.status).toBe("deleted");
      expect(anonUser.email).toContain("@anonymized.local");

      const [canceledSub] = await db
        .select()
        .from(schema.userSubscriptions)
        .where(eq(schema.userSubscriptions.id, "sub-p5-stu"));
      expect(canceledSub.status).toBe("canceled");

      const remainingAccounts = await db.select().from(schema.accounts).where(eq(schema.accounts.userId, P5_STU));
      expect(remainingAccounts.length).toBe(0);
    });
  });
});
