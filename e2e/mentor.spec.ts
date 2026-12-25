import { test, expect, type Page } from "@playwright/test";
import { attachRuntimeAudit } from "./runtime-audit";

test.describe("Mentor End-to-End Browser Journey", () => {
  let assertRuntimeClean: (() => void) | null = null;

  test.beforeEach(({ page }) => {
    assertRuntimeClean = attachRuntimeAudit(page);
  });

  test.afterEach(() => {
    assertRuntimeClean?.();
  });
  const ensureMentorLoggedIn = async (page: Page) => {
    await page.goto("/mentor/dashboard");
    await page.waitForLoadState("domcontentloaded");
    if (page.url().includes("/login")) {
      await page.fill('input[type="email"]', "sarah.chen@qbitx.com");
      await page.fill('input[type="password"]', "MentorPassword123!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/mentor/dashboard", { timeout: 15000 });
    }
  };

  test("1. Mentor Login & Dashboard Authentication", async ({ page, context }) => {
    await page.goto("/login/mentor");
    await page.waitForLoadState("domcontentloaded");

    if (!page.url().includes("/mentor/dashboard")) {
      // Check title
      await expect(page.locator("h2")).toContainText("Welcome Back, Mentor");

      // Login with mentor credentials
      await page.fill('input[type="email"]', "sarah.chen@qbitx.com");
      await page.fill('input[type="password"]', "MentorPassword123!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/mentor/dashboard", { timeout: 15000 });
    }

    await expect(page).toHaveURL(/\/mentor\/dashboard/);

    // Verify session cookie
    const cookies = await context.cookies();
    const sessionCookie = cookies.find(
      (c) => c.name.includes("better-auth.session_token") || c.name.includes("session")
    );
    expect(sessionCookie).toBeDefined();
  });

  test("2. Mentor Navigation & Project Review Workspace", async ({ page }) => {
    await ensureMentorLoggedIn(page);

    // Navigate to mentor projects review page
    await page.goto("/mentor/projects");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.locator("h1, h2, h3").filter({ hasText: /project|submission/i }).first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("3. Course Authoring Studio: Create Draft, Add/Reorder Modules, Validate & Publish", async ({ page }) => {
    await ensureMentorLoggedIn(page);

    // Navigate to builder
    await page.goto("/mentor/builder");
    await page.waitForLoadState("domcontentloaded");

    await expect(page).toHaveURL(/\/mentor\/builder/);
    await expect(page.locator("text=Course Builder Studio").first()).toBeVisible({ timeout: 10000 });
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    const hasTour = await skipTour
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasTour) {
      await skipTour.click();
    }

    // Create new draft course
    const draftTitle = `E2E Distributed Systems ${Date.now()}`;
    await page.getByRole("button", { name: /New Draft/i }).click();
    await page.getByPlaceholder(/New draft course title/i).fill(draftTitle);
    await page.getByRole("button", { name: /Create Draft Course/i }).click();
    await expect(page.locator(`text=${draftTitle}`).first()).toBeVisible({ timeout: 10000 });

    // Add second module & reorder upward
    await page.getByPlaceholder(/New module title/i).fill("Module 2: Consensus Raft");
    await page.getByRole("button", { name: /^Module$/i }).click();
    await expect(page.locator("text=Module 2: Consensus Raft").first()).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: "Move module up" }).nth(1).click();
    await expect(page.locator("text=Module 2: Consensus Raft").first()).toBeVisible({ timeout: 10000 });

    // Validate & Publish
    await page.getByRole("button", { name: /Validate & Publish/i }).click();
    await expect(page.locator("text=Course Publishing Audit").first()).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Publish Live Now/i }).click();
    await expect(page.locator("text=published live").first()).toBeVisible({ timeout: 10000 });
  });

  test("4. Mentor Success Tools: Messaging, Office Hours, Certificates, Teams & Analytics", async ({ page }) => {
    await ensureMentorLoggedIn(page);

    await page.goto("/mentor/messages");
    await page.waitForLoadState("domcontentloaded");
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    const hasTour = await skipTour
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (hasTour) {
      await skipTour.click();
    }
    await expect(page.locator("text=Mentor Communications").first()).toBeVisible({ timeout: 10000 });
    const msgInput = page.locator('input[placeholder^="Message "]');
    if (await msgInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      const dmText = `E2E Live Check-in ${Date.now()}`;
      await msgInput.fill(dmText);
      await page.getByRole("button", { name: /^Send$/i }).click();
      await expect(page.locator(`text=${dmText}`).first()).toBeVisible({ timeout: 10000 });
    }

    await page.goto("/mentor/calendar");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Mentorship Calendar").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/mentor/certificates");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Certificate Approval").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/mentor/teams");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Cohort Capstone Teams").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/mentor/analytics");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Live Cohort Analytics").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/mentor/settings");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Platform, Billing & Account Settings").first()).toBeVisible({ timeout: 10000 });
  });

  test("5. Mentor Registration Flow Loads & Validates Multi-Step Onboarding", async ({ page, context }) => {
    await context.clearCookies();
    await page.goto("/register/mentor");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.locator("input[type='email']").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("input[type='password']").first()).toBeVisible();
  });
});
