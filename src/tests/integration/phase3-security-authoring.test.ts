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
import { POST as coursesPost, GET as coursesGet } from "@/app/api/content/courses/route";
import { PATCH as courseIdPatch, DELETE as courseIdDelete } from "@/app/api/content/courses/[id]/route";
import { POST as modulesPost, PATCH as modulesPatch } from "@/app/api/content/modules/route";
import { POST as lessonsPost } from "@/app/api/content/lessons/route";
import { POST as assessmentsPost, GET as assessmentsGet } from "@/app/api/content/assessments/route";
import { GET as assessmentIdGet, PATCH as assessmentIdPatch } from "@/app/api/content/assessments/[id]/route";
import { POST as builderPost } from "@/app/api/content/builder/route";
import { GET as guildsGet, POST as guildsPost, DELETE as guildsDelete } from "@/app/api/community/guilds/route";
import { GET as familyGet, POST as familyPost, DELETE as familyDelete } from "@/app/api/community/family/route";
import { GET as moderationGet, PATCH as moderationPatch } from "@/app/api/admin/moderation/route";
import { GET as codeGet, POST as codePost } from "@/app/api/workspace/code/route";
import { POST as progressPost } from "@/app/api/content/progress/route";
import { GET as interviewGet, POST as interviewPost } from "@/app/api/career/interviews/route";
import { GET as resumeGet, PUT as resumePut } from "@/app/api/career/resume/route";
import { GET as latexGet } from "@/app/api/portfolio/cv/latex/route";
import { GET as uploadsGet, POST as uploadsPost, DELETE as uploadsDelete } from "@/app/api/uploads/route";
import { applyRateLimit } from "@/server/http/rate-limit";
import nextConfig from "../../../next.config";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

const STU_ID = "usr-p3-student";
const MNT_A_ID = "usr-p3-mentor-a";
const MNT_B_ID = "usr-p3-mentor-b";
const ADM_ID = "usr-p3-admin";
const GUILD_ID = "guild-p3-systems";

function jsonReq(url: string, method = "GET", body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function asActor(actor: "student" | "mentorA" | "mentorB" | "admin") {
  const map = {
    student: { id: STU_ID, name: "Nusrat Jahan", role: "student" },
    mentorA: { id: MNT_A_ID, name: "Dr. Kamal Hossain", role: "mentor" },
    mentorB: { id: MNT_B_ID, name: "Eng. Tanvir Ahmed", role: "mentor" },
    admin: { id: ADM_ID, name: "QbitX Super Admin", role: "super_admin" },
  }[actor];

  const ctx = {
    session: { id: `sess-${map.id}` },
    user: { id: map.id, name: map.name, email: `${map.id}@qbitx.test`, role: map.role, status: "active" },
  };
  authMocks.getServerSession.mockResolvedValue(ctx);
  authMocks.requireUser.mockResolvedValue(ctx);
  authMocks.requireMentor.mockResolvedValue(ctx);
  authMocks.requireAdmin.mockResolvedValue(ctx);
  authMocks.requireRole.mockResolvedValue(ctx);
  return ctx;
}

describe("Phase 3 Community, Workspace, Career, Authoring RBAC, Uploads & Rate-Limit Suite", () => {
  beforeAll(async () => {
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

    await db
      .insert(schema.users)
      .values([
        { id: STU_ID, name: "Nusrat Jahan", email: `${STU_ID}@qbitx.test`, role: "student", status: "active" },
        { id: MNT_A_ID, name: "Dr. Kamal Hossain", email: `${MNT_A_ID}@qbitx.test`, role: "mentor", status: "active" },
        { id: MNT_B_ID, name: "Eng. Tanvir Ahmed", email: `${MNT_B_ID}@qbitx.test`, role: "mentor", status: "active" },
        { id: ADM_ID, name: "QbitX Super Admin", email: `${ADM_ID}@qbitx.test`, role: "super_admin", status: "active" },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.studentProfiles)
      .values({
        id: "sp-p3-student",
        userId: STU_ID,
        university: "BRAC University",
        department: "CSE",
        track: "Full-Stack & AI",
        graduationYear: 2027,
        xp: 450,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.guilds)
      .values({
        id: GUILD_ID,
        slug: "p3-systems-guild",
        name: "Distributed Systems Guild",
        description: "Systems engineering peer guild for Phase 3 test verification",
        category: "Systems",
        weeklyEvent: "Fridays 8 PM BDT — Live Distributed Systems Clinic",
        iconName: "Server",
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    const client = getRawClient();
    if (client && typeof client.close === "function") await client.close();
    const g = globalThis as Record<string, unknown>;
    delete g.__qbitx_db_instance;
    delete g.__qbitx_raw_client;
    delete g.__qbitx_pglite_client;
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Course Authoring CRUD, Module Reordering, Assessment Security & Strict 403 Ownership", async () => {
    // 1. Mentor A creates draft course, two modules, a coding lesson, and a quiz assessment
    asActor("mentorA");
    const cRes = await coursesPost(
      jsonReq("http://localhost/api/content/courses", "POST", {
        title: "Phase 3 Systems & Rust Engineering",
        description: "Hands-on systems course for authoring integration verification.",
        category: "Systems",
        difficulty: "intermediate",
        isPublished: false,
      })
    );
    expect(cRes.status).toBe(201);
    const course = (await cRes.json()).data;

    const m1Res = await modulesPost(
      jsonReq("http://localhost/api/content/modules", "POST", { courseId: course.id, title: "Module 1: Memory" })
    );
    const m2Res = await modulesPost(
      jsonReq("http://localhost/api/content/modules", "POST", { courseId: course.id, title: "Module 2: Concurrency" })
    );
    expect(m1Res.status).toBe(201);
    expect(m2Res.status).toBe(201);
    const m1 = (await m1Res.json()).data;
    const m2 = (await m2Res.json()).data;

    // Reorder modules ([m2, m1])
    const reorderRes = await modulesPatch(
      jsonReq("http://localhost/api/content/modules", "PATCH", {
        courseId: course.id,
        orderedIds: [m2.id, m1.id],
      })
    );
    expect(reorderRes.status).toBe(200);
    const reordered = (await reorderRes.json()).data;
    expect(reordered[0].id).toBe(m2.id);

    const lRes = await lessonsPost(
      jsonReq("http://localhost/api/content/lessons", "POST", {
        courseId: course.id,
        moduleId: m1.id,
        title: "Sandbox Ownership Coding Lab",
        lessonType: "coding_lab",
        contentMarkdown: "## Implement sum(a, b)",
        starterCode: "function sum(a, b) { return a + b; }",
        durationMinutes: 15,
        isPublished: true,
        testCases: [{ id: "tc-1", name: "Adds integers", input: "sum(2, 3)", expected: "5" }],
      })
    );
    expect(lRes.status).toBe(201);
    const lesson = (await lRes.json()).data;

    const aRes = await assessmentsPost(
      jsonReq("http://localhost/api/content/assessments", "POST", {
        courseId: course.id,
        lessonId: lesson.id,
        title: "Memory Safety Check",
        assessmentType: "quiz",
        passingScore: 70,
        questions: [
          {
            questionText: "What does RAII bind resource lifetimes to?",
            options: [
              { id: 0, text: "Object scope" },
              { id: 1, text: "Global GC cycle" },
            ],
            correctOptionIndex: 0,
            explanation: "Resources tie to lexical object lifetime.",
          },
        ],
      })
    );
    expect(aRes.status).toBe(201);
    const assessment = (await aRes.json()).data;

    // 2. Mentor B MUST receive 403 Forbidden on any mutation to Mentor A's course
    asActor("mentorB");
    const forbiddenCoursePatch = await courseIdPatch(
      jsonReq(`http://localhost/api/content/courses/${course.id}`, "PATCH", { title: "Hijacked Course" }),
      { params: Promise.resolve({ id: course.id }) }
    );
    expect(forbiddenCoursePatch.status).toBe(403);

    const forbiddenCourseDelete = await courseIdDelete(
      jsonReq(`http://localhost/api/content/courses/${course.id}`, "DELETE"),
      { params: Promise.resolve({ id: course.id }) }
    );
    expect(forbiddenCourseDelete.status).toBe(403);

    const forbiddenReorder = await modulesPatch(
      jsonReq("http://localhost/api/content/modules", "PATCH", {
        courseId: course.id,
        orderedIds: [m1.id, m2.id],
      })
    );
    expect(forbiddenReorder.status).toBe(403);

    const forbiddenAssessmentPatch = await assessmentIdPatch(
      jsonReq(`http://localhost/api/content/assessments/${assessment.id}`, "PATCH", { title: "Tampered" }),
      { params: Promise.resolve({ id: assessment.id }) }
    );
    expect(forbiddenAssessmentPatch.status).toBe(403);

    // 3. Student reads assessment without ?includeAnswers=true -> correctOptionIndex stays hidden
    asActor("student");
    const stuAsmGet = await assessmentIdGet(
      jsonReq(`http://localhost/api/content/assessments/${assessment.id}`),
      { params: Promise.resolve({ id: assessment.id }) }
    );
    expect(stuAsmGet.status).toBe(200);
    const stuAsmJson = await stuAsmGet.json();
    expect(stuAsmJson.data.questions[0].correctOptionIndex).toBeUndefined();

    // 4. Mentor A validates & publishes course, creating audit log + visible in courses catalog
    asActor("mentorA");
    const mntAsmGet = await assessmentsGet(
      jsonReq(
        `http://localhost/api/content/assessments?courseId=${course.id}&lessonId=${lesson.id}&includeAnswers=true`
      )
    );
    expect(mntAsmGet.status).toBe(200);
    expect((await mntAsmGet.json()).data[0].questions[0].correctOptionIndex).toBe(0);

    const valRes = await builderPost(
      jsonReq("http://localhost/api/content/builder", "POST", {
        action: "validate_publishing",
        courseId: course.id,
      })
    );
    expect(valRes.status).toBe(200);
    expect((await valRes.json()).data.canPublish).toBe(true);

    const pubRes = await builderPost(
      jsonReq("http://localhost/api/content/builder", "POST", {
        action: "publish_course",
        courseId: course.id,
        publish: true,
      })
    );
    expect(pubRes.status).toBe(200);
    expect((await pubRes.json()).data.course.isPublished).toBe(true);

    const catRes = await coursesGet(jsonReq("http://localhost/api/content/courses"));
    expect((await catRes.json()).data.some((c: { id: string }) => c.id === course.id)).toBe(true);

    // 5. Workspace code draft persistence & video progress retention
    asActor("student");
    const codeSaveRes = await codePost(
      jsonReq("http://localhost/api/workspace/code", "POST", {
        courseId: course.id,
        lessonId: lesson.id,
        language: "javascript",
        code: "function sum(a, b) { return a + b; }",
        passed: true,
        testsPassed: 1,
        testsTotal: 1,
        stdout: "Summary: 1/1 checks passed",
      })
    );
    expect(codeSaveRes.status).toBe(200);
    const codeLoadRes = await codeGet(
      jsonReq(`http://localhost/api/workspace/code?lessonId=${lesson.id}`)
    );
    expect(codeLoadRes.status).toBe(200);
    expect((await codeLoadRes.json()).data.testsPassed).toBe(1);

    // Complete lesson first, then send intermediate watch tick -> must keep isCompleted = true
    const doneTick = await progressPost(
      jsonReq("http://localhost/api/content/progress", "POST", {
        courseId: course.id,
        lessonId: lesson.id,
        isCompleted: true,
        watchTimeSeconds: 180,
      })
    );
    expect(doneTick.status).toBe(200);

    await progressPost(
      jsonReq("http://localhost/api/content/progress", "POST", {
        courseId: course.id,
        lessonId: lesson.id,
        isCompleted: false,
        watchTimeSeconds: 210,
      })
    );
    const [progRow] = await db
      .select()
      .from(schema.lessonProgress)
      .where(eq(schema.lessonProgress.lessonId, lesson.id));
    expect(progRow.isCompleted).toBe(true);
    expect(progRow.watchTimeSeconds).toBe(210);
  });

  it("Community Guilds, Moderation Escalation, Learning Family, Mock Interviews & Resume Profile", async () => {
    asActor("student");

    // 1. Guilds join -> post -> reply -> report -> admin resolve -> delete
    const joinRes = await guildsPost(
      jsonReq("http://localhost/api/community/guilds", "POST", {
        action: "join",
        guildId: GUILD_ID,
      })
    );
    expect(joinRes.status).toBe(200);

    const postRes = await guildsPost(
      jsonReq("http://localhost/api/community/guilds", "POST", {
        action: "create_post",
        guildId: GUILD_ID,
        title: "Indexing JSONB Columns in PostgreSQL",
        content: "GIN indexes dramatically speed up metadata containment queries.",
      })
    );
    expect(postRes.status).toBe(201);
    const post = (await postRes.json()).data;

    const replyRes = await guildsPost(
      jsonReq("http://localhost/api/community/guilds", "POST", {
        action: "reply",
        postId: post.id,
        content: "Agreed! Pair jsonb_path_ops with partial indexes.",
      })
    );
    expect(replyRes.status).toBe(201);

    const reportRes = await guildsPost(
      jsonReq("http://localhost/api/community/guilds", "POST", {
        action: "report",
        postId: post.id,
        reason: "Testing moderation escalation pipeline",
      })
    );
    expect(reportRes.status).toBe(201);

    asActor("admin");
    const modListRes = await moderationGet(jsonReq("http://localhost/api/admin/moderation?status=pending"));
    expect(modListRes.status).toBe(200);
    const reports = (await modListRes.json()).data;
    const createdReport = reports.find((r: { targetId: string }) => r.targetId === post.id);
    expect(createdReport).toBeDefined();

    const modResolveRes = await moderationPatch(
      jsonReq("http://localhost/api/admin/moderation", "PATCH", {
        id: createdReport.id,
        action: "dismiss",
        notes: "Verified benign technical thread",
      })
    );
    expect(modResolveRes.status).toBe(200);

    asActor("student");
    const listGuildsRes = await guildsGet(jsonReq(`http://localhost/api/community/guilds?guildId=${GUILD_ID}`));
    expect(listGuildsRes.status).toBe(200);
    expect((await listGuildsRes.json()).data.posts.some((p: { id: string }) => p.id === post.id)).toBe(true);

    const delPostRes = await guildsDelete(
      jsonReq(`http://localhost/api/community/guilds?postId=${post.id}`, "DELETE")
    );
    expect(delPostRes.status).toBe(200);

    // 2. Learning Family check-in CRUD
    const famPost = await familyPost(
      jsonReq("http://localhost/api/community/family", "POST", {
        message: "Completed Drizzle ORM migration 0005 integration tests.",
        mood: "focused",
        track: "Full-Stack & AI",
      })
    );
    expect(famPost.status).toBe(201);
    const famRow = (await famPost.json()).data;

    const famGet = await familyGet();
    expect(famGet.status).toBe(200);
    expect((await famGet.json()).data.checkins.some((c: { id: string }) => c.id === famRow.id)).toBe(true);

    const famDel = await familyDelete(
      jsonReq(`http://localhost/api/community/family?id=${famRow.id}`, "DELETE")
    );
    expect(famDel.status).toBe(200);

    // 3. AI Mock Interview Evaluation & History Persistence
    const intGetBefore = await interviewGet();
    expect(intGetBefore.status).toBe(200);
    expect((await intGetBefore.json()).data.promptsByTrack).toBeDefined();

    const intPost = await interviewPost(
      jsonReq("http://localhost/api/career/interviews", "POST", {
        roleTrack: "Full-Stack",
        promptText: "How do you prevent N+1 query bottlenecks in ORM applications?",
        answerText:
          "Use explicit joins, batched IN queries, cursor pagination, and indexed foreign keys measured via EXPLAIN ANALYZE.",
      })
    );
    expect(intPost.status).toBe(201);
    const attempt = (await intPost.json()).data;
    expect(attempt.score).toBeGreaterThanOrEqual(50);

    // 4. Hydrated Resume Profile Save + LaTeX Export
    const resPut = await resumePut(
      jsonReq("http://localhost/api/career/resume", "PUT", {
        template: "ats",
        headline: "Full-Stack & Distributed Systems Engineer",
        summary: "Phase3 Verified Resume Summary in Next.js and PostgreSQL.",
        experienceJson: [
          {
            id: "exp-1",
            role: "Backend Intern",
            company: "Chaldal Engineering",
            period: "2026",
            highlights: "Optimized PostgreSQL checkout queries by 40%.",
          },
        ],
        educationJson: [
          {
            id: "edu-1",
            degree: "B.Sc. in CSE",
            institution: "BRAC University",
            period: "2023 - 2027",
            gpa: "3.92",
          },
        ],
      })
    );
    expect(resPut.status).toBe(200);

    const resGet = await resumeGet();
    expect(resGet.status).toBe(200);
    expect((await resGet.json()).data.resume.headline).toBe("Full-Stack & Distributed Systems Engineer");

    const texRes = await latexGet(jsonReq(`http://localhost/api/portfolio/cv/latex?username=${STU_ID}`));
    expect(texRes.status).toBe(200);
    const texText = await texRes.text();
    expect(texText).toContain("Chaldal Engineering");
  });

  it("Validated File Uploads (MIME & Magic Bytes) and Sliding-Window HTTP 429 Rate Limiting", async () => {
    asActor("student");

    // 1. Reject disallowed MIME type
    const txtForm = new FormData();
    txtForm.append("file", new File(["hello"], "evil.txt", { type: "text/plain" }));
    const badMimeRes = await uploadsPost(
      new NextRequest("http://localhost/api/uploads", { method: "POST", body: txtForm })
    );
    expect(badMimeRes.status).toBe(400);

    // 2. Reject PNG MIME with invalid magic bytes, oversized upload, and path traversal
    const spoofForm = new FormData();
    spoofForm.append("file", new File([new Uint8Array([0x41, 0x42, 0x43, 0x44])], "spoof.png", { type: "image/png" }));
    const badBytesRes = await uploadsPost(
      new NextRequest("http://localhost/api/uploads", { method: "POST", body: spoofForm })
    );
    expect(badBytesRes.status).toBe(400);

    const oversizedForm = new FormData();
    oversizedForm.append(
      "file",
      new File([new Uint8Array(5 * 1024 * 1024 + 64)], "huge.png", { type: "image/png" })
    );
    const oversizedRes = await uploadsPost(
      new NextRequest("http://localhost/api/uploads", { method: "POST", body: oversizedForm })
    );
    expect(oversizedRes.status).toBe(400);

    const traversalRes = await uploadsGet(
      jsonReq("http://localhost/api/uploads?file=../../package.json")
    );
    expect(traversalRes.status).toBe(400);

    // 3. Accept valid PNG & PDF magic-byte uploads, block cross-user DELETE (403), then clean up
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const pngForm = new FormData();
    pngForm.append("file", new File([pngBytes], "avatar.png", { type: "image/png" }));
    pngForm.append("category", "avatar");
    const goodPngRes = await uploadsPost(
      new NextRequest("http://localhost/api/uploads", { method: "POST", body: pngForm })
    );
    expect(goodPngRes.status).toBe(201);
    const pngAsset = (await goodPngRes.json()).data;
    expect(pngAsset.mimeType).toBe("image/png");

    const listUp = await uploadsGet(jsonReq("http://localhost/api/uploads"));
    expect(listUp.status).toBe(200);
    expect((await listUp.json()).data.some((a: { id: string }) => a.id === pngAsset.id)).toBe(true);

    asActor("mentorB");
    const forbiddenDelPng = await uploadsDelete(
      jsonReq(`http://localhost/api/uploads?id=${pngAsset.id}`, "DELETE")
    );
    expect(forbiddenDelPng.status).toBe(403);

    asActor("student");
    const delPng = await uploadsDelete(jsonReq(`http://localhost/api/uploads?id=${pngAsset.id}`, "DELETE"));
    expect(delPng.status).toBe(200);

    const pdfForm = new FormData();
    pdfForm.append("file", new File([Buffer.from("%PDF-1.4\n%test")], "resume.pdf", { type: "application/pdf" }));
    const goodPdfRes = await uploadsPost(
      new NextRequest("http://localhost/api/uploads", { method: "POST", body: pdfForm })
    );
    expect(goodPdfRes.status).toBe(201);
    const pdfAsset = (await goodPdfRes.json()).data;
    await uploadsDelete(jsonReq(`http://localhost/api/uploads?id=${pdfAsset.id}`, "DELETE"));

    // 4. Sliding-window Rate Limiter enforcement
    const prefix = `vitest-rl-${Date.now()}`;
    const opts = { keyPrefix: prefix, userId: STU_ID, maxRequests: 2, windowMs: 60_000 };
    expect(applyRateLimit(jsonReq("http://localhost/api/test"), opts)).toBeNull();
    expect(applyRateLimit(jsonReq("http://localhost/api/test"), opts)).toBeNull();
    const blocked = applyRateLimit(jsonReq("http://localhost/api/test"), opts);
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(429);
    expect(blocked!.headers.get("Retry-After")).toBeTruthy();
    expect(blocked!.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("Security Headers (next.config.ts) & SEO Metadata Routes (robots.ts / sitemap.ts)", async () => {
    const headerRules = await nextConfig.headers!();
    const globalRule = headerRules.find((r) => r.source === "/(.*)");
    expect(globalRule).toBeDefined();
    const headerMap = Object.fromEntries(globalRule!.headers.map((h) => [h.key, h.value]));
    expect(headerMap["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headerMap["X-Content-Type-Options"]).toBe("nosniff");
    expect(headerMap["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headerMap["Permissions-Policy"]).toContain("camera=()");
    expect(headerMap["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(headerMap["Content-Security-Policy"]).toContain("worker-src 'self' blob:");

    const robotsConfig = robots();
    const rules = Array.isArray(robotsConfig.rules) ? robotsConfig.rules[0] : robotsConfig.rules;
    expect(rules.disallow).toContain("/api/");
    expect(rules.disallow).toContain("/admin/");
    expect(robotsConfig.sitemap).toMatch(/\/sitemap\.xml$/);

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/courses"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/mentors"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/docs"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/community"))).toBe(true);
    expect(urls.some((u) => u.includes("/admin"))).toBe(false);
  });
});
