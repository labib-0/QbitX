import { test, expect } from "@playwright/test";
import { attachRuntimeAudit } from "./runtime-audit";

test.describe("v1.8.0 Fresh-User Cold-Start, Milestone Approval & Portfolio Flow", () => {
  let assertRuntimeClean: (() => void) | null = null;

  test.beforeEach(({ page }) => {
    assertRuntimeClean = attachRuntimeAudit(page);
  });

  test.afterEach(() => {
    assertRuntimeClean?.();
  });

  test("1. Vision-Aligned Landing Page navigates cleanly to /courses and /mentors", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.getByRole("heading", { name: /Bridge University CS/i }).first()).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page.getByRole("heading", { name: /How the Continuous Journey Works/i }).first()
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: /Socratic AI Tutor/i }).first()).toBeVisible({
      timeout: 10000,
    });

    // Navigate via hero link to /courses
    await page.getByRole("link", { name: /Explore Courses/i }).first().click();
    await page.waitForURL("**/courses", { timeout: 15000 });
    await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 10000 });

    // Return home and navigate to /mentors via hero CTA
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");
    await page.getByRole("link", { name: /Browse Approved Mentors/i }).first().click();
    await page.waitForURL("**/mentors", { timeout: 15000 });
    await expect(page.locator("text=Learn Directly from Senior Engineers").first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("2. Brand-new registered student experiences clean zero-data dashboard, onboarding diagnostic & roadmap generation", async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    const uniqueEmail = `fresh.v18.${Date.now()}.${Math.random().toString(36).slice(2, 6)}@university.edu`;

    await page.goto("/register/student");
    await page.waitForLoadState("domcontentloaded");

    await page.fill('input[name="name"]', "Samira Fresh Student");
    await page.fill('input[name="email"]', uniqueEmail);
    await page.fill('input[name="phone"]', "1711223344");
    await page.fill('input[name="password"]', "FreshStudentPass123!");
    await page.check('input[name="acceptTerms"]');
    await page.click('button[type="submit"]');

    await expect(page.locator("text=Registration Successful").first()).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /Go to Student Dashboard/i }).click();
    await page.waitForURL("**/student/dashboard", { timeout: 15000 });

    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    if (await skipTour.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false)) {
      await skipTour.click();
    }

    // Verify zero-data dashboard: 0% readiness, no NaN anywhere, and honest empty course state
    const readinessBadge = page.getByTestId("journey-readiness-score");
    await expect(readinessBadge).toBeVisible({ timeout: 15000 });
    await expect(readinessBadge).toContainText("0%");
    await expect(page.getByRole("link", { name: /Take Readiness Diagnostic/i }).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator('section[aria-label="Start Your First Track"]').first()).toBeVisible({
      timeout: 10000,
    });

    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("NaN");

    // Launch diagnostic via CTA
    await page.getByRole("link", { name: /Take Readiness Diagnostic/i }).first().click();
    await page.waitForURL("**/onboarding", { timeout: 15000 });

    // Step 1: Select CS subjects & Continue
    await page.getByRole("button", { name: "Data Structures & Algorithms" }).click();
    await page.getByRole("button", { name: "Database Management Systems (DBMS)" }).click();
    await page.getByRole("button", { name: /^Continue$/i }).click();

    // Step 2: Select Backend Systems Engineer & Continue
    await page.getByRole("button", { name: /Backend Systems Engineer/i }).first().click();
    await page.getByRole("button", { name: /^Continue$/i }).click();

    // Step 3: Select skills, answer available diagnostic question if rendered, and generate roadmap
    await page.getByRole("button", { name: "PostgreSQL & SQL" }).click();
    await page.getByRole("button", { name: /Generate My Career Roadmap/i }).click();

    // Step 4: Verify personalized roadmap confirmation & enter dashboard
    await expect(page.locator("text=Roadmap Personalized").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator("text=/\\d+% Ready/").first()).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Enter Student Dashboard/i }).click();
    await page.waitForURL("**/student/dashboard", { timeout: 15000 });

    const skipTourAfter = page.getByRole("button", { name: /Skip Tour/i });
    if (
      await skipTourAfter.waitFor({ state: "visible", timeout: 2000 }).then(() => true).catch(() => false)
    ) {
      await skipTourAfter.click();
    }

    await expect(page.getByTestId("journey-readiness-score")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("text=Backend Systems Engineer").first()).toBeVisible({ timeout: 10000 });
    const postBodyText = await page.locator("body").innerText();
    expect(postBodyText).not.toContain("NaN");
  });

  test("3. Student milestone submit -> Mentor queue review & approval -> Recruiter portfolio proof & cert check", async ({
    page,
    context,
  }) => {
    // 1. Sign in as demo student and submit a project milestone deliverable
    await context.clearCookies();
    await page.goto("/login/student");
    await page.waitForLoadState("domcontentloaded");
    await page.fill('input[type="email"]', "student@qbitx.com");
    await page.fill('input[type="password"]', "StudentPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/student/dashboard", { timeout: 15000 });

    const submitMilestoneRes = await page.request.post("/api/projects/proj-bkash-ledger/milestones", {
      data: {
        milestoneId: "ms-bkash-1",
        checklistCompleted: [
          "Design atomic transfer transaction in PostgreSQL",
          "Enforce non-negative account balances",
        ],
        prUrl: "https://github.com/jeifer-gomes/bkash-ledger-simulator/pull/88",
        submissionNotes: "E2E submission: atomic SQL transaction and constraint checks added.",
        submitForReview: true,
      },
    });
    expect(submitMilestoneRes.status()).toBe(200);

    // 2. Sign in as mentor and review the submitted milestone inside /mentor/assignments?tab=milestones
    await context.clearCookies();
    await page.goto("/login/mentor");
    await page.waitForLoadState("domcontentloaded");
    await page.fill('input[type="email"]', "sarah.chen@qbitx.com");
    await page.fill('input[type="password"]', "MentorPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/mentor/dashboard", { timeout: 15000 });

    await page.goto("/mentor/assignments?tab=milestones");
    await page.waitForLoadState("domcontentloaded");

    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    if (await skipTour.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false)) {
      await skipTour.click();
    }

    await expect(page.locator("text=Project Milestones Queue").first()).toBeVisible({ timeout: 15000 });
    await expect(
      page.locator("text=Milestone 1: Double-Entry Ledger Schema & ACID Transactions").first()
    ).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: /^Review Milestone$/i }).first().click();
    const drawer = page.getByRole("dialog", { name: /Review Milestone/i });
    await expect(drawer).toBeVisible({ timeout: 10000 });

    const feedbackTextarea = drawer.locator("#milestone-rubric-feedback");
    await expect(feedbackTextarea).toBeVisible({ timeout: 10000 });
    await feedbackTextarea.fill("E2E Mentor Approved: Atomic transfer isolation looks production-ready.");

    await drawer.getByRole("button", { name: /^Approve$/i }).click();
    await expect(page.locator("text=approved").first()).toBeVisible({ timeout: 15000 });

    // 3. Visit public portfolio and verify Copy Link, Milestone Proof drawer & Certificate verification link
    await context.clearCookies();
    await page.goto("/portfolio/jeifer-gomes");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.locator("text=Jeifer Gomes").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /Copy Portfolio Link/i })).toBeVisible({
      timeout: 10000,
    });

    const proofBtn = page.getByRole("button", { name: /View Milestone Proof/i }).first();
    await expect(proofBtn).toBeVisible({ timeout: 10000 });
    await proofBtn.click();
    await expect(page.locator("text=Phase 1:").first()).toBeVisible({ timeout: 10000 });

    const certLink = page.locator('a[href^="/verify-certificate?code="]').first();
    await expect(certLink).toBeVisible({ timeout: 10000 });
    await certLink.click();
    await page.waitForURL("**/verify-certificate?code=*", { timeout: 15000 });
    await expect(page.locator("text=Cryptographically Valid & Issued").first()).toBeVisible({
      timeout: 15000,
    });
  });
});
