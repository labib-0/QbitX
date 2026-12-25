import { test, expect, type Page } from "@playwright/test";
import { attachDetailedRuntimeAudit, type LiveRuntimeAuditHandle } from "./runtime-audit";

interface AuditRecord {
  area: string;
  target: string;
  passed: boolean;
  status?: number | string;
  detail: string;
}

const VALID_1PX_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

async function dismissTourIfPresent(page: Page) {
  const skipTour = page.getByRole("button", { name: /Skip Tour/i });
  if (
    await skipTour
      .waitFor({ state: "visible", timeout: 1500 })
      .then(() => true)
      .catch(() => false)
  ) {
    await skipTour.click().catch(() => {});
  }
}

async function loginAsDemoRole(page: Page, role: "student" | "mentor" | "admin"): Promise<boolean> {
  const res = await page.request.post("/api/auth/demo-login", {
    data: { role },
  });
  return res.ok();
}

function recordAuditCheck(
  records: AuditRecord[],
  audit: LiveRuntimeAuditHandle,
  area: string,
  target: string,
  extraFailure?: string | null,
  status?: number | string
) {
  const snap = audit.getSnapshot();
  const issues: string[] = [];
  if (snap.pageErrors.length > 0) issues.push(`pageerror: ${snap.pageErrors.join(" | ")}`);
  if (snap.criticalConsoleIssues.length > 0) {
    issues.push(`console: ${snap.criticalConsoleIssues.join(" | ")}`);
  }
  if (snap.brokenAssets.length > 0) issues.push(`assets: ${snap.brokenAssets.join(" | ")}`);
  if (snap.serverErrors.length > 0) {
    issues.push(`5xx: ${snap.serverErrors.map((e) => `${e.status} ${e.url}`).join(" | ")}`);
  }
  if (snap.unexpectedClientErrors.length > 0) {
    issues.push(
      `4xx: ${snap.unexpectedClientErrors.map((e) => `${e.status} ${e.url}`).join(" | ")}`
    );
  }
  if (extraFailure) issues.push(extraFailure);

  const passed = issues.length === 0;
  records.push({
    area,
    target,
    passed,
    status: status ?? (passed ? "OK" : "FAIL"),
    detail: passed ? "Clean load & interaction, 0 runtime/5xx/asset issues" : issues.join("; "),
  });
  audit.reset();
}

test.describe("Live Vercel Deployment Exhaustive Audit", () => {
  test.setTimeout(240_000);

  test("1. Exhaustive Public Routes & Interactive Controls Audit", async ({ page, context }) => {
    const audit = attachDetailedRuntimeAudit(page);
    const records: AuditRecord[] = [];
    await context.clearCookies();

    // A. Home Page & Header / Footer / Theme / FAQ / Pricing CTAs
    const homeRes = await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    let homeErr: string | null = null;
    if (!homeRes || homeRes.status() >= 400) {
      homeErr = `HTTP ${homeRes?.status() ?? "NO_RESPONSE"}`;
    } else {
      // Theme toggle test
      const themeBtn = page.getByRole("button", { name: /Toggle theme/i }).first();
      if (await themeBtn.isVisible().catch(() => false)) {
        await themeBtn.click();
        await page.waitForTimeout(200);
        await themeBtn.click();
      }
      // FAQ accordion toggle test
      const firstFaq = page.locator("#faq button").first();
      if (await firstFaq.isVisible().catch(() => false)) {
        const beforeExpanded = await firstFaq.getAttribute("aria-expanded");
        await firstFaq.click();
        const afterExpanded = await firstFaq.getAttribute("aria-expanded");
        if (beforeExpanded === afterExpanded) {
          homeErr = "FAQ accordion trigger did not toggle aria-expanded";
        }
      }
    }
    recordAuditCheck(records, audit, "Public", "/ (Landing, Theme, FAQ)", homeErr, homeRes?.status());

    // B. Courses Catalog + Filters + First Course Syllabus Detail
    const coursesRes = await page.goto("/courses", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    let coursesErr: string | null = null;
    if (!coursesRes || coursesRes.status() >= 400) {
      coursesErr = `HTTP ${coursesRes?.status() ?? "NO_RESPONSE"}`;
    } else {
      const searchBox = page.locator('input[name="q"]').first();
      if (await searchBox.isVisible().catch(() => false)) {
        await searchBox.fill("Web");
        await page.locator('button[type="submit"]').first().click();
        await page.waitForLoadState("domcontentloaded");
      }
      await page.goto("/courses", { waitUntil: "domcontentloaded" });
      const firstCourseLink = page.locator('a[href^="/courses/"]').first();
      if (await firstCourseLink.isVisible().catch(() => false)) {
        const href = await firstCourseLink.getAttribute("href");
        await firstCourseLink.click();
        await page.waitForLoadState("domcontentloaded");
        await page.waitForTimeout(400);
        const detailSummary = page.locator("details summary").first();
        if (await detailSummary.isVisible().catch(() => false)) {
          await detailSummary.click();
        }
        recordAuditCheck(
          records,
          audit,
          "Public",
          `${href || "/courses/[id]"} (Syllabus Detail)`,
          null,
          200
        );
      } else {
        coursesErr = "No published course card links found on /courses";
      }
    }
    if (coursesErr || records.every((r) => r.target !== "/courses")) {
      recordAuditCheck(records, audit, "Public", "/courses (Catalog & Search)", coursesErr, coursesRes?.status());
    }

    // C. Mentor Directory + Modal open/close
    const mentorsRes = await page.goto("/mentors", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    let mentorsErr: string | null = null;
    if (!mentorsRes || mentorsRes.status() >= 400) {
      mentorsErr = `HTTP ${mentorsRes?.status() ?? "NO_RESPONSE"}`;
    } else {
      const reqBtn = page.getByRole("button", { name: /Request Mentorship/i }).first();
      if (await reqBtn.isVisible().catch(() => false)) {
        await reqBtn.click();
        await page.waitForTimeout(200);
        const closeBtn = page.locator('[aria-label="Close"], button:has-text("Cancel")').first();
        if (await closeBtn.isVisible().catch(() => false)) {
          await closeBtn.click();
        } else {
          await page.keyboard.press("Escape");
        }
      }
    }
    recordAuditCheck(records, audit, "Public", "/mentors (Directory & Modal)", mentorsErr, mentorsRes?.status());

    // D. Live Docs (Deck / Tech / API / Live AI Systems tabs) + /api/system/status & /api/mcp 401 checks
    const sysStatusRes = await page.request.get("/api/system/status");
    const sysStatusText = await sysStatusRes.text();
    let sysErr: string | null = null;
    if (sysStatusRes.status() !== 200) {
      sysErr = `HTTP ${sysStatusRes.status()}`;
    } else {
      const sysJson = JSON.parse(sysStatusText) as Record<string, unknown>;
      for (const key of ["runtimeProfile", "subsystems", "tokenOptimization", "evaluations"]) {
        if (!(key in sysJson)) {
          sysErr = `Missing /api/system/status key: ${key}`;
          break;
        }
      }
      if (!sysErr && /(?:AIza[0-9A-Za-z_-]{16,}|sk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{16,})/.test(sysStatusText)) {
        sysErr = "Detected unredacted API key pattern inside /api/system/status";
      }
    }
    recordAuditCheck(records, audit, "Public API", "GET /api/system/status (No Secret Leaks)", sysErr, sysStatusRes.status());

    const unauthMcpRes = await page.request.post("/api/mcp", {
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    recordAuditCheck(
      records,
      audit,
      "Public API",
      "POST /api/mcp (Unauthenticated 401 Guard)",
      unauthMcpRes.status() !== 401 ? `Expected 401, got ${unauthMcpRes.status()}` : null,
      unauthMcpRes.status()
    );

    const docsRes = await page.goto("/docs", { waitUntil: "domcontentloaded" });
    let docsErr: string | null = null;
    if (!docsRes || docsRes.status() >= 400) {
      docsErr = `HTTP ${docsRes?.status() ?? "NO_RESPONSE"}`;
    } else {
      await page
        .getByRole("button", { name: /Live AI Systems/i })
        .first()
        .waitFor({ state: "visible", timeout: 15000 });

      for (const tabRegex of [
        /Technical Whitepaper|Technical Docs|Architecture/i,
        /API Reference|API Directory/i,
      ]) {
        const btn = page.getByRole("button", { name: tabRegex }).first();
        await btn.click();
        await page.waitForTimeout(250);
      }

      const systemsBtn = page.getByRole("button", { name: /Live AI Systems/i }).first();
      await systemsBtn.click();
      await expect(page.getByText(/Subsystem Verification Matrix/i)).toBeVisible({ timeout: 15000 });
      await expect(page.getByText(/Token Optimization/i).first()).toBeVisible({ timeout: 5000 });
      await expect(page.getByText(/RAG & Evaluation Benchmarks/i).first()).toBeVisible({ timeout: 5000 });

      const consoleErrorsNow = audit.getSnapshot().consoleErrors;
      if (consoleErrorsNow.length > 0) {
        docsErr = `Console error(s): ${consoleErrorsNow.join(" | ")}`;
      }
      const deckBtn = page.getByRole("button", { name: /YC Pitch Deck|Pitch Deck/i }).first();
      await deckBtn.click();
      await page.waitForTimeout(200);
    }
    recordAuditCheck(records, audit, "Public", "/docs (Deck/Tech/API/Live AI Systems)", docsErr, docsRes?.status());

    // E. Public Portfolio + Copy Link + Milestone Drawer + Certificate Verification
    const portRes = await page.goto("/portfolio/jeifer-gomes", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    let portErr: string | null = null;
    if (!portRes || portRes.status() >= 400) {
      portErr = `HTTP ${portRes?.status() ?? "NO_RESPONSE"}`;
    } else {
      const copyBtn = page.getByRole("button", { name: /Copy Portfolio Link/i }).first();
      if (await copyBtn.isVisible().catch(() => false)) {
        await copyBtn.click();
      }
      const proofBtn = page.getByRole("button", { name: /View Milestone Proof/i }).first();
      if (await proofBtn.isVisible().catch(() => false)) {
        await proofBtn.click();
      }
    }
    recordAuditCheck(records, audit, "Public", "/portfolio/jeifer-gomes", portErr, portRes?.status());

    // F. Remaining Public / Auth / Legal Routes
    for (const routePath of [
      "/verify-certificate",
      "/login",
      "/login/student",
      "/login/mentor",
      "/register/student",
      "/register/mentor",
      "/forgot-password",
      "/privacy",
      "/terms",
    ]) {
      const res = await page.goto(routePath, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(350);
      const err = !res || res.status() >= 400 ? `HTTP ${res?.status() ?? "NO_RESPONSE"}` : null;
      recordAuditCheck(records, audit, "Public/Auth", routePath, err, res?.status());
    }

    console.log("\n=== LIVE PUBLIC AUDIT MATRIX ===");
    console.log(JSON.stringify(records, null, 2));

    const failures = records.filter((r) => !r.passed);
    expect(failures, `Public audit failures: ${JSON.stringify(failures)}`).toEqual([]);
  });

  test("2. Student Portal Interactive Tabs, Workspace, Onboarding & Settings Audit", async ({
    page,
    context,
  }) => {
    const audit = attachDetailedRuntimeAudit(page);
    const records: AuditRecord[] = [];
    await context.clearCookies();

    const modeRes = await page.request.get("/api/auth/demo-login?status=1");
    const modeJson = (await modeRes.json().catch(() => ({}))) as { demoMode?: boolean };
    test.skip(!modeJson.demoMode, "Demo mode is disabled on live target (QBITX_DEMO_MODE=false)");

    const ok = await loginAsDemoRole(page, "student");
    expect(ok, "Student demo login failed").toBe(true);
    audit.reset();

    await page.goto("/student/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1000);
    await dismissTourIfPresent(page);
    recordAuditCheck(records, audit, "Student", "/student/dashboard (Initial Load)");

    // Topbar controls: Notifications, Omnibox Search, Profile Menu
    let topbarErr: string | null = null;
    try {
      await page.getByLabel(/Notifications/i).first().click({ timeout: 5000 });
      await page.waitForTimeout(200);
      await page.getByRole("button", { name: /Search/i }).first().click({ timeout: 5000 });
      await page.waitForTimeout(250);
      await page.keyboard.press("Escape");
      const floatingAi = page.getByRole("button", { name: /Open AI Mentor Support/i }).first();
      if (await floatingAi.isVisible().catch(() => false)) {
        await floatingAi.click({ timeout: 5000 });
        await page.waitForTimeout(250);
        const closeFloating = page.locator('[aria-label="Close AI Mentor"], button:has-text("Close")').first();
        if (await closeFloating.isVisible().catch(() => false)) {
          await closeFloating.click({ timeout: 3000 });
        } else {
          await page.keyboard.press("Escape");
        }
      }
      const helpDeskBtn = page.getByRole("button", { name: /^Help Desk$/i }).first();
      if (await helpDeskBtn.isVisible().catch(() => false)) {
        await helpDeskBtn.click({ timeout: 3000 });
        await page.waitForTimeout(200);
        await page.keyboard.press("Escape");
      }
    } catch (e) {
      topbarErr = e instanceof Error ? e.message : String(e);
    }
    recordAuditCheck(records, audit, "Student", "TopNavbar Controls (Notif, Search, AI)", topbarErr);

    // Every Student sidebar tab
    const studentTabs = [
      "My Courses",
      "Capstone Projects",
      "My Team",
      "Assignments",
      "Career & Resume",
      "Certificates",
      "Achievements",
      "Settings",
      "Dashboard",
    ];

    for (const label of studentTabs) {
      let tabErr: string | null = null;
      try {
        const sidebarBtn = page.getByRole("button", { name: new RegExp(`^${label}$`, "i") }).first();
        if (!(await sidebarBtn.isVisible().catch(() => false))) {
          const mobileMenu = page.locator("header button").first();
          await mobileMenu.click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(150);
        }
        await page.getByRole("button", { name: new RegExp(`^${label}$`, "i") }).first().click({ timeout: 5000 });
        await page.waitForTimeout(500);

        if (label === "Career & Resume") {
          for (const subLabel of ["Skills", "Roadmaps", "Internships", "Resume", "Interview"]) {
            const subBtn = page.locator("main").getByRole("button", { name: new RegExp(subLabel, "i") }).first();
            if (await subBtn.isVisible().catch(() => false)) {
              await subBtn.click({ timeout: 5000 }).catch(() => {});
              await page.waitForTimeout(250);
            }
          }
        }
        if (label === "Settings") {
          const billingBtn = page.locator("main").getByRole("button", { name: /Billing/i }).first();
          if (await billingBtn.isVisible().catch(() => false)) {
            await billingBtn.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(250);
          }
          const secBtn = page.locator("main").getByRole("button", { name: /Security/i }).first();
          if (await secBtn.isVisible().catch(() => false)) {
            await secBtn.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(300);
          }
        }
      } catch (e) {
        tabErr = e instanceof Error ? e.message : String(e);
      }
      recordAuditCheck(records, audit, "Student Tab", label, tabErr);
    }

    // Student Workspace Coding Lab + Socratic AI Tutor Modes
    const wsRes = await page.goto("/student/workspace?courseId=crs-ai-web-eng&lessonId=les-c1-5", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForTimeout(1000);
    const wsErr: string | null = !wsRes || wsRes.status() >= 400 ? `HTTP ${wsRes?.status()}` : null;
    if (!wsErr) {
      for (const modeName of [/Explain/i, /Socratic Debug/i, /Code Review/i, /Career Coach/i]) {
        const modeBtn = page.getByRole("button", { name: modeName }).first();
        if (await modeBtn.isVisible().catch(() => false)) {
          await modeBtn.click({ timeout: 5000 });
          await page.waitForTimeout(150);
        }
      }
      const runBtn = page.getByRole("button", { name: /Run Checks|Run Code/i }).first();
      if (await runBtn.isVisible().catch(() => false)) {
        await runBtn.click({ timeout: 5000 });
        await page.waitForTimeout(600);
      }
      const resetBtn = page.getByRole("button", { name: /Reset Starter/i }).first();
      if (await resetBtn.isVisible().catch(() => false)) {
        await resetBtn.click({ timeout: 5000 });
      }
    }
    recordAuditCheck(records, audit, "Student", "/student/workspace (Coding Lab & AI)", wsErr, wsRes?.status());

    // Community & Onboarding views
    for (const extraPath of ["/community", "/onboarding"]) {
      const res = await page.goto(extraPath, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(600);
      recordAuditCheck(
        records,
        audit,
        "Student Route",
        extraPath,
        !res || res.status() >= 400 ? `HTTP ${res?.status()}` : null,
        res?.status()
      );
    }

    console.log("\n=== LIVE STUDENT AUDIT MATRIX ===");
    console.log(JSON.stringify(records, null, 2));

    const failures = records.filter((r) => !r.passed);
    expect(failures, `Student audit failures: ${JSON.stringify(failures)}`).toEqual([]);
  });

  test("3. Mentor Portal Routes, Builder, Milestones Queue & Settings Audit", async ({
    page,
    context,
  }) => {
    const audit = attachDetailedRuntimeAudit(page);
    const records: AuditRecord[] = [];
    await context.clearCookies();

    const modeRes = await page.request.get("/api/auth/demo-login?status=1");
    const modeJson = (await modeRes.json().catch(() => ({}))) as { demoMode?: boolean };
    test.skip(!modeJson.demoMode, "Demo mode is disabled on live target (QBITX_DEMO_MODE=false)");

    const ok = await loginAsDemoRole(page, "mentor");
    expect(ok, "Mentor demo login failed").toBe(true);
    audit.reset();

    const mentorRoutes = [
      "/mentor/dashboard",
      "/mentor/students",
      "/mentor/courses",
      "/mentor/builder",
      "/mentor/assignments",
      "/mentor/assignments?tab=milestones",
      "/mentor/quizzes",
      "/mentor/projects",
      "/mentor/teams",
      "/mentor/announcements",
      "/mentor/resources",
      "/mentor/certificates",
      "/mentor/analytics",
      "/mentor/calendar",
      "/mentor/messages",
      "/mentor/ai",
      "/mentor/settings",
    ];

    for (const routePath of mentorRoutes) {
      const res = await page.goto(routePath, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(650);
      await dismissTourIfPresent(page);
      const extraErr: string | null = !res || res.status() >= 400 ? `HTTP ${res?.status()}` : null;

      if (!extraErr && routePath === "/mentor/builder") {
        const newDraftBtn = page.getByRole("button", { name: /New Draft/i }).first();
        if (await newDraftBtn.isVisible().catch(() => false)) {
          await newDraftBtn.click();
          await page.waitForTimeout(200);
          await page.keyboard.press("Escape");
        }
      }
      recordAuditCheck(records, audit, "Mentor Route", routePath, extraErr, res?.status());
    }

    console.log("\n=== LIVE MENTOR AUDIT MATRIX ===");
    console.log(JSON.stringify(records, null, 2));

    const failures = records.filter((r) => !r.passed);
    expect(failures, `Mentor audit failures: ${JSON.stringify(failures)}`).toEqual([]);
  });

  test("4. Admin Portal Routes & Vercel Serverless Edge-Cases Audit", async ({ page, context }) => {
    const audit = attachDetailedRuntimeAudit(page);
    const records: AuditRecord[] = [];
    await context.clearCookies();

    const modeRes = await page.request.get("/api/auth/demo-login?status=1");
    const modeJson = (await modeRes.json().catch(() => ({}))) as { demoMode?: boolean };
    test.skip(!modeJson.demoMode, "Demo mode is disabled on live target (QBITX_DEMO_MODE=false)");

    const ok = await loginAsDemoRole(page, "admin");
    expect(ok, "Admin demo login failed").toBe(true);
    audit.reset();

    const adminRoutes = [
      "/admin/dashboard",
      "/admin/docs",
      "/admin/users",
      "/admin/mentors",
      "/admin/courses",
      "/admin/organizations",
      "/admin/analytics",
      "/admin/moderation",
      "/admin/broadcasts",
      "/admin/settings",
      "/admin/audit",
      "/admin/health",
    ];

    for (const routePath of adminRoutes) {
      const res = await page.goto(routePath, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(650);
      await dismissTourIfPresent(page);
      recordAuditCheck(
        records,
        audit,
        "Admin Route",
        routePath,
        !res || res.status() >= 400 ? `HTTP ${res?.status()}` : null,
        res?.status()
      );
    }

    // Serverless Edge-Case 1: Live Health & Runtime Infrastructure Inspection
    const healthRes = await page.request.get("/api/admin/health");
    const healthJson = await healthRes.json().catch(() => ({}));
    const healthData = healthJson.data || {};
    const isRemoteTarget = /^https:\/\//i.test(process.env.BASE_URL || process.env.PLAYWRIGHT_BASE_URL || "");
    const migrationsOk = isRemoteTarget
      ? (healthData.database?.appliedMigrations ?? 0) >= 9
      : Boolean(healthData.database?.connected);
    records.push({
      area: "Serverless Edge",
      target: "GET /api/admin/health",
      passed: healthRes.ok() && migrationsOk,
      status: healthRes.status(),
      detail: JSON.stringify({
        driver: healthData.database?.driver,
        appliedMigrations: healthData.database?.appliedMigrations,
        dbLatencyMs: healthData.database?.latencyMs,
        aiEngine: healthData.aiEngine,
        infrastructure: healthData.infrastructure,
      }),
    });

    // Serverless Edge-Case 2: Migrations 0000-0008 table/column API verification
    const [journeyRes, msRes, teamsRes, plansRes] = await Promise.all([
      page.request.get("/api/student/journey"),
      page.request.get("/api/mentor/milestones"),
      page.request.get("/api/teams"),
      page.request.get("/api/billing/plans"),
    ]);
    records.push({
      area: "Serverless Edge",
      target: "Schema 0000-0008 API Endpoints",
      passed: journeyRes.ok() && msRes.ok() && teamsRes.ok() && plansRes.ok(),
      status: `${journeyRes.status()}/${msRes.status()}/${teamsRes.status()}/${plansRes.status()}`,
      detail: "journey / mentor-milestones / teams / billing-plans",
    });

    // Serverless Edge-Case 3: SSE Stream (/api/realtime/stream)
    const sseDiag = await page.evaluate(async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch("/api/realtime/stream", {
          signal: controller.signal,
          headers: { Accept: "text/event-stream" },
        });
        const contentType = res.headers.get("content-type") || "";
        const reader = res.body?.getReader();
        let firstChunk = "";
        if (reader) {
          const readRes = await reader.read();
          firstChunk = new TextDecoder().decode(readRes.value || new Uint8Array());
          await reader.cancel().catch(() => {});
        }
        clearTimeout(timeoutId);
        return { ok: res.ok, status: res.status, contentType, firstChunk: firstChunk.slice(0, 140) };
      } catch (err) {
        clearTimeout(timeoutId);
        return { ok: false, status: 0, contentType: "", firstChunk: String(err) };
      }
    });
    records.push({
      area: "Serverless Edge",
      target: "SSE /api/realtime/stream",
      passed:
        sseDiag.ok &&
        sseDiag.contentType.includes("text/event-stream") &&
        sseDiag.firstChunk.includes("connected"),
      status: sseDiag.status,
      detail: `${sseDiag.contentType} | ${sseDiag.firstChunk.replace(/\n/g, " ")}`,
    });

    // Serverless Edge-Case 4: File Upload (/api/uploads) persistence & FS handling
    const uploadBuf = Buffer.from(VALID_1PX_PNG_BASE64, "base64");
    const uploadRes = await page.request.post("/api/uploads", {
      multipart: {
        file: {
          name: "live-audit-1px.png",
          mimeType: "image/png",
          buffer: uploadBuf,
        },
        category: "audit",
      },
    });
    const uploadJson = await uploadRes.json().catch(() => ({}));
    let uploadReadBackStatus: number | string = "skipped";
    if (uploadRes.ok() && uploadJson.data?.url) {
      const getUploadedRes = await page.request.get(uploadJson.data.url);
      uploadReadBackStatus = getUploadedRes.status();
      if (uploadJson.data?.id) {
        await page.request.delete(`/api/uploads?id=${encodeURIComponent(uploadJson.data.id)}`);
      }
    }
    const bucketConfigured = Boolean(healthData.infrastructure?.bucketConfigured);
    const uploadPassed = bucketConfigured
      ? uploadRes.ok() && uploadReadBackStatus === 200
      : uploadRes.ok();
    records.push({
      area: "Serverless Edge",
      target: "POST /api/uploads",
      passed: uploadPassed,
      status: uploadRes.status(),
      detail: `storageMode=${healthData.infrastructure?.storageMode || "unknown"}, bucketConfigured=${bucketConfigured}, readBack=${uploadReadBackStatus}, msg=${uploadJson.error || "ok"}`,
    });

    console.log("\n=== LIVE ADMIN & SERVERLESS EDGE AUDIT MATRIX ===");
    console.log(JSON.stringify(records, null, 2));

    const failures = records.filter((r) => !r.passed);
    expect(failures, `Admin/Serverless audit failures: ${JSON.stringify(failures)}`).toEqual([]);
  });
});
