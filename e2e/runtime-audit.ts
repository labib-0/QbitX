import { expect, type Page } from "@playwright/test";

export interface HttpAuditFailure {
  status: number;
  method: string;
  url: string;
}

export interface LiveRuntimeAuditHandle {
  assertClean: () => void;
  reset: () => void;
  getSnapshot: () => {
    pageErrors: string[];
    consoleErrors: string[];
    criticalConsoleIssues: string[];
    brokenAssets: string[];
    serverErrors: HttpAuditFailure[];
    unexpectedClientErrors: HttpAuditFailure[];
  };
}

function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>(["http://localhost:3007", "http://127.0.0.1:3007"]);
  const envUrl = process.env.BASE_URL || process.env.PLAYWRIGHT_BASE_URL;
  if (envUrl) {
    try {
      origins.add(new URL(envUrl).origin);
    } catch {
      // Ignore malformed env URL
    }
  }
  return origins;
}

export function attachDetailedRuntimeAudit(page: Page): LiveRuntimeAuditHandle {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const criticalConsoleIssues: string[] = [];
  const brokenAssets: string[] = [];
  const serverErrors: HttpAuditFailure[] = [];
  const unexpectedClientErrors: HttpAuditFailure[] = [];
  const allowedOrigins = getAllowedOrigins();

  page.on("pageerror", (err) => {
    pageErrors.push(err.message || String(err));
  });

  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error") {
      consoleErrors.push(text);
    }
    const isHydrationError =
      text.includes("Hydration failed") ||
      text.includes("didn't match") ||
      text.includes("Text content does not match") ||
      text.includes("There was an error while hydrating");
    const isCspViolation =
      text.includes("Content Security Policy") ||
      text.includes("Refused to execute") ||
      text.includes("Refused to load") ||
      text.includes("Refused to connect");
    const isChunkError = text.includes("ChunkLoadError");

    if (isHydrationError || isCspViolation || isChunkError) {
      criticalConsoleIssues.push(`[${msg.type()}] ${text}`);
    }
  });

  page.on("response", (res) => {
    const status = res.status();
    const urlStr = res.url();
    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      return;
    }

    const isSameOrigin =
      allowedOrigins.has(parsed.origin) ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1";

    if (!isSameOrigin) return;

    const pathname = parsed.pathname;
    if (status === 404) {
      if (
        pathname === "/favicon.ico" ||
        pathname === "/opengraph-image" ||
        pathname.startsWith("/_next/static/") ||
        /\.(png|webp|svg|jpg|jpeg|ico|js|css)$/i.test(pathname)
      ) {
        brokenAssets.push(`404 ${pathname}`);
      }
    }

    if (status >= 500) {
      serverErrors.push({
        status,
        method: res.request().method(),
        url: `${pathname}${parsed.search}`,
      });
    } else if (status >= 400 && status !== 401 && status !== 404) {
      unexpectedClientErrors.push({
        status,
        method: res.request().method(),
        url: `${pathname}${parsed.search}`,
      });
    } else if (status === 404 && (pathname.startsWith("/api/") || res.request().resourceType() === "document")) {
      unexpectedClientErrors.push({
        status,
        method: res.request().method(),
        url: `${pathname}${parsed.search}`,
      });
    }
  });

  return {
    assertClean: () => {
      expect(pageErrors, "Uncaught browser pageerror").toEqual([]);
      expect(criticalConsoleIssues, "Hydration, CSP, or chunk runtime issue").toEqual([]);
      expect(brokenAssets, "Missing 404 static asset or image").toEqual([]);
    },
    reset: () => {
      pageErrors.length = 0;
      consoleErrors.length = 0;
      criticalConsoleIssues.length = 0;
      brokenAssets.length = 0;
      serverErrors.length = 0;
      unexpectedClientErrors.length = 0;
    },
    getSnapshot: () => ({
      pageErrors: [...pageErrors],
      consoleErrors: [...consoleErrors],
      criticalConsoleIssues: [...criticalConsoleIssues],
      brokenAssets: [...brokenAssets],
      serverErrors: [...serverErrors],
      unexpectedClientErrors: [...unexpectedClientErrors],
    }),
  };
}

export function attachRuntimeAudit(page: Page) {
  return attachDetailedRuntimeAudit(page).assertClean;
}
