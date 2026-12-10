import { defineConfig, devices } from "@playwright/test";

const configuredBaseUrl = (
  process.env.BASE_URL ||
  process.env.PLAYWRIGHT_BASE_URL ||
  "http://localhost:3007"
).replace(/\/+$/, "");

const isRemoteBaseUrl =
  /^https:\/\//i.test(configuredBaseUrl) ||
  !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configuredBaseUrl);

const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();

export default defineConfig({
  testDir: "./e2e",
  testIgnore: process.env.LIVE_AUDIT === "true" ? undefined : ["**/live-vercel-audit.spec.ts"],
  fullyParallel: false, // Run sequentially for database state consistency
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  timeout: isRemoteBaseUrl ? 90000 : 45000,
  use: {
    baseURL: configuredBaseUrl,
    extraHTTPHeaders: bypassSecret
      ? { "x-vercel-protection-bypass": bypassSecret }
      : undefined,
    trace: "on-first-retry",
    headless: true,
  },
  projects: [
    {
      name: "Desktop Chrome",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "Mobile Responsive",
      use: { ...devices["Pixel 5"] },
    },
  ],
  webServer: isRemoteBaseUrl
    ? undefined
    : {
        command: "npx next start -p 3007",
        url: "http://localhost:3007/login",
        reuseExistingServer: false,
        timeout: 30000,
        env: {
          ALLOW_PGLITE_TEST: "true",
        },
      },
});
