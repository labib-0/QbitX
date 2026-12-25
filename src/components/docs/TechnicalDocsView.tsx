"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { LiveSystemStatusPayload } from "./LiveAISystemsView";
import {
  aiLayerSpecifications,
  changelogEntries,
  dataPrivacyPillars,
  featureMatrix,
  performanceScalabilitySpecs,
  roadmapQuarters,
  securityRbacPolicies,
  techStackItems,
} from "@/lib/docsData";

interface TechnicalDocsViewProps {
  systemStatus?: LiveSystemStatusPayload | null;
  onOpenLiveSystems?: () => void;
}

const TOC_ITEMS = [
  { id: "wp-overview", label: "System Overview" },
  { id: "wp-dual-ai", label: "Dual AI & Memory" },
  { id: "wp-router", label: "LLM Router & Tokens" },
  { id: "wp-rag", label: "Hybrid RAG & Data" },
  { id: "wp-langgraph", label: "LangGraph.js Agents" },
  { id: "wp-mcp", label: "MCP Protocol" },
  { id: "wp-workflows", label: "Workflows & Lifecycle" },
  { id: "wp-evals", label: "Evaluations Policy" },
  { id: "wp-deploy", label: "Hobby vs. Localhost" },
  { id: "wp-features", label: "Feature Matrix" },
  { id: "wp-changelog", label: "Release Notes" },
] as const;

export function TechnicalDocsView({
  systemStatus,
  onOpenLiveSystems,
}: TechnicalDocsViewProps) {
  const [activeId, setActiveId] = useState<string>(TOC_ITEMS[0].id);

  useEffect(() => {
    const sections = TOC_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.01 }
    );

    for (const s of sections) observer.observe(s);
    return () => observer.disconnect();
  }, []);

  const ragSub = systemStatus?.subsystems.find((s) => s.id === "rag-hybrid");
  const dbSub = systemStatus?.subsystems.find((s) => s.id === "db-postgres");

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-10 items-start">
      {/* Sticky Left Table of Contents */}
      <aside className="hidden lg:block sticky top-20 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-400 px-3">
          On this page
        </p>
        <nav aria-label="Technical whitepaper sections" className="space-y-0.5">
          {TOC_ITEMS.map((item) => {
            const active = activeId === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setActiveId(item.id)}
                className={`block py-1.5 pl-3 pr-2 text-xs transition-colors border-l-2 ${
                  active
                    ? "border-sky-600 text-sky-700 dark:text-sky-400 font-medium"
                    : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      </aside>

      {/* Main Editorial Prose Column */}
      <article className="max-w-3xl space-y-12 min-w-0">
        {/* 1. System Overview */}
        <section id="wp-overview" className="space-y-5 scroll-mt-24">
          <div className="space-y-2">
            <p className="text-xs font-mono font-medium text-sky-700 dark:text-sky-400">
              01 · Architecture Whitepaper
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.15] text-slate-950 dark:text-white">
              QbitX Engineering Architecture
            </h2>
            <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
              QbitX is an AI-native Software Engineering Academy built on Next.js 16.2.10 (App Router, Turbopack), React 19.2.4, TypeScript strict mode, Drizzle ORM (0.45.2), PostgreSQL / Neon Serverless with <code className="font-mono text-[12.5px] text-slate-800 dark:text-slate-200">pgvector</code>, Better-Auth (1.7.25), and Tailwind CSS v4.
            </p>
          </div>

          {/* Minimal Block Architecture Diagram */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-5 space-y-3">
            <p className="text-xs font-mono text-slate-500">End-to-end layer topology</p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              {[
                { title: "Portals & Chat", detail: "Student · Mentor · Admin · Quick Chat · /ai-mentor" },
                { title: "API & Auth", detail: "Next.js Routes · Better-Auth · Rate Limits" },
                { title: "AI Stack", detail: "Multi-LLM · Token Opt · LangGraph · MCP" },
                { title: "Data & Events", detail: "Neon PG · pgvector · EventBus · Evals" },
              ].map((block, idx) => (
                <div
                  key={block.title}
                  className="rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1"
                >
                  <div className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                    0{idx + 1}
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">{block.title}</div>
                  <p className="text-xs text-slate-500 leading-snug">{block.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {onOpenLiveSystems && (
            <button
              type="button"
              onClick={onOpenLiveSystems}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 transition-colors"
            >
              <span>View live subsystem telemetry</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </section>

        {/* 2. Dual-Interface AI Chatbot & Learner Memory */}
        <section id="wp-dual-ai" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Dual-Interface AI Chatbot &amp; Learner Memory
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            Learners interact with one unified persistence layer across two interfaces: the global <code className="font-mono text-[12.5px]">QuickChatWidget</code> mounted in the root layout (with zero-401 public previews and automatic suppression on chat routes) and the full-page 3-pane <code className="font-mono text-[12.5px]">/ai-mentor</code> workspace.
          </p>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <div>
              <strong className="font-medium text-slate-900 dark:text-white">Tables (migration 0012):</strong>{" "}
              <code className="font-mono text-[12.5px]">ai_conversations</code> (<code className="font-mono text-[12.5px]">mode</code>, <code className="font-mono text-[12.5px]">context_title</code>),{" "}
              <code className="font-mono text-[12.5px]">ai_messages</code> (<code className="font-mono text-[12.5px]">metadata</code> JSONB for citations, traces, feedback), and{" "}
              <code className="font-mono text-[12.5px]">ai_session_memories</code>.
            </div>
            <div>
              <strong className="font-medium text-slate-900 dark:text-white">Privacy &amp; Cold Start:</strong>{" "}
              Every thread and feedback write checks <code className="font-mono text-[12.5px]">session.user.id</code> (returning <code className="font-mono text-[12.5px]">404</code> cross-user). New accounts report honest empty memory baselines, and <code className="font-mono text-[12.5px]">DELETE /api/ai/memory</code> clears summaries without deleting threads.
            </div>
          </div>
        </section>

        {/* 3. Multi-Provider LLM Router */}
        <section id="wp-router" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Multi-Provider LLM Router &amp; 6-Stage Token Optimization
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            All chat, code-review, and agent calls route through <code className="font-mono text-[12.5px]">src/lib/ai/router.ts</code>, defaulting to <code className="font-mono text-[12.5px]">gemini-3.5-flash-lite</code> (with <code className="font-mono text-[12.5px]">gemini-flash-lite-latest</code> fallback), alongside Anthropic Claude, OpenAI, DeepSeek, Kimi, and optional local Ollama open weights.
          </p>
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            {aiLayerSpecifications.map((spec) => (
              <div key={spec.module} className="p-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{spec.module}</div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{spec.description}</p>
                </div>
                <span className="font-mono text-xs text-slate-500 whitespace-nowrap shrink-0">
                  {spec.latency}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Hybrid RAG & Data Layer */}
        <section id="wp-rag" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Hybrid Retrieval &amp; Data Layer (74 Tables · 13 Migrations)
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            Migrations <code className="font-mono text-[12.5px]">0000</code>–<code className="font-mono text-[12.5px]">0012</code> execute idempotently across Neon PostgreSQL, Docker <code className="font-mono text-[12.5px]">pgvector:pg16</code>, and embedded PGlite. Retrieval fuses <code className="font-mono text-[12.5px]">vector(768)</code> HNSW cosine similarity with PostgreSQL <code className="font-mono text-[12.5px]">tsvector</code> GIN full-text search via Reciprocal Rank Fusion (RRF).
          </p>
          {(dbSub || ragSub) && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 text-xs font-mono text-slate-700 dark:text-slate-300 space-y-1">
              {dbSub && <div>DB: {dbSub.detail}</div>}
              {ragSub && <div>RAG: {ragSub.detail}</div>}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {dataPrivacyPillars.map((p) => (
              <div
                key={p.title}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5"
              >
                <div className="text-sm font-medium text-slate-900 dark:text-white">{p.title}</div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{p.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 5. LangGraph.js */}
        <section id="wp-langgraph" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Scoped LangGraph.js Multi-Agent Orchestration
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            Data access, Hybrid RAG, RRF scoring, deduplication, and memory persistence remain in native TypeScript + Drizzle. <code className="font-mono text-[12.5px]">@langchain/langgraph</code> is strictly scoped to <code className="font-mono text-[12.5px]">src/lib/agents/</code> for bounded supervisor state-graph routing (<code className="font-mono text-[12.5px]">maxHops = 4</code>, <code className="font-mono text-[12.5px]">recursionLimit = 8</code>) across Tutor, Code Debugger, and Career Coach over JSON or SSE.
          </p>
        </section>

        {/* 6. MCP */}
        <section id="wp-mcp" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Model Context Protocol (MCP)
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            Built with <code className="font-mono text-[12.5px]">@modelcontextprotocol/sdk</code>, QbitX exposes 4 real database/RAG tools and 2 architecture/index resources over both <code className="font-mono text-[12.5px]">Streamable HTTP</code> at <code className="font-mono text-[12.5px]">/api/mcp</code> (Better-Auth session or Bearer <code className="font-mono text-[12.5px]">MCP_API_KEY</code>) and a local <code className="font-mono text-[12.5px]">stdio</code> server (<code className="font-mono text-[12.5px]">scripts/mcp-stdio-server.ts</code>).
          </p>
        </section>

        {/* 7. Workflows & Data Lifecycle */}
        <section id="wp-workflows" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Workflow Automation &amp; Data Lifecycle
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            A unified Trigger-Condition-Action <code className="font-mono text-[12.5px]">WorkflowEngine</code> subscribes to <code className="font-mono text-[12.5px]">EventBus</code> and writes audit trails to <code className="font-mono text-[12.5px]">automation_logs</code>. Outbound/inbound n8n hooks use timing-safe HMAC-SHA256 verification. Heavy Temporal and Dagster workers stay isolated inside <code className="font-mono text-[12.5px]">infra/</code> so Vercel bundles remain lean.
          </p>
        </section>

        {/* 8. Evaluations */}
        <section id="wp-evals" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Evaluation Framework &amp; No-Fine-Tuning Policy
          </h3>
          <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-400">
            Automated evaluation runs (<code className="font-mono text-[12.5px]">evals/datasets/qbitx-golden.json</code>) compare Naive RAG vs. Hybrid RRF using <code className="font-mono text-[12.5px]">Recall@3</code>, <code className="font-mono text-[12.5px]">Recall@5</code>, <code className="font-mono text-[12.5px]">MRR</code>, and Zod LLM-as-a-Judge scores persisted to <code className="font-mono text-[12.5px]">ai_eval_runs</code>. QbitX intentionally does not use LoRA/QLoRA fine-tuning in this release—relying on grounded pretrained inference and reproducible retrieval metrics.
          </p>
        </section>

        {/* 9. Two-Branch Deployment & Security */}
        <section id="wp-deploy" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-5 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Vercel Hobby (<code className="font-mono text-lg">main</code>) vs. Localhost Showcase (<code className="font-mono text-lg">development</code>)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
            {performanceScalabilitySpecs.map((item) => (
              <div key={item.metric} className="p-4 space-y-0.5">
                <div className="font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
                  {item.value}
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">{item.metric}</div>
                <p className="text-xs text-slate-500">{item.description}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {securityRbacPolicies.map((pol) => (
              <div key={pol.role} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{pol.role}</div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{pol.scope}</p>
                <div className="font-mono text-xs text-slate-500">{pol.guard}</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800">
            {techStackItems.map((t) => (
              <div key={t.name} className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-medium text-slate-900 dark:text-white">{t.name}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{t.category}</span>
                </div>
                <span className="font-mono text-slate-500">{t.version}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 10. Feature Matrix */}
        <section id="wp-features" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-4 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Shipped Feature Matrix
          </h3>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Capability</th>
                  <th className="py-2.5 px-4">Domain</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {featureMatrix.map((item) => (
                  <tr key={item.feature} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 space-y-0.5">
                      <div className="font-medium text-slate-900 dark:text-white">{item.feature}</div>
                      <p className="text-slate-500 leading-relaxed max-w-lg">{item.description}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium capitalize">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.status === "live"
                              ? "bg-emerald-500"
                              : item.status === "beta"
                              ? "bg-sky-500"
                              : "bg-slate-400"
                          }`}
                        />
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 11. Roadmap & Changelog */}
        <section id="wp-changelog" className="pt-8 border-t border-slate-200/80 dark:border-slate-800 space-y-6 scroll-mt-24">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Roadmap &amp; Release Notes
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {roadmapQuarters.map((q) => (
              <div
                key={q.quarter}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-slate-900 dark:text-white">{q.quarter}</span>
                  <span className="inline-flex items-center gap-1.5 text-slate-500 capitalize">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {q.status}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{q.focus}</p>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {q.deliverables.map((d) => (
                    <li key={d}>· {d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            {changelogEntries.map((entry) => (
              <div
                key={entry.version}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {entry.version}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">{entry.date}</span>
                  </div>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{entry.title}</span>
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {entry.changes.map((c) => (
                    <li key={c}>· {c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}
