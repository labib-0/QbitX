import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";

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

import { getRawClient, db, schema } from "@/server/db";
import { GET as adminHealthGet } from "@/app/api/admin/health/route";
import { GET as adminAuditGet } from "@/app/api/admin/audit/route";
import { GET as adminOrgsGet, POST as adminOrgsPost, PATCH as adminOrgsPatch } from "@/app/api/admin/organizations/route";
import { GET as adminCoursesGet, PATCH as adminCoursesPatch } from "@/app/api/admin/courses/route";
import { GET as adminModerationGet, PATCH as adminModerationPatch } from "@/app/api/admin/moderation/route";
import { GET as adminSettingsGet, PATCH as adminSettingsPatch } from "@/app/api/admin/settings/route";
import { POST as adminBroadcastPost } from "@/app/api/admin/broadcasts/route";

import { GET as mentorMessagesGet, POST as mentorMessagesPost } from "@/app/api/mentor/messages/route";
import { GET as mentorCalGet, POST as mentorCalPost, PATCH as mentorCalPatch, DELETE as mentorCalDelete } from "@/app/api/mentor/calendar/route";
import { GET as mentorCertsGet, POST as mentorCertsPost } from "@/app/api/mentor/certificates/route";
import { GET as mentorAnnGet, POST as mentorAnnPost, PATCH as mentorAnnPatch } from "@/app/api/mentor/announcements/route";
import { GET as mentorTeamsGet, PATCH as mentorTeamsPatch } from "@/app/api/mentor/teams/route";
import { GET as mentorInterventionsGet, POST as mentorInterventionsPost } from "@/app/api/mentor/interventions/route";

import { GET as supportGet, POST as supportPost, PATCH as supportPatch } from "@/app/api/support/route";
import { GET as careerGet, POST as careerPost, PATCH as careerPatch } from "@/app/api/career/route";
import { GET as githubGet, POST as githubPost } from "@/app/api/github/route";
import { GET as searchGet } from "@/app/api/search/route";
import { GET as studentDashGet } from "@/app/api/student/dashboard/route";
import { GET as studentCertsGet } from "@/app/api/student/certificates/route";
import { GET as studentNotifGet, POST as studentNotifPost } from "@/app/api/student/notifications/route";
import { GET as workspaceEventsGet, POST as workspaceEventsPost } from "@/app/api/workspace/events/route";
import { GET as automationJobsGet, POST as automationJobsPost } from "@/app/api/automation/jobs/route";
import { AIProviderFactory } from "@/services/ai/AIProviderFactory";

const STU_ID = "usr-p2-student";
const MNT_ID = "usr-p2-mentor";
const ADM_ID = "usr-p2-admin";
const CRS_ID = "crs-p2-test";

function req(url: string, method = "GET", body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function makeCtx(id: string, name: string, role: "student" | "mentor" | "super_admin") {
  return {
    session: { id: `sess-${id}` },
    user: { id, name, email: `${id}@qbitx.test`, role, status: "active" },
  };
}

function asRole(role: "student" | "mentor" | "super_admin") {
  const ctx =
    role === "student"
      ? makeCtx(STU_ID, "Jeifer Gomes", "student")
      : role === "mentor"
      ? makeCtx(MNT_ID, "Dr. Tariqul Islam", "mentor")
      : makeCtx(ADM_ID, "Platform Admin", "super_admin");

  authMocks.getServerSession.mockResolvedValue(ctx);
  authMocks.requireUser.mockResolvedValue(ctx);
  authMocks.requireMentor.mockResolvedValue(ctx);
  authMocks.requireAdmin.mockResolvedValue(ctx);
  authMocks.requireRole.mockResolvedValue(ctx);
  return ctx;
}

describe("Phase 2 & 3 Full-Stack APIs, Multi-Provider AI & Automation Suite", () => {
  beforeAll(async () => {
    const client = getRawClient();
    const migDir = path.join(process.cwd(), "src/server/db/migrations");
    for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
      const sqlContent = fs.readFileSync(path.join(migDir, file), "utf-8");
      for (const stmt of sqlContent.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
        try {
          await client.exec(stmt);
        } catch (err: any) {
          if (!err.message?.includes("already exists") && !err.message?.includes("duplicate")) throw err;
        }
      }
    }

    await db.insert(schema.users).values([
      { id: STU_ID, name: "Jeifer Gomes", email: `${STU_ID}@qbitx.test`, role: "student", status: "active" },
      { id: MNT_ID, name: "Dr. Tariqul Islam", email: `${MNT_ID}@qbitx.test`, role: "mentor", status: "active" },
      { id: ADM_ID, name: "Platform Admin", email: `${ADM_ID}@qbitx.test`, role: "super_admin", status: "active" },
    ]).onConflictDoNothing();

    await db.insert(schema.studentProfiles).values({
      id: "sp-p2-stu",
      userId: STU_ID,
      university: "NDUB Bangladesh",
      track: "Full-Stack & AI",
      graduationYear: 2027,
      xp: 100,
    }).onConflictDoNothing();

    await db.insert(schema.courses).values({
      id: CRS_ID,
      slug: "p2-distributed-systems",
      title: "Distributed Systems & Drizzle Architecture",
      description: "Production systems architecture test course",
      category: "Cloud Systems",
      difficulty: "intermediate",
      instructorId: MNT_ID,
      instructorName: "Dr. Tariqul Islam",
      isPublished: false,
      status: "draft",
    }).onConflictDoNothing();

    await db.insert(schema.enrollments).values({
      id: "enr-p2-1",
      userId: STU_ID,
      courseId: CRS_ID,
      progressPercent: 40,
      status: "active",
    }).onConflictDoNothing();

    await db.insert(schema.moderationReports).values({
      id: "mod-p2-1",
      targetType: "discussion",
      targetId: "disc-test",
      targetTitle: "Flagged Discussion Snippet",
      reportedUserId: STU_ID,
      reportedUserName: "Jeifer Gomes",
      reason: "Verification required",
      severity: "medium",
      status: "pending",
    }).onConflictDoNothing();

    await db.insert(schema.capstoneTeams).values({
      id: "team-p2-1",
      name: "Team Padma",
      projectTitle: "Dhaka Metro Transit Engine",
      mentorId: MNT_ID,
      progressPercent: 72,
      status: "on_track",
    }).onConflictDoNothing();
  });

  afterAll(async () => {
    const client = getRawClient();
    if (client && typeof client.close === "function") await client.close();
    const g = globalThis as any;
    delete g.__qbitx_db_instance;
    delete g.__qbitx_raw_client;
    delete g.__qbitx_pglite_client;
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Admin Governance: health, settings, broadcasts, organizations, courses, moderation & audit logs", async () => {
    asRole("super_admin");

    const healthRes = await adminHealthGet();
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.data.database.connected).toBe(true);

    // Feature flags + fixed auditLogs bug
    const settingsGet = await adminSettingsGet();
    expect(settingsGet.status).toBe(200);
    const flagId = (await settingsGet.json()).data[0].id;
    const settingsPatch = await adminSettingsPatch(
      req("http://localhost/api/admin/settings", "PATCH", { id: flagId, isEnabled: false })
    );
    expect(settingsPatch.status).toBe(200);

    // Broadcast + fixed auditLogs bug
    const bcRes = await adminBroadcastPost(
      req("http://localhost/api/admin/broadcasts", "POST", {
        title: "Exam Schedule Update",
        message: "Final capstone demos start Thursday 6 PM.",
        audience: "students",
        type: "info",
      })
    );
    expect(bcRes.status).toBe(200);

    // Organizations create & update
    const orgPost = await adminOrgsPost(
      req("http://localhost/api/admin/organizations", "POST", {
        name: "BUET CSE Lab",
        type: "research_lab",
        activeSeats: 120,
      })
    );
    expect(orgPost.status).toBe(201);
    const orgId = (await orgPost.json()).data.id;
    const orgPatch = await adminOrgsPatch(
      req("http://localhost/api/admin/organizations", "PATCH", { id: orgId, status: "suspended" })
    );
    expect(orgPatch.status).toBe(200);
    expect((await adminOrgsGet()).status).toBe(200);

    // Course publish & feature
    const crsPatch = await adminCoursesPatch(
      req("http://localhost/api/admin/courses", "PATCH", { id: CRS_ID, action: "publish" })
    );
    expect(crsPatch.status).toBe(200);
    expect((await crsPatch.json()).data.isPublished).toBe(true);
    expect((await adminCoursesGet()).status).toBe(200);

    // Moderation warn
    const modPatch = await adminModerationPatch(
      req("http://localhost/api/admin/moderation", "PATCH", { id: "mod-p2-1", action: "warn" })
    );
    expect(modPatch.status).toBe(200);
    expect((await adminModerationGet(req("http://localhost/api/admin/moderation"))).status).toBe(200);

    // Audit trail query & search
    const auditRes = await adminAuditGet(req("http://localhost/api/admin/audit?search=BUET&page=1&limit=10"));
    expect(auditRes.status).toBe(200);
    const auditJson = await auditRes.json();
    expect(auditJson.data.length).toBeGreaterThanOrEqual(1);
  });

  it("Mentor Success: messages, office hours booking, certificates, announcements, teams & interventions", async () => {
    asRole("mentor");

    // 1. Direct Messages
    const dmRes = await mentorMessagesPost(
      req("http://localhost/api/mentor/messages", "POST", {
        recipientId: STU_ID,
        content: "Please check your Drizzle migration scripts.",
      })
    );
    expect(dmRes.status).toBe(201);

    asRole("student");
    const stuThreads = await mentorMessagesGet(req(`http://localhost/api/mentor/messages?peerId=${MNT_ID}`));
    expect(stuThreads.status).toBe(200);
    expect((await stuThreads.json()).data.threads[0].messages.length).toBeGreaterThanOrEqual(1);

    // 2. Office Hours Calendar
    asRole("mentor");
    const start = new Date(Date.now() + 86400_000).toISOString();
    const end = new Date(Date.now() + 90000_000).toISOString();
    const ohCreate = await mentorCalPost(
      req("http://localhost/api/mentor/calendar", "POST", {
        title: "Architecture Clinic",
        topic: "System Design",
        startTime: start,
        endTime: end,
      })
    );
    expect(ohCreate.status).toBe(201);
    const ohId = (await ohCreate.json()).data.id;

    asRole("student");
    const ohBook = await mentorCalPatch(
      req("http://localhost/api/mentor/calendar", "PATCH", { id: ohId, action: "book" })
    );
    expect(ohBook.status).toBe(200);
    expect((await ohBook.json()).data.status).toBe("booked");
    expect((await mentorCalGet()).status).toBe(200);

    // Delete cleanup by mentor
    asRole("mentor");
    const ohDel = await mentorCalDelete(req(`http://localhost/api/mentor/calendar?id=${ohId}`, "DELETE"));
    expect(ohDel.status).toBe(200);

    // 3. Certificates Issuance & Validation
    const certIssue = await mentorCertsPost(
      req("http://localhost/api/mentor/certificates", "POST", {
        action: "issue",
        studentId: STU_ID,
        courseId: CRS_ID,
        title: "Distributed Systems Honors",
        grade: "Distinction (97%)",
      })
    );
    expect(certIssue.status).toBe(201);
    const certJson = await certIssue.json();
    expect(certJson.data.verificationCode).toMatch(/^QBX-/);
    expect((await mentorCertsGet()).status).toBe(200);

    asRole("student");
    const stuCerts = await studentCertsGet();
    expect(stuCerts.status).toBe(200);
    expect((await stuCerts.json()).data.some((c: any) => c.credentialId === certJson.data.verificationCode)).toBe(true);

    // 4. Announcements
    asRole("mentor");
    const annCreate = await mentorAnnPost(
      req("http://localhost/api/mentor/announcements", "POST", {
        title: "Showcase Demo Ready",
        message: "Submit repositories before Friday 5 PM.",
        priority: "high",
        isPinned: true,
      })
    );
    expect(annCreate.status).toBe(201);
    const annId = (await annCreate.json()).data.id;
    expect((await mentorAnnPatch(req("http://localhost/api/mentor/announcements", "PATCH", { id: annId, isPinned: false }))).status).toBe(200);
    expect((await mentorAnnGet()).status).toBe(200);

    // 5. Teams & Interventions
    const teamPatch = await mentorTeamsPatch(
      req("http://localhost/api/mentor/teams", "PATCH", { id: "team-p2-1", status: "at_risk", mentorFeedback: "Check latency" })
    );
    expect(teamPatch.status).toBe(200);
    expect((await mentorTeamsGet()).status).toBe(200);

    const intPost = await mentorInterventionsPost(
      req("http://localhost/api/mentor/interventions", "POST", {
        studentId: STU_ID,
        riskLevel: "medium",
        reason: "Milestone pacing alert",
        actionTaken: "Invited to sprint office hours",
      })
    );
    expect(intPost.status).toBe(201);
    expect((await mentorInterventionsGet()).status).toBe(200);
  });

  it("Student Support, Career, GitHub fallback & import, Omnibox Search, Dashboard, AI fallback & Automation Jobs", async () => {
    asRole("student");

    // 1. Support tickets
    const tktRes = await supportPost(
      req("http://localhost/api/support", "POST", {
        subject: "Need help with Docker network",
        category: "Technical Help",
        priority: "normal",
        description: "Postgres container unreachable on bridge.",
      })
    );
    expect(tktRes.status).toBe(201);
    const tktId = (await tktRes.json()).data.id;
    expect((await supportGet()).status).toBe(200);

    asRole("mentor");
    expect((await supportPatch(req("http://localhost/api/support", "PATCH", { id: tktId, status: "resolved" }))).status).toBe(200);

    // 2. Career Launchpad
    asRole("student");
    expect((await careerPost(req("http://localhost/api/career", "POST", { type: "init_roadmap", trackId: "fullstack-ai", targetRole: "AI Engineer" }))).status).toBe(201);
    const cgList = (await (await careerGet()).json()).data.goals;
    expect((await careerPatch(req("http://localhost/api/career", "PATCH", { type: "goal", id: cgList[0].id, status: "completed" }))).status).toBe(200);
    expect((await careerPost(req("http://localhost/api/career", "POST", { type: "skill", skillName: "Redis", score: 88 }))).status).toBe(201);
    expect((await careerPost(req("http://localhost/api/career", "POST", { type: "internship", company: "Pathao", roleTitle: "SWE Intern" }))).status).toBe(201);

    // 3. GitHub fallback & repo import (works offline too)
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline test environment")));
    try {
      const ghConnect = await githubPost(
        req("http://localhost/api/github", "POST", { action: "connect", username: "jeifer-dev" })
      );
      expect(ghConnect.status).toBe(200);
      const ghData = (await ghConnect.json()).data;
      expect(ghData.connection.githubUsername).toBe("jeifer-dev");
      const firstRepoId = ghData.connection.cachedRepos[0].id;

      const ghImport = await githubPost(
        req("http://localhost/api/github", "POST", { action: "import_repo", repoId: firstRepoId })
      );
      expect(ghImport.status).toBe(200);
      expect((await githubGet(req("http://localhost/api/github"))).status).toBe(200);
    } finally {
      vi.unstubAllGlobals();
    }

    // 4. Omnibox Search (Student vs Staff)
    const stuSearch = await searchGet(req("http://localhost/api/search?q=Distributed"));
    expect(stuSearch.status).toBe(200);
    expect((await stuSearch.json()).data.length).toBeGreaterThanOrEqual(1);

    asRole("mentor");
    const staffSearch = await searchGet(req("http://localhost/api/search?q=Padma"));
    expect((await staffSearch.json()).data.some((d: any) => d.type === "team")).toBe(true);

    // 5. Enriched Student Dashboard, Notifications & Workspace Events
    asRole("student");
    const dashRes = await studentDashGet();
    expect(dashRes.status).toBe(200);
    const dashJson = await dashRes.json();
    expect(dashJson.data.announcements.length).toBeGreaterThanOrEqual(1);

    expect((await studentNotifGet()).status).toBe(200);
    expect((await studentNotifPost(req("http://localhost/api/student/notifications", "POST", { markAll: true }))).status).toBe(200);

    expect((await workspaceEventsPost(req("http://localhost/api/workspace/events", "POST", { courseId: CRS_ID, eventType: "lesson_viewed", durationSeconds: 120 }))).status).toBe(201);
    expect((await workspaceEventsGet()).status).toBe(200);

    // 6. AI Multi-Provider Fallback & Automation Scheduler
    const origOai = process.env.OPENAI_API_KEY;
    const origGem = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const origAnt = process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const chatRes = await AIProviderFactory.generateChatWithFallback({ prompt: "Explain binary search" });
      expect(chatRes.fallbackUsed).toBe(true);
      expect(chatRes.content.length).toBeGreaterThan(20);

      const reviewRes = await AIProviderFactory.generateCodeReviewWithFallback({
        code: "function run(x: any) { return eval(x); }",
        language: "typescript",
        userId: STU_ID,
      });
      expect(reviewRes.fallbackUsed).toBe(true);
      expect(reviewRes.findings.some((f) => f.severity === "critical")).toBe(true);
    } finally {
      if (origOai) process.env.OPENAI_API_KEY = origOai;
      if (origGem) process.env.GOOGLE_GENERATIVE_AI_API_KEY = origGem;
      if (origAnt) process.env.ANTHROPIC_API_KEY = origAnt;
    }

    asRole("super_admin");
    const jobsPost = await automationJobsPost();
    expect(jobsPost.status).toBe(200);
    const jobsGet = await automationJobsGet();
    expect((await jobsGet.json()).data.length).toBeGreaterThanOrEqual(1);
  });
});
