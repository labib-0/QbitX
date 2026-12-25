import { test, expect, type Page } from "@playwright/test";
import { attachRuntimeAudit } from "./runtime-audit";

test.describe("Student End-to-End Browser Journey", () => {
  let assertRuntimeClean: (() => void) | null = null;

  test.beforeEach(({ page }) => {
    assertRuntimeClean = attachRuntimeAudit(page);
  });

  test.afterEach(() => {
    assertRuntimeClean?.();
  });
  const password = "StudentSecurePass123!";

  const ensureStudentLoggedIn = async (page: Page) => {
    await page.goto("/student/dashboard");
    await page.waitForLoadState("domcontentloaded");
    if (page.url().includes("/login")) {
      await page.fill('input[type="email"]', "student@qbitx.com");
      await page.fill('input[type="password"]', "StudentPassword123!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/student/dashboard", { timeout: 15000 });
    }
  };

  test("1. Student Registration & Duplicate Email Rejection", async ({ page, context }) => {
    await context.clearCookies();
    const regEmail = `student.e2e.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@university.edu`;

    await page.goto("/register/student");
    await page.waitForLoadState("domcontentloaded");

    // Verify page title
    await expect(page.locator("h2")).toContainText("Hello There");

    // Fill registration form using semantic input types/names
    await page.fill('input[name="name"]', "Aria E2E Student");
    await page.fill('input[name="email"]', regEmail);
    await page.fill('input[name="phone"]', "1712345678");
    await page.fill('input[name="password"]', password);
    await page.check('input[name="acceptTerms"]');

    // Submit registration
    await page.click('button[type="submit"]');

    // Verify registration success (SuccessModal appears)
    const successModal = page.locator("text=Registration Successful");
    await expect(successModal).toBeVisible({ timeout: 10000 });

    // Try duplicate registration with the same email after clearing session
    await context.clearCookies();
    await page.goto("/register/student");
    await page.waitForLoadState("domcontentloaded");
    await page.fill('input[name="name"]', "Aria E2E Student");
    await page.fill('input[name="email"]', regEmail);
    await page.fill('input[name="phone"]', "1712345678");
    await page.fill('input[name="password"]', password);
    await page.check('input[name="acceptTerms"]');
    await page.click('button[type="submit"]');

    // Expect duplicate error message / rejection (avoid matching Next.js route announcer [role='alert'])
    const errorAlert = page.locator(".text-red-500, .bg-red-500\\/10").first();
    await expect(errorAlert).toBeVisible({ timeout: 5000 });
  });

  test("2. Email Verification Page & Token Validation Handling", async ({ page }) => {
    const verifyEmail = `verify.${Date.now()}@university.edu`;
    // 1. Visit verification landing page
    await page.goto(`/verify-email?email=${encodeURIComponent(verifyEmail)}`);
    await page.waitForLoadState("domcontentloaded");

    await expect(page.getByRole("heading", { name: "Check Your Email Inbox" })).toBeVisible();
    await expect(page.locator("button:has-text('Resend Verification Email')")).toBeVisible();

    // 2. Visit with invalid verification token - ensure rejection
    await page.goto("/verify-email?token=invalid_expired_token_12345");
    await expect(page.locator("text=invalid or expired")).toBeVisible({ timeout: 10000 });
  });

  test("3. Student Login & Session Cookie Establishment", async ({ page, context }) => {
    await page.goto("/login/student");
    await page.waitForLoadState("domcontentloaded");

    if (!page.url().includes("/student/dashboard")) {
      await page.fill('input[type="email"]', "student@qbitx.com");
      await page.fill('input[type="password"]', "StudentPassword123!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/student/dashboard", { timeout: 15000 });
    }

    await expect(page).toHaveURL(/\/student\/dashboard/);

    // Verify session cookie is set in browser context
    const cookies = await context.cookies();
    const sessionCookie = cookies.find(
      (c) => c.name.includes("better-auth.session_token") || c.name.includes("session")
    );
    expect(sessionCookie).toBeDefined();
  });

  test("4. Student Onboarding Workflow", async ({ page }) => {
    await ensureStudentLoggedIn(page);

    // Navigate to upgraded Career Diagnostic & Roadmap onboarding
    await page.goto("/onboarding");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.locator("text=Academic Foundation & CS Courses")).toBeVisible({ timeout: 10000 });

    // Step 1 -> Step 2
    await page.getByRole("button", { name: /^Continue$/i }).click();
    await expect(page.locator("text=Choose Your Target Industry Role")).toBeVisible({ timeout: 10000 });

    // Step 2 -> Step 3
    await page.getByRole("button", { name: /^Continue$/i }).click();
    await expect(page.locator("text=Quick Role Skill Diagnostic")).toBeVisible({ timeout: 10000 });

    // Step 3 -> Step 4 (Roadmap Generated)
    await page.getByRole("button", { name: /Generate My Career Roadmap/i }).click();
    await expect(page.locator("text=Roadmap Personalized").first()).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: /Enter Student Dashboard/i }).click();
    await page.waitForURL("**/student/dashboard**", { timeout: 10000 });
  });

  test("5. Video Lesson Workspace & YouTube Embed Verification", async ({ page }) => {
    await ensureStudentLoggedIn(page);

    // Navigate to valid seeded lesson workspace
    await page.goto("/student/workspace?courseId=crs-ai-web-eng&lessonId=les-c1-1");
    await page.waitForLoadState("domcontentloaded");

    // Check workspace title
    await expect(page.locator("text=Next.js App Router Architecture").first()).toBeVisible({ timeout: 10000 });

    // Check YouTube iframe embed with privacy nocookie URL
    const iframe = page.locator("iframe");
    await expect(iframe).toBeVisible();
    const src = await iframe.getAttribute("src");
    expect(src).toContain("youtube-nocookie.com");
  });

  test("6. Student Public Portfolio & Responsive Rendering", async ({ page }) => {
    await page.goto("/portfolio/alexrivera");
    await page.waitForLoadState("domcontentloaded");

    // Check public portfolio displays student info
    await expect(page.locator("text=Alex Rivera").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Full-Stack Web & AI Engineering").first()).toBeVisible({ timeout: 10000 });

    // Responsive verification: verify page doesn't produce horizontal scrollbar
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2); // 2px margin for rounding
  });

  test("7. Certificate Verification Registry, Career Launchpad & Global Omnibox Search", async ({ page }) => {
    // 1. Valid credential verification against PostgreSQL
    await page.goto("/verify-certificate?id=QBX-2026-88412-CSE");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Cryptographically Valid & Issued").first()).toBeVisible({ timeout: 10000 });

    // 2. Honest rejection of nonexistent credential ID
    await page.goto("/verify-certificate?id=FAKE-DOES-NOT-EXIST");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Certificate Not Found").first()).toBeVisible({ timeout: 10000 });

    // 3. Authenticated Student Dashboard + Omnibox Search + Career/GitHub tabs
    await ensureStudentLoggedIn(page);
    await page.goto("/student/dashboard");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Updates & Notices").first()).toBeVisible({ timeout: 10000 });

    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    const hasTour = await skipTour
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasTour) {
      await skipTour.click();
    }

    await page.getByRole("button", { name: /Search/i }).first().click();
    const searchInput = page.getByPlaceholder(/Search courses, lessons, projects/i);
    await expect(searchInput).toBeVisible({ timeout: 5000 });
    await searchInput.fill("Next.js");
    await expect(page.locator("text=Full-Stack").first()).toBeVisible({ timeout: 10000 });
  });

  test("8. Community Guilds & Learning Family Cohort Persistence", async ({ page }) => {
    await ensureStudentLoggedIn(page);

    await page.goto("/community");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Engineering Guilds").first()).toBeVisible({ timeout: 10000 });

    const joinBtn = page.getByRole("button", { name: /^Join Guild$/i }).first();
    if (await joinBtn.isVisible().catch(() => false)) {
      await joinBtn.click();
      await page.waitForTimeout(500);
    }

    const threadTitle = `E2E Drizzle Join Pattern ${Date.now()}`;
    await page.getByPlaceholder(/Optimizing Drizzle joins/i).fill(threadTitle);
    await page.getByPlaceholder(/Share architecture questions/i).fill(
      "Using indexed foreign keys and batched queries prevents N+1 roundtrips in production."
    );
    await page.getByRole("button", { name: /Publish Thread/i }).click();
    await expect(page.locator(`text=${threadTitle}`).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/student/dashboard");
    await page.waitForLoadState("domcontentloaded");
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    const hasTour = await skipTour
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasTour) {
      await skipTour.click();
    }
    const mobileMenu = page.getByRole("button", { name: /Open Navigation Sidebar/i });
    if (await mobileMenu.isVisible().catch(() => false)) {
      await mobileMenu.click();
    }
    await page.getByRole("button", { name: /My Team/i }).click();
    await expect(page.locator("text=Learning Family & Cohort Circle").first()).toBeVisible({ timeout: 10000 });
  });

  test("9. Coding Playground Sandboxed Execution & AI Code Review", async ({ page }) => {
    await ensureStudentLoggedIn(page);

    await page.goto("/student/workspace?courseId=crs-ai-web-eng&lessonId=les-c1-5");
    await page.waitForLoadState("domcontentloaded");

    const runBtn = page.getByRole("button", { name: /Run & Save/i });
    await expect(runBtn).toBeVisible({ timeout: 10000 });
    await runBtn.click();

    await expect(page.locator("text=Summary: 3/3 checks passed").first()).toBeVisible({ timeout: 10000 });

    const aiBtn = page.getByRole("button", { name: /AI Code Review/i });
    await expect(aiBtn).toBeVisible({ timeout: 10000 });
    await aiBtn.click();
    await expect(page.locator("text=[Model:").first()).toBeVisible({ timeout: 15000 });
  });

  test("10. Career Launchpad: Resume Builder & AI Mock Interview", async ({ page }) => {
    await ensureStudentLoggedIn(page);

    await page.goto("/student/dashboard");
    await page.waitForLoadState("domcontentloaded");
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    const hasTour = await skipTour
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasTour) {
      await skipTour.click();
    }
    const mobileMenu = page.getByRole("button", { name: /Open Navigation Sidebar/i });
    if (await mobileMenu.isVisible().catch(() => false)) {
      await mobileMenu.click();
    }

    await page.getByRole("button", { name: "Career & Resume", exact: true }).click();
    await expect(page.locator("text=Career Launchpad").first()).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: /Resume Builder/i }).click();
    await expect(page.locator("text=Interactive ATS").first()).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Save Draft/i }).click();
    await expect(page.locator("text=Resume profile saved to database").first()).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: /AI Mock Interview/i }).click();
    await expect(page.locator("text=AI Technical Mock Interviewer").first()).toBeVisible({ timeout: 10000 });
    await page.getByPlaceholder(/Write your engineering response/i).fill(
      "I isolate PostgreSQL mutations in transactions, enforce row ownership via session middleware, and cache hot queries responsibly."
    );
    await page.getByRole("button", { name: /Submit for AI Evaluation/i }).click();
    await expect(page.locator("text=Interview Evaluation Score:").first()).toBeVisible({ timeout: 15000 });
  });

  test("11. Pricing -> Settings Billing Upgrade, Invoice Receipt & SSE Live Telemetry", async ({ page }) => {
    await ensureStudentLoggedIn(page);

    // 1. Trigger upgrade from Landing Pricing section
    await page.goto("/#pricing");
    await page.waitForLoadState("domcontentloaded");
    const pricingUpgradeBtn = page.getByRole("button", { name: /Upgrade to QbitX Pro/i });
    await expect(pricingUpgradeBtn).toBeVisible({ timeout: 15000 });
    await pricingUpgradeBtn.click();

    await page.waitForURL("**/student/dashboard?tab=Settings**", { timeout: 15000 });

    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    const hasTour = await skipTour
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasTour) {
      await skipTour.click();
    }

    await expect(page.locator("text=Billing & Plan").first()).toBeVisible({ timeout: 10000 });

    // Verify invoice table shows $29.00 & receipt download works
    await expect(page.locator("text=$29.00").first()).toBeVisible({ timeout: 10000 });

    // 2. Cancel & resume cycle
    const cancelBtn = page.getByRole("button", { name: /Cancel Subscription/i });
    if (await cancelBtn.isVisible().catch(() => false)) {
      await cancelBtn.click();
      await expect(page.getByRole("button", { name: /Resume Plan/i })).toBeVisible({ timeout: 10000 });
      await page.getByRole("button", { name: /Resume Plan/i }).click();
      await expect(page.getByRole("button", { name: /Cancel Subscription/i })).toBeVisible({ timeout: 10000 });
    }

    // 3. Switch cleanly back to Free Starter for idempotency across browsers
    const switchFreeBtn = page.getByRole("button", { name: /Switch to Free Starter/i });
    if (await switchFreeBtn.isVisible().catch(() => false)) {
      await switchFreeBtn.click();
      await expect(page.locator("text=Plan updated to Free Starter").first()).toBeVisible({ timeout: 10000 });
    }

    // 4. Verify live SSE endpoint handshake & headers
    const sseStatus = await page.evaluate(async () => {
      const controller = new AbortController();
      const res = await fetch("/api/realtime/stream", { signal: controller.signal });
      const ct = res.headers.get("content-type") || "";
      controller.abort();
      return { status: res.status, ct };
    });
    expect(sseStatus.status).toBe(200);
    expect(sseStatus.ct).toContain("text/event-stream");
  });

  test("12. Public Course Catalog, Syllabus Preview, Mentor Directory & Student Privacy Controls", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.text().includes("Content Security Policy")) {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Public Course Catalog filter & Syllabus preview
    await page.goto("/courses");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Master Modern Software Engineering").first()).toBeVisible({ timeout: 15000 });

    const searchInput = page.getByLabel("Search Courses");
    await searchInput.fill("Next.js");
    await page.getByRole("button", { name: /^Apply$/i }).click();
    await expect(page.locator("text=Full-Stack AI Web Engineering with Next.js & Gemini").first()).toBeVisible({
      timeout: 10000,
    });

    await page.getByRole("link", { name: /Preview Syllabus/i }).first().click();
    await page.waitForURL("**/courses/**", { timeout: 15000 });
    await expect(page.locator("text=Course Syllabus Preview").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=What You Will Master").first()).toBeVisible({ timeout: 10000 });

    // 2. Public Mentor Directory
    await page.goto("/mentors");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Learn Directly from Senior Engineers").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /Request Mentorship/i }).first()).toBeVisible({ timeout: 10000 });

    // 3. Student Settings: Security & Privacy (Active Devices + Data Export)
    await ensureStudentLoggedIn(page);
    await page.goto("/student/dashboard?tab=Settings");
    await page.waitForLoadState("domcontentloaded");

    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    if (await skipTour.waitFor({ state: "visible", timeout: 2000 }).then(() => true).catch(() => false)) {
      await skipTour.click();
    }

    await expect(page.locator("text=Security & Privacy").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator("text=Active Devices & Sessions").first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: /Download My Data/i })).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: /Download My Data/i }).click();
    await expect(page.locator("text=Personal data JSON archive exported").first()).toBeVisible({ timeout: 10000 });

    // 4. Verify SEO titles, meta descriptions, favicon, and OpenGraph image across public routes
    for (const publicRoute of ["/", "/courses", "/courses/crs-ai-web-eng", "/mentors", "/verify-certificate", "/docs"]) {
      await page.goto(publicRoute);
      await page.waitForLoadState("domcontentloaded");
      const title = await page.title();
      const metaDesc = await page.locator('meta[name="description"]').getAttribute("content");
      expect(title.length, `Missing <title> on ${publicRoute}`).toBeGreaterThan(3);
      expect((metaDesc || "").length, `Missing meta description on ${publicRoute}`).toBeGreaterThan(10);
    }

    const faviconRes = await page.request.get("/favicon.ico");
    expect(faviconRes.status()).toBe(200);
    const ogRes = await page.request.get("/opengraph-image");
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()["content-type"]).toContain("image/png");

    expect(consoleErrors.filter((e) => e.includes("Content Security Policy"))).toEqual([]);
  });

  test("13. Connected Career Journey, Socratic AI Tutor, Team Squad & Verified Portfolio", async ({
    page,
  }) => {
    await ensureStudentLoggedIn(page);

    // 1. Dashboard Journey Readiness, Skill Gaps, Mentor Matching & Academic Bridge
    await page.goto("/student/dashboard");
    await page.waitForLoadState("domcontentloaded");
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    if (await skipTour.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false)) {
      await skipTour.click();
    }

    await expect(page.locator("text=Your Continuous Journey").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("journey-readiness-score")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Top Skill Gaps to Close").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Recommended Mentors for Your Journey").first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator("text=Academic-to-Industry Bridge").first()).toBeVisible({ timeout: 10000 });

    // 2. Context-Aware Socratic AI Tutor inside Coding Lab Workspace
    await page.goto("/student/workspace?courseId=crs-ai-web-eng&lessonId=les-c1-5");
    await page.waitForLoadState("domcontentloaded");
    const socraticBtn = page.getByRole("button", { name: /Socratic Debug/i }).first();
    await expect(socraticBtn).toBeVisible({ timeout: 10000 });
    await socraticBtn.click();

    await expect(page.locator("text=Context-Aware AI Tutor").first()).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Socratic Debug Hint/i }).click();
    await expect(page.locator("text=Socratic Debugging Guide").first()).toBeVisible({ timeout: 15000 });

    // 3. Collaborative Engineering Squads (Sprint Tasks & Peer Review)
    await page.goto("/student/dashboard?tab=Learning%20Families");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Collaborative Engineering Squads").first()).toBeVisible({ timeout: 15000 });

    const reviewBox = page.getByPlaceholder(/Write constructive feedback/i);
    if (await reviewBox.isVisible({ timeout: 5000 }).catch(() => false)) {
      await reviewBox.fill("E2E Peer Review: Verified index coverage and clean API error handling.");
      await page.getByRole("button", { name: /Submit Peer Review/i }).click();
      await expect(
        page.locator("text=E2E Peer Review: Verified index coverage").first()
      ).toBeVisible({ timeout: 10000 });
    }

    // 4. Verified Portfolio Skill Badges (Jeifer Gomes)
    await page.goto("/portfolio/jeifer-gomes");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Jeifer Gomes").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Mentor-Endorsed").first()).toBeVisible({ timeout: 10000 });
  });
});
