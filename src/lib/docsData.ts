import { ApiEndpointItem } from "@/types/docs";

export interface PitchDeckSlide {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  highlight: string;
  bullets: string[];
  metrics?: { label: string; value: string; liveKey?: "students" | "mentors" | "courses" | "submissions" | "ragDocs" | "ragChunks" | "evalPassed" | "latency" | "tables" | "migrations" }[];
}

export interface FeatureMatrixItem {
  feature: string;
  category: string;
  description: string;
  status: "live" | "beta" | "planned";
}

export interface TechStackItem {
  name: string;
  category: string;
  version: string;
  purpose: string;
}

export interface RoadmapQuarter {
  quarter: string;
  status: "completed" | "in-progress" | "planned";
  focus: string;
  deliverables: string[];
}

export interface ChangelogItem {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const ycPitchDeckSections: PitchDeckSlide[] = [
  {
    id: "problem",
    label: "Problem",
    title: "CS degrees teach theory, not production engineering",
    subtitle: "Passive video courses and high faculty ratios leave graduates unable to ship.",
    highlight: "82% Employability Gap",
    bullets: [
      "Universities cover syntax and theory, leaving Git workflows, SQL migrations, and architecture unpracticed.",
      "High student-to-mentor ratios create multi-day feedback loops on real code assignments.",
      "Generic chatbots spoon-feed copy-paste code instead of building diagnostic intuition.",
      "Learners lack verifiable proof connecting academic coursework to production capstones.",
    ],
    metrics: [
      { label: "MOOC Drop-Out", value: "85%+" },
      { label: "Unprepared Grads", value: "73%" },
      { label: "Mentor Ratio", value: "1 : 450" },
      { label: "Global Talent Gap", value: "4.1M" },
    ],
  },
  {
    id: "solution",
    label: "Solution",
    title: "An AI-native apprenticeship built around shipped work",
    subtitle: "Three Executive EdTech portals unified by dual-interface AI and human verification.",
    highlight: "3 Portals · 2 AI Modes",
    bullets: [
      "Student Career Command Center: adaptive course progress, 4-of-4 Academic-to-Industry CS bridge, 2-col verified skills, and honest 0% cold-start onboarding.",
      "Mentor Operations Desk: MilestoneReviewDrawer with rubric scoring, office hours, PASS early risk alerts, and cryptographic skill endorsements.",
      "Admin Governance Console: RBAC user management, Neon PostgreSQL health diagnostics, audit logs, and scheduled /docs access control.",
      "Dual-Interface AI: global Quick Chat popup on every page plus full-page /ai-mentor workspace with persistent threads, Learner Memory, and optional BYOK keys.",
    ],
  },
  {
    id: "why-now",
    label: "Why Now",
    title: "Grounded multi-agent tutoring is finally fast and affordable",
    subtitle: "Sub-second cloud models, PostgreSQL vector search, and open agent standards converged.",
    highlight: "Low-Latency Stack",
    bullets: [
      "gemini-3.5-flash-lite with prefix and explicit context caching cuts latency and token cost for everyday tutoring.",
      "pgvector HNSW + PostgreSQL tsvector GIN fuses semantic and lexical curriculum retrieval in one ACID database.",
      "Model Context Protocol (MCP) and LangGraph.js standardize bounded tool execution and multi-agent routing.",
      "Emerging-market CS talent pools have global ambition and only lack structured production feedback loops.",
    ],
  },
  {
    id: "product-demo",
    label: "Product",
    title: "Dual-interface AI that remembers every learner session",
    subtitle: "One persistent PostgreSQL memory layer across popup chat and full-page workspace.",
    highlight: "Zero-401 Public Preview",
    bullets: [
      "Global Quick Chat Popup: calm non-bouncing launcher across all routes, Standard | Multi-Agent toggle, route context pill, and 1-click expand.",
      "Full-Page /ai-mentor Workspace: 3-pane layout with grouped conversation history, Markdown/code canvas, RAG citations, and LangGraph trace pills.",
      "Live Learner Memory Inspector: surfaces ai_session_memories rolling summaries, target role readiness, active courses, and open skill gaps with Clear Memory.",
      "Smart Suppression & Auth Hygiene: hides popup on /ai-mentor and serves instant local FAQ previews on public routes with zero 401 console errors.",
    ],
  },
  {
    id: "ai-architecture",
    label: "AI Stack",
    title: "Multi-provider routing, Hybrid RAG, and honest evaluation",
    subtitle: "Native TypeScript + Drizzle for data; scoped LangGraph.js strictly for agent routing.",
    highlight: "Pretrained Only · Zero LoRA",
    bullets: [
      "Unified LLM Router: Gemini primary (gemini-3.5-flash-lite / gemini-flash-lite-latest fallback), Claude, OpenAI, DeepSeek, Kimi, and local Ollama.",
      "6-Stage Token Optimization: complexity routing, Gemini context caching, Zod JSON outputs, sliding window, rolling memory, and cosine > 0.92 dedup.",
      "Scoped LangGraph.js Supervisor: bounded maxHops = 4 routing across Tutor, Code Debugger, and Career Coach over SSE/JSON.",
      "MCP Server & Workflow Bridges: Streamable HTTP (/api/mcp) + stdio CLI, unified EventBus, HMAC n8n webhooks, and isolated Temporal/Dagster bridges.",
    ],
    metrics: [
      { label: "RAG Docs", value: "—", liveKey: "ragDocs" },
      { label: "RAG Chunks", value: "—", liveKey: "ragChunks" },
      { label: "Eval Cases", value: "—", liveKey: "evalPassed" },
      { label: "DB Latency", value: "—", liveKey: "latency" },
    ],
  },
  {
    id: "market-opportunity",
    label: "Market",
    title: "Bridging universities and global engineering recruitment",
    subtitle: "Bottom-up campus adoption inside a $370B technical education market.",
    highlight: "$370B Global TAM",
    bullets: [
      "TAM: $370B global technical education, bootcamps, and corporate upskilling.",
      "SAM: $42B software engineering readiness and cloud-lab platforms.",
      "SOM: $480M university CS department licensing and talent placement across emerging markets.",
      "Zero-CAC entry through CS faculty pilots, developer guilds, and capstone demo days.",
    ],
    metrics: [
      { label: "Total TAM", value: "$370B" },
      { label: "Eng SAM", value: "$42B" },
      { label: "Initial SOM", value: "$480M" },
      { label: "Annual Growth", value: "+16.8%" },
    ],
  },
  {
    id: "business-model",
    label: "Business Model",
    title: "SaaS subscriptions, campus licensing, and hiring placement",
    subtitle: "Stripe-ready billing with deterministic Demo Checkout fallback for evaluation.",
    highlight: "3-Tier Entitlements",
    bullets: [
      "Free / Pro Student Tiers: enforced daily quotas for AI chat and mock interviews, plus downloadable invoice receipts.",
      "Institution Licensing: cohort dashboards, PASS early intervention alerts, autograded labs, and mentor oversight.",
      "Placement Fees: optional fee on mentor-verified capstone graduates placed with global remote teams.",
    ],
    metrics: [
      { label: "Target Margin", value: "84%" },
      { label: "Plan Tiers", value: "3" },
      { label: "B2B ACV Goal", value: "$12.5K" },
      { label: "Billing Stack", value: "Stripe + Demo" },
    ],
  },
  {
    id: "traction",
    label: "Live State",
    title: "Real PostgreSQL telemetry synced directly to this deck",
    subtitle: "Every count below queries live Neon PostgreSQL with zero hardcoded fallbacks.",
    highlight: "Zero Fake Telemetry",
    bullets: [
      "Full 3-portal deployment live on Vercel Hobby with automated CI quality gates and Post-Deploy Playwright smoke audits.",
      "PostgreSQL 16 + pgvector v0.8.7 HNSW index verified alongside embedded PGlite unit and integration parity.",
      "Live Naive vs. Hybrid RRF retrieval benchmarks and Zod LLM-as-a-Judge scores persisted inside ai_eval_runs.",
      "Strict two-branch Git discipline: main (lean Hobby deploy) vs. development (full Docker/Ollama/cloudflared showcase).",
    ],
    metrics: [
      { label: "Students", value: "—", liveKey: "students" },
      { label: "Mentors", value: "—", liveKey: "mentors" },
      { label: "Courses", value: "—", liveKey: "courses" },
      { label: "Tables", value: "—", liveKey: "tables" },
    ],
  },
  {
    id: "competition",
    label: "Competition",
    title: "Closing the gap between passive MOOCs and costly bootcamps",
    subtitle: "An integrated loop from CS fundamentals to mentor-endorsed portfolio proof.",
    highlight: "End-to-End Verification",
    bullets: [
      "vs. Video Portals: replaces passive watching with in-browser coding labs, live RAG tutoring, and rubric milestones.",
      "vs. Algorithm Sites: teaches relational schemas, migrations, APIs, testing, and system design alongside Big-O.",
      "vs. Coding Bootcamps: delivers structured mentor verification at software-scale unit economics.",
    ],
  },
  {
    id: "unique-advantage",
    label: "Moat",
    title: "Compounding memory, verified proof, and lean infrastructure",
    subtitle: "Technical architecture engineered for trust, cost control, and rapid iteration.",
    highlight: "Neon + Vercel Hobby",
    bullets: [
      "Persistent Learner Memory: cross-session summaries + real skill-gap telemetry improve personalization with every turn.",
      "Verified Proof Graph: public /portfolio/[username] links directly to approved milestones and cryptographic certificates.",
      "Hybrid Safety & Cost Discipline: zero db.transaction() neon-http pitfalls, outputFileTracingExcludes with 0 leaks, and graceful offline fallbacks.",
      "Honest Non-Fine-Tuning Policy: skips fragile LoRA/QLoRA maintenance in favor of grounded Hybrid RAG and reproducible evaluations.",
    ],
  },
  {
    id: "go-to-market",
    label: "Go-To-Market",
    title: "Campus developer guilds to global remote hiring pipeline",
    subtitle: "Sequenced expansion from Bangladesh CS cohorts to institutional licensing.",
    highlight: "3-Phase Flywheel",
    bullets: [
      "Phase 1 — Campus Guilds: launch capstone cohorts across BUET, DU, NSU, BRAC, and NDUB with live demo showcases.",
      "Phase 2 — Department Labs: adopt QbitX as required lab infrastructure for OOP, DBMS, and Web Engineering courses.",
      "Phase 3 — Hiring Network: connect top mentor-verified portfolios with international engineering teams.",
    ],
  },
  {
    id: "team",
    label: "Team",
    title: "Founding & Engineering Team",
    subtitle: "Builders combining distributed systems rigor with CS pedagogy.",
    highlight: "Verified Roster",
    bullets: [
      "Full-stack architecture across Next.js 16, React 19, TypeScript strict, Drizzle ORM, and PostgreSQL/pgvector.",
      "Production AI systems engineering: multi-provider routing, context caching, LangGraph orchestration, and MCP tooling.",
      "Direct ties to university CS departments, competitive programming mentors, and engineering guilds.",
    ],
  },
  {
    id: "vision",
    label: "Vision",
    title: "The operating system for software engineering craftsmanship",
    subtitle: "Turning motivated university learners anywhere into production-ready engineers.",
    highlight: "100K Engineers Mission",
    bullets: [
      "World-class engineering mentorship should never depend on ZIP code or tuition budget.",
      "Pairing grounded Socratic AI memory with rigorous human verification unlocks senior-caliber habits early.",
      "QbitX aims to verify 100,000 production-ready software engineers over the next five years.",
    ],
  },
];

export const featureMatrix: FeatureMatrixItem[] = [
  {
    feature: "Executive 3-Portal Platform",
    category: "Core",
    description:
      "Unified daylight-first Student Command Center (honest 0% cold-start), Mentor Operations Desk (MilestoneReviewDrawer), and Admin Governance Console.",
    status: "live",
  },
  {
    feature: "Dual-Interface AI Chatbot",
    category: "AI & Memory",
    description:
      "Global Quick Chat popup (zero-401 public preview, 1-click expand) paired with full-page 3-pane /ai-mentor workspace sharing persistent PostgreSQL threads.",
    status: "live",
  },
  {
    feature: "Persistent Learner Memory",
    category: "AI & Memory",
    description:
      "Rolling summaries in ai_session_memories + live target role, course progress, and skill-gap context injected across Standard and Multi-Agent modes with Clear Memory control.",
    status: "live",
  },
  {
    feature: "Bring Your Own API Key (BYOK)",
    category: "AI & Memory",
    description:
      "Optional AES-256-GCM encrypted per-user keys (Gemini, OpenAI, Claude, DeepSeek, Kimi) with HKDF-SHA256 derivation, live test/switch/delete controls, concurrency-safe per-request SDK overrides, and consistent Platform Gemini vector(768) RAG.",
    status: "live",
  },
  {
    feature: "Multi-LLM Router & Token Pipeline",
    category: "AI & Memory",
    description:
      "Routes across gemini-3.5-flash-lite (primary), Claude, OpenAI, DeepSeek, Kimi, and local Ollama with 6-stage token optimization and is_demo telemetry separation.",
    status: "live",
  },
  {
    feature: "Hybrid RAG (pgvector + GIN RRF)",
    category: "RAG & MCP",
    description:
      "PostgreSQL pgvector v0.8.7 vector(768) HNSW cosine + tsvector GIN FTS fused via Reciprocal Rank Fusion, plus auth-guarded 4.5 MB /api/rag/ingest.",
    status: "live",
  },
  {
    feature: "Scoped LangGraph.js Supervisor",
    category: "AI & Memory",
    description:
      "Bounded StateGraph (maxHops = 4, recursionLimit = 8) routing Tutor, Code Debugger, and Career Coach over SSE/JSON without polluting data layers.",
    status: "live",
  },
  {
    feature: "MCP Server & Client",
    category: "RAG & MCP",
    description:
      "Official @modelcontextprotocol/sdk exposing 4 live tools and 2 resources over Streamable HTTP (/api/mcp) and local stdio CLI (scripts/mcp-stdio-server.ts).",
    status: "live",
  },
  {
    feature: "Unified EventBus & Orchestrators",
    category: "Workflows",
    description:
      "Typed Trigger-Condition-Action WorkflowEngine persisted to automation_logs, HMAC-SHA256 n8n webhooks, and isolated infra/temporal + infra/dagster bridges.",
    status: "live",
  },
  {
    feature: "AI Evaluations & Descriptive Stats",
    category: "Quality",
    description:
      "Golden dataset (15 cases), Naive vs. Hybrid Recall@3/5 & MRR, Zod LLM-as-a-Judge scores in ai_eval_runs, plus SQL/TS p50/p95/std-dev and /api/docs/export.",
    status: "live",
  },
  {
    feature: "Billing, SSE & Public Catalog",
    category: "Platform",
    description:
      "Stripe + Demo Checkout with receipts and tier quotas, authenticated SSE (/api/realtime/stream), SEO /courses & /mentors, /api/cron/run, and CSP headers.",
    status: "live",
  },
];

export const techStackItems: TechStackItem[] = [
  { name: "Next.js 16.2.10", category: "Frontend", version: "App Router", purpose: "Turbopack builds, React Server Components, security/CSP headers, SEO metadata, and Vercel Hobby bundle exclusions." },
  { name: "React 19.2.4", category: "Frontend", version: "19.2.4", purpose: "Interactive 3-portal UI, Quick Chat popup, 3-pane /ai-mentor workspace, and Recharts 3.x visualizations." },
  { name: "Tailwind CSS v4", category: "Frontend", version: "v4", purpose: "Tokenized daylight-first Executive EdTech design system with hairline borders and responsive grids." },
  { name: "Better-Auth + RBAC", category: "Backend & Auth", version: "1.7.25", purpose: "Cryptographic sessions, requireUser/Mentor/Admin guards, ownership checks, and session revocation." },
  { name: "Drizzle ORM", category: "Data Layer", version: "0.45.2", purpose: "75 strongly typed tables across 14 idempotent migrations (0000–0013) with zero db.transaction() neon-http pitfalls." },
  { name: "Neon PG + pgvector", category: "Data Layer", version: "v0.8.7", purpose: "Triple-driver client (neon-http, pg TCP for Docker/CI, PGlite offline) with vector(768) HNSW + tsvector GIN FTS." },
  { name: "Multi-LLM SDKs", category: "AI & Agents", version: "Pretrained", purpose: "Google @google/genai (gemini-3.5-flash-lite), Anthropic, OpenAI/DeepSeek/Kimi, and local Ollama open weights." },
  { name: "LangGraph.js", category: "AI & Agents", version: "Scoped", purpose: "Strictly bounded supervisor StateGraph orchestrating Tutor, Code Debugger, and Career Coach over SSE/JSON." },
  { name: "MCP SDK", category: "RAG & Protocol", version: "Official", purpose: "Streamable HTTP (/api/mcp) and local stdio server exposing 4 curriculum/telemetry tools and 2 resources." },
  { name: "Vitest & Playwright", category: "Testing & CI", version: "v3 / v1", purpose: "32 test files (212+ tests), PG16 parity CI, Docker runner verification, and live Vercel smoke/E2E audits." },
];

export const roadmapQuarters: RoadmapQuarter[] = [
  {
    quarter: "Q1–Q2 2026",
    status: "completed",
    focus: "Core Portals, Authoring Studio & /docs Gate",
    deliverables: [
      "Student, Mentor, and Admin portals with Better-Auth RBAC and idempotent demo seeding.",
      "Course Authoring Studio, Community Guilds, Career Launchpad, and Resend/SMTP + magic-byte uploads.",
      "Access-controlled /docs showcase with schedule overrides and live DB metrics.",
    ],
  },
  {
    quarter: "Q3 2026",
    status: "completed",
    focus: "Billing, Real-Time SSE, Public Catalog & Career Engine",
    deliverables: [
      "Stripe + Demo Checkout billing, invoices, entitlements, and authenticated SSE stream.",
      "Public /courses, /courses/[id] JSON-LD, /mentors directory, /api/cron/run, and privacy controls.",
      "Migrations 0006–0008 connecting onboarding diagnostics, milestones, squads, and verified portfolios.",
    ],
  },
  {
    quarter: "Q4 2026",
    status: "completed",
    focus: "AI Stack, Dual-Interface Chat, Learner Memory & Minimal /docs",
    deliverables: [
      "Multi-LLM Router (gemini-3.5-flash-lite), 6-stage token optimization, Hybrid RAG pgvector, LangGraph.js, MCP, EventBus & evals.",
      "Executive EdTech UI refinement across Student, Mentor (MilestoneReviewDrawer), and Admin portals.",
      "Global Quick Chat popup + full-page /ai-mentor workspace with migration 0012, persistent threads, and Learner Memory Inspector.",
    ],
  },
];

export const changelogEntries: ChangelogItem[] = [
  {
    version: "v2.1.0",
    date: "December 2026",
    title: "Bring Your Own API Key (BYOK) in AI Mode",
    changes: [
      "Added additive idempotent migration 0013_user_ai_byok_keys.sql (75 tables, 14 migrations 0000–0013) storing AES-256-GCM encrypted per-user API keys with HKDF-SHA256 derivation and masked keyHint metadata only.",
      "Shipped authenticated /api/ai/byok (GET/POST/DELETE) and /api/ai/byok/test endpoints with sanitized error scrubbing, strict per-user isolation, and zero db.transaction() calls.",
      "Upgraded UnifiedLLMRouter, AIProviderFactory, and LangGraph multi-agent graph with concurrency-safe per-request byokOverride (keeping RAG embeddings strictly on Platform Gemini vector(768)).",
      "Integrated BYOKSettingsModal and synchronized Platform/BYOK header badges into both Quick Chat and full-page /ai-mentor with 1-click Switch to Platform Gemini recovery on BYOK_KEY_ERROR.",
    ],
  },
  {
    version: "v2.0.0",
    date: "December 2026",
    title: "Dual-Interface AI Chatbot, Learner Memory & Minimalistic /docs",
    changes: [
      "Added additive migration 0012_dual_ai_chat_metadata.sql (74 tables, 13 migrations 0000–0012) persisting thread mode, contextTitle, citations, traces, and feedback.",
      "Shipped Global Quick Chat popup (zero-401 public preview, 1-click expand, Escape dismissal) and full-page 3-pane /ai-mentor workspace with Learner Memory Inspector.",
      "Redesigned /docs in a Stripe/Linear/Vercel editorial style with keyboard-navigable Pitch Deck, sticky ToC Technical Whitepaper, searchable API Reference, and refined Live AI Systems observability.",
      "Standardized active model labels on gemini-3.5-flash-lite and removed hardcoded fallback counts across /api/docs/stats and /docs.",
    ],
  },
  {
    version: "v1.9.0",
    date: "December 2026",
    title: "Executive EdTech Portal Refinement & E2E Stability",
    changes: [
      "Unified Student, Mentor, and Admin portals around daylight-first neutral tokens, sky-600 primary accent, tabular-nums, and 3-tier button hierarchy.",
      "Added Mentor MilestoneReviewDrawer with rubric feedback and shortened Admin KPI subtitles to eliminate truncation.",
      "Hardened e2e/mentor.spec.ts GuidedOnboardingTour dismissal and achieved green CI + Post-Deploy checks across 52/52 Playwright tests.",
    ],
  },
  {
    version: "v1.8.0",
    date: "December 2026",
    title: "AI Platform Stack, pgvector Hybrid RAG, MCP & Evals",
    changes: [
      "Migrations 0009–0011 introducing ai_session_memories, ai_usage_logs, rag_documents, rag_chunks, and ai_eval_runs.",
      "Multi-LLM Router (gemini-3.5-flash-lite default), 6-stage token optimizer, scoped LangGraph.js supervisor, Streamable HTTP + stdio MCP, EventBus bridges, and Recharts telemetry dashboard.",
      "Enforced strict two-branch strategy (main Vercel Hobby vs. development full Docker/Ollama showcase) with EXCLUDED_LEAKS=0.",
    ],
  },
];

export const securityRbacPolicies = [
  { role: "Student (requireUser)", scope: "Enrolled courses, coding labs, capstones, squads, Quick Chat & /ai-mentor memory controls, and personal data export.", guard: "Better-Auth Session Cookie" },
  { role: "Mentor (requireMentor)", scope: "Owned course authoring, MilestoneReviewDrawer grading, office hours, PASS interventions, and certificate issuance.", guard: "Mentor Role + Ownership Check" },
  { role: "Admin / Super Admin (requireAdmin)", scope: "User/org governance, moderation queue, Neon health diagnostics, audit logs, and /docs access scheduling.", guard: "Admin RBAC + Audit Trail" },
  { role: "API & Protocol Guards", scope: "Bearer MCP_API_KEY on /api/mcp, timing-safe HMAC-SHA256 on /api/webhooks/n8n, 4.5 MB cap on /api/rag/ingest, HTTP 429 rate limits.", guard: "Zero-Secret Redaction" },
];

export const dataPrivacyPillars = [
  { title: "Neon-HTTP-Safe Persistence", description: "All runtime code paths execute direct Drizzle queries with zero db.transaction() calls for full compatibility with @neondatabase/serverless HTTP." },
  { title: "Per-User Memory Control", description: "Threads, feedback, and ai_session_memories are strictly scoped to session.user.id (404 cross-user) with 1-click Clear Memory via DELETE /api/ai/memory." },
  { title: "Honest Cold-Start & Zero Public 401s", description: "New accounts display 0% baselines with zero fabricated memories, and unauthenticated pages never invoke authenticated /api/* endpoints." },
];

export const aiLayerSpecifications = [
  { module: "Multi-LLM Router & 6-Stage Optimizer", latency: "Live measured", description: "Routes simple vs. complex queries across gemini-3.5-flash-lite, Claude, OpenAI, DeepSeek, Kimi, and Ollama with caching, window trimming, rolling memory, and cosine > 0.92 dedup." },
  { module: "Pretrained Inference Policy", latency: "Policy", description: "No LoRA, QLoRA, full fine-tuning, or distillation is used in this release. Domain accuracy relies on Hybrid RAG + Zod LLM-as-a-Judge evaluation." },
  { module: "Dual-Interface AI & LangGraph.js", latency: "Live measured", description: "Quick Chat and /ai-mentor share ai_conversations, ai_messages, and ai_session_memories across Standard and bounded LangGraph multi-agent modes." },
  { module: "Hybrid RAG & MCP Protocol", latency: "Live measured", description: "vector(768) HNSW cosine + tsvector GIN FTS fused via RRF; exposed via 4 MCP tools & 2 resources on /api/mcp and local stdio CLI." },
];

export const performanceScalabilitySpecs = [
  { metric: "Max API Duration", value: "60s", description: "Explicit maxDuration within Vercel Hobby Fluid Compute limits." },
  { metric: "RAG Payload Guard", value: "4.5 MB", description: "Body size limit enforced on /api/rag/ingest for serverless safety." },
  { metric: "External Probe Cap", value: "<= 2.5s", description: "Hard timeout per optional self-hosted health probe in /api/system/status." },
  { metric: "Excluded Trace Leaks", value: "0", description: "Verified via .nft.json audit across 100+ API route handlers." },
];

export const API_DIRECTORY_DATA: ApiEndpointItem[] = [
  // AI & Memory
  {
    id: "api-ai-chat",
    category: "AI & Memory",
    method: "POST",
    path: "/api/ai/chat",
    title: "Standard AI Chat with Memory Persistence",
    description: "Accepts optional threadId and pageContext, injects real Learner Memory + active progress, routes via Unified Multi-LLM Router, persists messages with metadata, and updates ai_session_memories.",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "maxDuration=60s · 30 req/min",
    requestBody: {
      prompt: "Explain binary search complexity concisely",
      threadId: "conv-optional",
      mode: "explain_concept",
      pageContext: { route: "/student/dashboard", courseTitle: "DSA Foundations" },
    },
    responseExample: {
      success: true,
      threadId: "conv-123",
      messageId: "msg-456",
      data: { role: "assistant", mode: "standard", provider: "gemini", model: "gemini (gemini-3.5-flash-lite)", memoryActive: true },
    },
  },
  {
    id: "api-ai-agent",
    category: "AI & Memory",
    method: "POST",
    path: "/api/ai/agent",
    title: "LangGraph.js Multi-Agent Supervisor (JSON / SSE)",
    description: "Routes prompts via bounded supervisor StateGraph (maxHops=4, recursionLimit=8) to Tutor, Code Debugger, or Career Coach. Persists citations, trace events, and rolling memory.",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "maxDuration=60s · 25 req/min · SSE",
    requestBody: {
      prompt: "Why does my recursive DFS hit stack overflow?",
      threadId: "conv-optional",
      codeSnippet: "function dfs(n) { return dfs(n + 1); }",
      stream: true,
    },
    responseExample: {
      success: true,
      threadId: "conv-123",
      messageId: "msg-789",
      data: { intent: "debug_code", selectedAgent: "debugger", hopCount: 2, citations: [] },
    },
  },
  {
    id: "api-ai-threads",
    category: "AI & Memory",
    method: "GET / POST",
    path: "/api/ai/threads",
    title: "List or Create Persistent AI Threads",
    description: "Lists authenticated user conversation threads ordered by updatedAt DESC (with mode, contextTitle, messageCount, preview) or creates a new empty thread auto-titled on first turn.",
    auth: "Session",
    authRequired: "Student",
    requestBody: { title: "New Conversation", mode: "standard", contextTitle: "AI Mentor Workspace" },
    responseExample: {
      success: true,
      data: [{ id: "conv-123", title: "Explain binary search...", mode: "standard", messageCount: 2 }],
    },
  },
  {
    id: "api-ai-threads-id",
    category: "AI & Memory",
    method: "GET / PATCH / DELETE",
    path: "/api/ai/threads/[id]",
    title: "Inspect, Rename, or Delete Thread",
    description: "Returns full ordered message history (citations, traces, feedback) and thread rolling memory strictly scoped to session.user.id (404 cross-user).",
    auth: "Session",
    authRequired: "Student",
    requestBody: { title: "BFS vs DFS Deep Dive", mode: "agent" },
    responseExample: {
      success: true,
      data: { thread: { id: "conv-123", mode: "agent" }, messages: [], memory: null },
    },
  },
  {
    id: "api-ai-memory",
    category: "AI & Memory",
    method: "GET / DELETE",
    path: "/api/ai/memory",
    title: "Learner Rolling Memory & Profile Context",
    description: "GET returns real ai_session_memories plus live target role, readiness %, active courses, and open skill gaps (honest cold-start empty state). DELETE clears stored session memories cleanly.",
    auth: "Session",
    authRequired: "Student",
    responseExample: {
      success: true,
      data: { memoryActive: true, isColdStart: false, totalRememberedTurns: 4, sessionMemories: [], learnerContext: { readinessScore: 83 } },
    },
  },
  {
    id: "api-ai-feedback",
    category: "AI & Memory",
    method: "POST",
    path: "/api/ai/feedback",
    title: "Persist AI Message Feedback",
    description: "Stores liked, disliked, or null feedback inside ai_messages.metadata strictly scoped to the conversation owner.",
    auth: "Session",
    authRequired: "Student",
    requestBody: { messageId: "msg-456", feedback: "liked" },
    responseExample: { success: true, data: { messageId: "msg-456", feedback: "liked" } },
  },
  {
    id: "api-ai-code-review",
    category: "AI & Memory",
    method: "POST",
    path: "/api/ai/code-review",
    title: "Structured AI Code Review",
    description: "Performs Zod-structured code analysis via the unified router and persists findings in ai_code_reviews.",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "maxDuration=60s · Rate Limited",
    requestBody: { language: "typescript", code: "export function add(a: number, b: number) { return a + b; }" },
    responseExample: { success: true, data: { summary: "Clean pure function", findings: [], suggestions: [] } },
  },
  {
    id: "api-ai-byok",
    category: "AI & Memory",
    method: "GET / POST / DELETE",
    path: "/api/ai/byok",
    title: "Manage Encrypted User BYOK Keys",
    description: "Stores AES-256-GCM encrypted per-user API keys (Gemini, OpenAI, Claude, DeepSeek, Kimi), toggles Platform Default vs. BYOK mode, and permanently deletes saved keys. GET returns masked last-4 hints only (never decrypted secrets).",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "maxDuration=30s · Rate Limited",
    requestBody: { provider: "openai", apiKey: "sk-...", preferredModel: "gpt-4o-mini", activate: true },
    responseExample: {
      success: true,
      data: {
        mode: "byok",
        activeProvider: "openai",
        activeLabel: "OpenAI",
        activeModel: "gpt-4o-mini",
        activeKeyHint: "••••a4f9",
        savedProviders: [],
      },
    },
  },
  {
    id: "api-ai-byok-test",
    category: "AI & Memory",
    method: "POST",
    path: "/api/ai/byok/test",
    title: "Test BYOK Provider Connection",
    description: "Runs a strict 10s health prompt against an unsaved or saved encrypted user API key, updates last_tested_at/last_test_status for saved keys, and returns sanitized diagnostics with zero secret echoing.",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "maxDuration=30s · 10s Probe Timeout",
    requestBody: { provider: "openai", useSaved: true },
    responseExample: { success: true, ok: true, provider: "openai", model: "gpt-4o-mini", latencyMs: 412, message: "Connected to OpenAI (ChatGPT) (gpt-4o-mini) in 412ms." },
  },

  // RAG & MCP
  {
    id: "api-rag-ingest",
    category: "RAG & MCP",
    method: "POST",
    path: "/api/rag/ingest",
    title: "Hybrid RAG Document Ingestion",
    description: "Chunks markdown/text (semantic or fixed), generates 768-d embeddings, and upserts rag_documents + rag_chunks using Neon-HTTP-safe queries.",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "4.5 MB body cap · maxDuration=60s",
    requestBody: {
      title: "PostgreSQL Indexing Guide",
      slug: "pg-indexing-guide",
      sourceType: "manual",
      content: "GIN indexes accelerate tsvector full-text search while HNSW speeds up vector cosine similarity...",
    },
    responseExample: { success: true, data: { documentId: "doc-1", chunksInserted: 3 } },
  },
  {
    id: "api-mcp",
    category: "RAG & MCP",
    method: "POST",
    path: "/api/mcp",
    title: "Streamable HTTP MCP Server",
    description: "Official @modelcontextprotocol/sdk endpoint supporting initialize, tools/list, tools/call (4 tools), and resources/read (2 resources).",
    auth: "Session or Bearer",
    authRequired: "Session or MCP_API_KEY",
    runtimeLimit: "maxDuration=60s",
    requestBody: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search_curriculum_rag", arguments: { query: "pgvector hybrid search", mode: "hybrid", topK: 3 } },
    },
    responseExample: { jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: "Ranked curriculum chunks..." }] } },
  },

  // Workflows & Docs
  {
    id: "api-webhooks-n8n",
    category: "Workflows & Docs",
    method: "POST",
    path: "/api/webhooks/n8n",
    title: "n8n Inbound HMAC Webhook Receiver",
    description: "Verifies timing-safe HMAC-SHA256 signatures (crypto.timingSafeEqual) and dispatches typed events into the unified EventBus.",
    auth: "HMAC-SHA256",
    authRequired: "X-QbitX-Signature",
    requestBody: { eventType: "rag.document_updated", payload: { slug: "dsa-trees" } },
    responseExample: { success: true, accepted: true },
  },
  {
    id: "api-system-status",
    category: "Workflows & Docs",
    method: "GET",
    path: "/api/system/status",
    title: "Live AI Architecture & Telemetry Status",
    description: "Runs <=2.5s bounded probes across PostgreSQL/pgvector, LLM providers, Dual AI Chat/Memory counts, LangGraph, MCP, EventBus, orchestrators, descriptive stats, and eval runs with strict secret redaction.",
    auth: "Public",
    authRequired: "None",
    runtimeLimit: "maxDuration=30s · force-dynamic",
    responseExample: {
      success: true,
      runtimeProfile: { mode: "vercel-hobby", nextVersion: "16.2.10" },
      subsystems: [],
      tokenOptimization: { totalLiveCalls: 15, rollingMemorySessionsCount: 1 },
      evaluations: { totalRunsRecorded: 2 },
    },
  },
  {
    id: "api-docs-export",
    category: "Workflows & Docs",
    method: "GET",
    path: "/api/docs/export",
    title: "Authenticated Telemetry Export (JSON / CSV)",
    description: "Exports aggregated non-PII ai_eval_runs and ai_usage_logs summaries with formula-safe CSV escaping capped below Vercel Hobby body limits.",
    auth: "Session",
    authRequired: "Student",
    runtimeLimit: "maxDuration=30s · ?format=json|csv",
    responseExample: { exportedAt: "2026-12-25T13:00:00.000Z", usageSummary: {}, evaluations: [] },
  },
  {
    id: "api-docs-status",
    category: "Workflows & Docs",
    method: "GET",
    path: "/api/docs/status",
    title: "Docs Visibility & Schedule Gate",
    description: "Evaluates whether /docs is currently open based on override mode (force_public, auto, force_private), configured dates, and caller admin role.",
    auth: "Public",
    authRequired: "None",
    responseExample: { success: true, accessible: true, isAdmin: false, overrideMode: "force_public" },
  },
  {
    id: "api-docs-stats",
    category: "Workflows & Docs",
    method: "GET",
    path: "/api/docs/stats",
    title: "Live Platform Counts & Schema Metadata",
    description: "Queries real PostgreSQL counts for students, mentors, courses, submissions, enrollments, AI threads, memory sessions, and latency with zero hardcoded fallbacks.",
    auth: "Public",
    authRequired: "None",
    responseExample: {
      success: true,
      data: { totalStudents: 12, totalMentors: 4, totalCourses: 6, tableCount: 75, migrationCount: 14, systemStatus: "Operational" },
    },
  },
  {
    id: "api-admin-docs-settings",
    category: "Workflows & Docs",
    method: "GET / PATCH",
    path: "/api/admin/docs/settings",
    title: "Admin Docs Visibility & Team Roster",
    description: "Admin-only control to update /docs override mode, schedule window, and team showcase roster.",
    auth: "Session",
    authRequired: "Admin",
    requestBody: { schedule: { overrideMode: "force_public" } },
    responseExample: { success: true },
  },

  // Platform & Health
  {
    id: "api-health-live",
    category: "Platform & Health",
    method: "GET",
    path: "/api/health/live",
    title: "Zero-DB Liveness Probe",
    description: "Lightweight HTTP 200 heartbeat returning uptimeSeconds without querying PostgreSQL.",
    auth: "Public",
    authRequired: "None",
    responseExample: { status: "ok", uptimeSeconds: 42 },
  },
  {
    id: "api-admin-health",
    category: "Platform & Health",
    method: "GET",
    path: "/api/admin/health",
    title: "Admin System Diagnostics",
    description: "Returns detailed database driver/latency, migration status, AI provider configuration, and automation queue metrics.",
    auth: "Session",
    authRequired: "Admin",
    responseExample: { success: true, database: { driver: "Neon PG", status: "connected" } },
  },
  {
    id: "api-student-dashboard",
    category: "Platform & Health",
    method: "GET",
    path: "/api/student/dashboard",
    title: "Student Dashboard Telemetry",
    description: "Loads enrolled courses, XP/level, announcements, and honest cold-start baseline flags for the Student Command Center.",
    auth: "Session",
    authRequired: "Student",
    responseExample: { success: true, data: { stats: { enrolledCoursesCount: 4, xp: 6450 } } },
  },
  {
    id: "api-student-journey",
    category: "Platform & Health",
    method: "GET",
    path: "/api/student/journey",
    title: "Career Readiness & Skill-Gap Snapshot",
    description: "Computes target role readiness %, top open skill gaps, Academic-to-Industry CS bridge, and Next Best Step.",
    auth: "Session",
    authRequired: "Student",
    responseExample: { success: true, data: { readinessScore: 83, targetRole: { slug: "fullstack-engineer" } } },
  },
  {
    id: "api-mentor-milestones",
    category: "Platform & Health",
    method: "GET / PATCH",
    path: "/api/mentor/milestones",
    title: "Mentor Milestone Review Queue",
    description: "Lists submitted project milestones and records rubric feedback, approval/revision status, and skill verification.",
    auth: "Session",
    authRequired: "Mentor",
    responseExample: { success: true, data: { counts: { submitted: 1, approved: 3 } } },
  },
  {
    id: "api-auth-demo",
    category: "Platform & Health",
    method: "POST",
    path: "/api/auth/demo-login",
    title: "Guarded Demo Showcase Login",
    description: "Authenticates Student, Mentor, or Admin demo accounts when QBITX_DEMO_MODE is enabled (returns 403/disabled when false).",
    auth: "Public",
    authRequired: "QBITX_DEMO_MODE=true",
    requestBody: { role: "student" },
    responseExample: { success: true, redirectUrl: "/student/dashboard" },
  },
  {
    id: "api-cron-run",
    category: "Platform & Health",
    method: "GET / POST",
    path: "/api/cron/run",
    title: "Daily Maintenance Cron Worker",
    description: "Single Vercel Hobby daily cron (0 6 * * *) handling queued jobs, PASS scans, office-hour reminders, and expired token hygiene.",
    auth: "Bearer CRON_SECRET",
    authRequired: "Cron Secret or Admin",
    responseExample: { success: true, data: { status: "completed" } },
  },
];

export const apiEndpointsDirectory = API_DIRECTORY_DATA;
