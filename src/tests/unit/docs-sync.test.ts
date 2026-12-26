import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { API_DIRECTORY_DATA, ycPitchDeckSections, featureMatrix } from "@/lib/docsData";

describe("Docs Synchronization & API Reference Completeness", () => {
  it("documents all major shipped AI, Memory, RAG, MCP, Workflow, Docs, and Platform endpoints", () => {
    const documentedPaths = new Set(API_DIRECTORY_DATA.map((ep) => ep.path));
    const requiredPaths = [
      "/api/ai/chat",
      "/api/ai/agent",
      "/api/ai/threads",
      "/api/ai/threads/[id]",
      "/api/ai/memory",
      "/api/ai/feedback",
      "/api/ai/code-review",
      "/api/ai/byok",
      "/api/ai/byok/test",
      "/api/rag/ingest",
      "/api/mcp",
      "/api/webhooks/n8n",
      "/api/system/status",
      "/api/docs/export",
      "/api/docs/status",
      "/api/docs/stats",
      "/api/admin/docs/settings",
      "/api/health/live",
      "/api/admin/health",
      "/api/student/dashboard",
      "/api/student/journey",
      "/api/mentor/milestones",
      "/api/auth/demo-login",
      "/api/cron/run",
    ];

    for (const reqPath of requiredPaths) {
      expect(documentedPaths.has(reqPath), `Missing documented API path: ${reqPath}`).toBe(true);
    }
  });

  it("contains zero deprecated gemini-2.5 references inside active /docs code and data", () => {
    const filesToCheck = [
      "src/lib/docsData.ts",
      "src/app/docs/page.tsx",
      "src/app/docs/layout.tsx",
      "src/components/docs/PitchDeckView.tsx",
      "src/components/docs/TechnicalDocsView.tsx",
      "src/components/docs/ApiDirectoryView.tsx",
      "src/components/docs/LiveAISystemsView.tsx",
    ];

    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf-8");
      expect(content.toLowerCase(), `Stale gemini-2.5 reference found in ${rel}`).not.toContain(
        "gemini-2.5"
      );
      expect(content.toLowerCase(), `Stale Gemini 2.5 reference found in ${rel}`).not.toContain(
        "gemini 2.5"
      );
    }
  });

  it("keeps Pitch Deck slides and Feature Matrix synced with Dual AI & migration 0012", () => {
    const deckText = JSON.stringify(ycPitchDeckSections).toLowerCase();
    expect(deckText).toContain("/ai-mentor");
    expect(deckText).toContain("quick chat");
    expect(deckText).toContain("gemini-3.5-flash-lite");

    const featureNames = featureMatrix.map((f) => f.feature);
    expect(featureNames).toContain("Dual-Interface AI Chatbot");
    expect(featureNames).toContain("Persistent Learner Memory");
  });
});
