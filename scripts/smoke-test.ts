/**
 * Post-deploy HTTP smoke test for QbitX.
 * Usage:
 *   npm run smoke-test
 *   npm run smoke-test -- https://qbitx.example.com
 *   BASE_URL=http://127.0.0.1:3008 npm run smoke-test
 */

interface SmokeCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const rawTarget = process.argv[2] || process.env.BASE_URL || "http://127.0.0.1:3000";
const baseUrl = rawTarget.replace(/\/+$/, "");
const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();

async function checkEndpoint(
  name: string,
  path: string,
  options?: {
    method?: "GET" | "POST";
    expectedStatus?: number;
    validate?: (res: Response, body: string) => string | null;
  }
): Promise<SmokeCheckResult> {
  const url = `${baseUrl}${path}`;
  const expectedStatus = options?.expectedStatus ?? 200;
  try {
    const res = await fetch(url, {
      method: options?.method ?? "GET",
      redirect: "manual",
      headers: bypassSecret
        ? { "x-vercel-protection-bypass": bypassSecret }
        : undefined,
    });
    const body = await res.text();
    if (res.status !== expectedStatus) {
      return {
        name,
        passed: false,
        detail: `Expected HTTP ${expectedStatus}, received HTTP ${res.status}`,
      };
    }

    if (options?.validate) {
      const failureReason = options.validate(res, body);
      if (failureReason) {
        return { name, passed: false, detail: failureReason };
      }
    }

    return {
      name,
      passed: true,
      detail: `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      name,
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runSmokeTests() {
  console.log(`\nRunning QbitX smoke suite against: ${baseUrl}\n`);

  const results: SmokeCheckResult[] = [];

  // 1. Public pages & SEO routes (200 OK)
  results.push(await checkEndpoint("GET / (Landing)", "/"));
  results.push(await checkEndpoint("GET /courses (Catalog)", "/courses"));
  results.push(await checkEndpoint("GET /mentors (Directory)", "/mentors"));
  results.push(await checkEndpoint("GET /docs (Live Docs)", "/docs"));
  results.push(await checkEndpoint("GET /favicon.ico", "/favicon.ico"));
  results.push(
    await checkEndpoint("GET /opengraph-image", "/opengraph-image", {
      validate: (res) =>
        (res.headers.get("content-type") || "").includes("image/png")
          ? null
          : "Expected image/png content-type for OpenGraph image",
    })
  );
  results.push(
    await checkEndpoint("GET /robots.txt", "/robots.txt", {
      validate: (_res, body) =>
        body.includes("Sitemap:") ? null : "Missing Sitemap directive in robots.txt",
    })
  );
  results.push(
    await checkEndpoint("GET /sitemap.xml", "/sitemap.xml", {
      validate: (_res, body) =>
        body.includes("<urlset") && body.includes("/courses")
          ? null
          : "Missing expected <urlset> or /courses entry in sitemap.xml",
    })
  );

  // 2. Public JSON liveness, DB readiness & billing endpoints (200 OK)
  results.push(
    await checkEndpoint("GET /api/health/live", "/api/health/live", {
      validate: (_res, body) => {
        try {
          const json = JSON.parse(body) as { status?: string; uptimeSeconds?: number };
          return json.status === "ok" && typeof json.uptimeSeconds === "number"
            ? null
            : `Live probe returned unexpected payload: ${body}`;
        } catch {
          return "Invalid JSON response";
        }
      },
    })
  );

  results.push(
    await checkEndpoint("GET /api/health/db", "/api/health/db", {
      validate: (_res, body) => {
        try {
          const json = JSON.parse(body) as {
            success?: boolean;
            status?: string;
            database?: string;
          };
          return json.success === true && json.status === "ok" && json.database === "reachable"
            ? null
            : `Health payload did not report reachable ok status: ${body}`;
        } catch {
          return "Invalid JSON response";
        }
      },
    })
  );

  results.push(
    await checkEndpoint("GET /api/billing/plans", "/api/billing/plans", {
      validate: (_res, body) => {
        try {
          const json = JSON.parse(body) as { success?: boolean; data?: unknown[] };
          return json.success && Array.isArray(json.data) && json.data.length > 0
            ? null
            : "Expected non-empty plans list";
        } catch {
          return "Invalid JSON response";
        }
      },
    })
  );

  // 3. Required HTTP security & observability headers
  results.push(
    await checkEndpoint("Security & Tracing Headers on /", "/", {
      validate: (res) => {
        const missing: string[] = [];
        if (res.headers.get("x-content-type-options") !== "nosniff") {
          missing.push("x-content-type-options=nosniff");
        }
        if (!res.headers.get("x-frame-options")) {
          missing.push("x-frame-options");
        }
        if (!res.headers.get("referrer-policy")) {
          missing.push("referrer-policy");
        }
        if (!res.headers.get("x-request-id")) {
          missing.push("x-request-id");
        }
        if (!res.headers.get("content-security-policy")) {
          missing.push("content-security-policy");
        }
        return missing.length === 0 ? null : `Missing headers: ${missing.join(", ")}`;
      },
    })
  );

  // 4. Protected routes enforce 401 when unauthenticated
  results.push(
    await checkEndpoint("Auth 401: /api/student/dashboard", "/api/student/dashboard", {
      expectedStatus: 401,
    })
  );
  results.push(
    await checkEndpoint("Auth 401: /api/admin/stats", "/api/admin/stats", {
      expectedStatus: 401,
    })
  );
  results.push(
    await checkEndpoint("Auth 401: POST /api/cron/run", "/api/cron/run", {
      method: "POST",
      expectedStatus: 401,
    })
  );

  let failures = 0;
  for (const r of results) {
    const icon = r.passed ? "PASS" : "FAIL";
    console.log(`[${icon}] ${r.name} — ${r.detail}`);
    if (!r.passed) failures += 1;
  }

  console.log(
    `\nSmoke summary: ${results.length - failures}/${results.length} checks passed.\n`
  );

  if (failures > 0) {
    process.exit(1);
  }
}

runSmokeTests().catch((err) => {
  console.error("Fatal smoke test error:", err);
  process.exit(1);
});
