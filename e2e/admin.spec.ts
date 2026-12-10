import { test, expect, type Page } from "@playwright/test";
import { attachRuntimeAudit } from "./runtime-audit";

test.describe("Administrator End-to-End Browser Journey", () => {
  let assertRuntimeClean: (() => void) | null = null;

  test.beforeEach(({ page }) => {
    assertRuntimeClean = attachRuntimeAudit(page);
  });

  test.afterEach(() => {
    assertRuntimeClean?.();
  });
  const ensureAdminLoggedIn = async (page: Page) => {
    await page.goto("/admin/dashboard");
    await page.waitForLoadState("domcontentloaded");
    if (page.url().includes("/login")) {
      await page.fill('input[type="email"]', "admin@qbitx.com");
      await page.fill('input[type="password"]', "AdminPassword123!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/admin/dashboard", { timeout: 15000 });
    }
  };

  test("1. Admin Login & Access Enforcement", async ({ page, context }) => {
    await page.goto("/login/student");
    await page.waitForLoadState("domcontentloaded");

    if (!page.url().includes("/admin/dashboard")) {
      await page.fill('input[type="email"]', "admin@qbitx.com");
      await page.fill('input[type="password"]', "AdminPassword123!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/admin/dashboard", { timeout: 15000 });
    }

    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.locator("text=Monthly Recurring Revenue").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Plan Tier Distribution").first()).toBeVisible({ timeout: 10000 });

    // Verify session cookie exists
    const cookies = await context.cookies();
    const sessionCookie = cookies.find(
      (c) => c.name.includes("better-auth.session_token") || c.name.includes("session")
    );
    expect(sessionCookie).toBeDefined();
  });

  test("2. Admin Course Management & Oversight", async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // Navigate to courses management
    await page.goto("/admin/courses");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.locator("body")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/courses/);
  });

  test("3. Admin User Management Interactive Search", async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // Navigate to user management
    await page.goto("/admin/users");
    await page.waitForLoadState("domcontentloaded");

    await expect(page).toHaveURL(/\/admin\/users/);
    const searchInput = page.getByPlaceholder(/Search name, email, or role/i);
    await expect(searchInput).toBeVisible({ timeout: 10000 });
    await searchInput.fill("jeifer");
    await expect(page.locator("text=Jeifer Gomes").first()).toBeVisible({ timeout: 10000 });
  });

  test("4. Admin Audit Logs Inspection", async ({ page }) => {
    await ensureAdminLoggedIn(page);

    // Navigate to audit log viewer
    await page.goto("/admin/audit");
    await page.waitForLoadState("domcontentloaded");

    await expect(page.locator("body")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/audit/);
    await expect(page.locator("text=System Audit Trail").first()).toBeVisible({ timeout: 10000 });
  });

  test("5. Admin Moderation, Organizations, Course Oversight & System Health", async ({ page }) => {
    await ensureAdminLoggedIn(page);

    await page.goto("/admin/moderation");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Moderation Queue").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/organizations");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Partner Universities").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/courses");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Platform Course Oversight").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/health");
    await page.waitForLoadState("domcontentloaded");
    const skipTour = page.getByRole("button", { name: /Skip Tour/i });
    if (await skipTour.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false)) {
      await skipTour.click();
    }
    await expect(page.locator("text=Relational Database").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=AI Provider Orchestrator").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Storage Mode").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Billing Engine").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Maintenance & Cron Jobs").first()).toBeVisible({ timeout: 10000 });

    const runCronBtn = page.getByRole("button", { name: /Run Maintenance Now/i });
    await expect(runCronBtn).toBeVisible({ timeout: 10000 });
    await runCronBtn.click();
    await expect(page.locator("text=Maintenance complete:").first()).toBeVisible({ timeout: 15000 });

    await page.goto("/admin/docs");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator("text=Showcase").first()).toBeVisible({ timeout: 10000 });

    const robotsRes = await page.request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsBody = await robotsRes.text();
    expect(robotsBody).toContain("Sitemap:");

    const sitemapRes = await page.request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapBody = await sitemapRes.text();
    expect(sitemapBody).toContain("<urlset");
  });
});
