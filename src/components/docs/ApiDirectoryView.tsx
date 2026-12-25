"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Copy, Search } from "lucide-react";
import { apiEndpointsDirectory } from "@/lib/docsData";
import type { ApiEndpointItem } from "@/types/docs";

const CATEGORIES = [
  "All",
  "AI & Memory",
  "RAG & MCP",
  "Workflows & Docs",
  "Platform & Health",
] as const;

function methodStyle(method: string): string {
  if (method.includes("DELETE")) {
    return "text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10";
  }
  if (method.includes("PATCH") || method.includes("PUT")) {
    return "text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10";
  }
  if (method.includes("POST")) {
    return "text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10";
  }
  return "text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-500/10";
}

export function ApiDirectoryView() {
  const [activeCategory, setActiveCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(apiEndpointsDirectory[0]?.id || null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredEndpoints = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apiEndpointsDirectory.filter((ep) => {
      if (activeCategory !== "All" && ep.category !== activeCategory) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.category.toLowerCase().includes(q) ||
        (ep.title || "").toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, query]);

  const handleCopyCurl = (ep: ApiEndpointItem) => {
    const primaryMethod = ep.method.split("/")[0].trim();
    const authHeader =
      ep.auth === "Public"
        ? ""
        : ep.auth === "HMAC-SHA256"
        ? ' \\\n  -H "X-QbitX-Signature: <hmac-sha256>"'
        : ep.auth === "Session or Bearer" || ep.auth === "Bearer CRON_SECRET"
        ? ' \\\n  -H "Authorization: Bearer <token>"'
        : ' \\\n  -H "Cookie: better-auth.session_token=<session>"';
    const bodyArg =
      ep.requestBody && primaryMethod !== "GET"
        ? ` \\\n  -d '${JSON.stringify(ep.requestBody)}'`
        : "";
    const curl = `curl -X ${primaryMethod} "https://qbitx.vercel.app${ep.path}" \\\n  -H "Content-Type: application/json"${authHeader}${bodyArg}`;

    void navigator.clipboard?.writeText(curl);
    setCopiedId(ep.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-2 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <p className="text-xs font-mono font-medium text-sky-700 dark:text-sky-400">
          REST · SSE · MCP · Webhooks
        </p>
        <h2 className="text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
          API Reference
        </h2>
        <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400 max-w-2xl">
          Core endpoints exposed across QbitX serverless route handlers—covering Dual-Interface AI Chat, Learner Memory, Hybrid RAG, MCP, Workflows, and Platform Telemetry.
        </p>
      </div>

      {/* Inline Search & Category Pills */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white dark:bg-sky-600"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter endpoints by path, method, or domain..."
            aria-label="Filter API endpoints"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
          />
        </div>
      </div>

      {/* Hairline Divided Endpoint List */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
        {filteredEndpoints.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No endpoints match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredEndpoints.map((ep) => {
            const isExpanded = expandedId === ep.id;
            const isCopied = copiedId === ep.id;
            return (
              <div key={ep.id}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : ep.id)}
                  aria-expanded={isExpanded}
                  className="w-full px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md border font-mono text-[11px] font-semibold uppercase whitespace-nowrap shrink-0 ${methodStyle(
                        ep.method
                      )}`}
                    >
                      {ep.method}
                    </span>
                    <span className="font-mono text-[12.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ep.path}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 text-xs">
                    {ep.runtimeLimit && (
                      <span className="hidden lg:inline font-mono text-slate-500">
                        {ep.runtimeLimit}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                      {ep.auth || "Session"}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 sm:px-5 py-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 max-w-2xl">
                        {ep.title && (
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ep.title}
                          </h3>
                        )}
                        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                          {ep.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyCurl(ep)}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition-colors"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-600">Copied curl</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-slate-500" />
                            <span>Copy curl</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">Request body</div>
                        <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 text-[12px] leading-relaxed text-slate-200 font-mono overflow-x-auto max-h-52 custom-scrollbar">
                          {ep.requestBody
                            ? JSON.stringify(ep.requestBody, null, 2)
                            : "// No JSON body required"}
                        </pre>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">Response shape</div>
                        <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 text-[12px] leading-relaxed text-slate-200 font-mono overflow-x-auto max-h-52 custom-scrollbar">
                          {ep.responseExample
                            ? JSON.stringify(ep.responseExample, null, 2)
                            : "// 200 OK"}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <p className="text-xs text-slate-500 font-mono tabular-nums">
        Showing {filteredEndpoints.length} of {apiEndpointsDirectory.length} documented core endpoints.
      </p>
    </div>
  );
}
