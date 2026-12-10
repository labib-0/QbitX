import { expect, type Page } from "@playwright/test";

export function attachRuntimeAudit(page: Page) {
  const pageErrors: string[] = [];
  const criticalConsoleIssues: string[] = [];
  const brokenAssets: string[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err.message || String(err));
  });

  page.on("console", (msg) => {
    const text = msg.text();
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
    if (res.status() !== 404) return;
    const url = res.url();
    if (!url.startsWith("http://localhost") && !url.startsWith("http://127.0.0.1")) {
      return;
    }
    const pathname = new URL(url).pathname;
    if (
      pathname === "/favicon.ico" ||
      pathname === "/opengraph-image" ||
      pathname.startsWith("/_next/static/") ||
      /\.(png|webp|svg|jpg|jpeg|ico|js|css)$/i.test(pathname)
    ) {
      brokenAssets.push(`404 ${pathname}`);
    }
  });

  return () => {
    expect(pageErrors, "Uncaught browser pageerror").toEqual([]);
    expect(criticalConsoleIssues, "Hydration, CSP, or chunk runtime issue").toEqual([]);
    expect(brokenAssets, "Missing 404 static asset or image").toEqual([]);
  };
}
