import { describe, it, expect, beforeAll } from "vitest";
import { ensureDemoAccounts, DEMO_ACCOUNTS } from "@/server/auth/demo-accounts";
import { ensureDbSchema } from "@/server/db/init";
import { auth } from "@/server/auth";
import { POST, GET } from "@/app/api/auth/demo-login/route";
import { createCheckoutSession } from "@/server/billing";
import { NextRequest } from "next/server";

describe("Demo Authentication & Provisioning Test Suite", () => {
  beforeAll(async () => {
    process.env.ALLOW_PGLITE_TEST = "true";
    await ensureDbSchema();
    await ensureDemoAccounts();
  });

  it("provisions all 3 demo accounts with correct roles and password123", async () => {
    for (const [roleKey, config] of Object.entries(DEMO_ACCOUNTS)) {
      const signInRes = await auth.api.signInEmail({
        body: {
          email: config.email,
          password: config.password,
        },
      });

      expect(signInRes.user).toBeDefined();
      expect(signInRes.user.email).toBe(config.email);
      expect(signInRes.token).toBeDefined();
      if (roleKey === "admin") {
        expect(["admin", "super_admin"]).toContain(signInRes.user.role);
      } else {
        expect(signInRes.user.role).toBe(config.role);
      }
    }
  });

  it("POST /api/auth/demo-login authenticates and sets session cookie for student, mentor, admin", async () => {
    for (const role of ["student", "mentor", "admin"] as const) {
      const req = new NextRequest("http://localhost:3000/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);

      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.user).toBeDefined();
      expect(json.redirectUrl).toBe(DEMO_ACCOUNTS[role].redirectUrl);

      const cookie = res.headers.get("set-cookie");
      expect(cookie).toBeTruthy();
      expect(cookie).toContain("better-auth.session_token");
    }
  });

  it("GET /api/auth/demo-login?role=mentor redirects with session cookie", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/demo-login?role=mentor", {
      method: "GET",
    });

    const res = await GET(req);
    expect([302, 307]).toContain(res.status);
    expect(res.headers.get("location")).toContain("/mentor/dashboard");

    const cookie = res.headers.get("set-cookie");
    expect(cookie).toBeTruthy();
    expect(cookie).toContain("better-auth.session_token");
  });

  it("blocks /api/auth/demo-login and paid demo checkout when QBITX_DEMO_MODE=false", async () => {
    const origDemoMode = process.env.QBITX_DEMO_MODE;
    const origStripe = process.env.STRIPE_SECRET_KEY;

    try {
      process.env.QBITX_DEMO_MODE = "false";
      delete process.env.STRIPE_SECRET_KEY;

      const statusRes = await GET(
        new NextRequest("http://localhost:3000/api/auth/demo-login?status=1", { method: "GET" })
      );
      expect(statusRes.status).toBe(200);
      const statusJson = await statusRes.json();
      expect(statusJson.demoMode).toBe(false);

      const postBlocked = await POST(
        new NextRequest("http://localhost:3000/api/auth/demo-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "student" }),
        })
      );
      expect(postBlocked.status).toBe(403);

      const getBlocked = await GET(
        new NextRequest("http://localhost:3000/api/auth/demo-login?role=student", { method: "GET" })
      );
      expect(getBlocked.status).toBe(403);

      await expect(
        createCheckoutSession({
          userId: "usr-prod-check",
          userEmail: "real.user@example.com",
          planSlug: "pro",
          origin: "http://localhost:3000",
        })
      ).rejects.toThrow(/STRIPE_SECRET_KEY/);
    } finally {
      if (origDemoMode === undefined) {
        delete process.env.QBITX_DEMO_MODE;
      } else {
        process.env.QBITX_DEMO_MODE = origDemoMode;
      }
      if (origStripe !== undefined) {
        process.env.STRIPE_SECRET_KEY = origStripe;
      }
    }
  });
});
