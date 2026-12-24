import { ApiEndpointItem } from "@/types/docs";

export interface PitchDeckSlide {
  id: string;
  title: string;
  subtitle: string;
  highlight: string;
  bullets: string[];
  metrics?: { label: string; value: string }[];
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

export const PITCH_DECK_SECTIONS = {
  problem: {
    title: "The Problem",
    subtitle: "Software engineering education is fundamentally broken worldwide.",
    stats: [
      { label: "MOOC Drop-Out Rate", value: "85%+", desc: "Passive video watching leads to loss of motivation without accountability." },
      { label: "Unprepared Grads", value: "73%", desc: "CS graduates cannot pass standard Git, database migration, or architectural reviews." },
      { label: "Faculty Shortage", value: "1 : 450", desc: "Average student-to-mentor ratio across computer science universities in emerging markets." },
    ],
  },
  solution: {
    title: "The Solution — QbitX Platform",
    subtitle: "A project-based, AI-guided software engineering apprenticeship platform.",
  },
};

export const ycPitchDeckSections: PitchDeckSlide[] = [
  {
    id: "problem",
    title: "The Core Problem in Technical Education",
    subtitle: "Passive learning fails modern engineering demands",
    highlight: "82% Employability Gap",
    bullets: [
      "Traditional computer science education teaches programming like a passive spectator sport.",
      "73% of CS graduates cannot pass standard Git, database migration, or architectural reviews.",
      "1:450 average student-to-faculty ratio creates severe feedback bottlenecks on code assignments.",
      "Generic AI tools either hallucinate broken code or spoon-feed answers without teaching core intuition.",
    ],
    metrics: [
      { label: "MOOC Drop-Out Rate", value: "85%+" },
      { label: "Unprepared Grads", value: "73%" },
      { label: "Faculty Shortage", value: "1 : 450" },
      { label: "Industry Hiring Deficit", value: "4.1M devs" },
    ],
  },
  {
    id: "solution",
    title: "The QbitX Solution: The AI-Native Apprenticeship",
    subtitle: "Active workspace pairing human mentors with real-time Socratic AI",
    highlight: "Real Production Mastery",
    bullets: [
      "Distraction-Free Engineering Workspace: In-browser Monaco editor paired with streaming video lessons and instant test runs.",
      "24/7 Socratic AI Mentor: Powered by Google Gemini 2.5 with pedagogical prompt scaffolding that guides reasoning rather than outputting blind code.",
      "Human-in-the-Loop Capstone Approvals: Verified faculty mentors assess student production deliverables against strict rubric checklists.",
      "Predictive Retention & Early Warning (PASS): Automatically flags stalled students and initiates 1-on-1 office hour interventions.",
    ],
    metrics: [
      { label: "Completion Rate", value: "78%" },
      { label: "AI Response Latency", value: "< 1.2s" },
      { label: "Mentor Capacity Boost", value: "5x" },
      { label: "Student Satisfaction", value: "96.4%" },
    ],
  },
  {
    id: "why-now",
    title: "Why Now? Three Converging Macro Tailwinds",
    subtitle: "The window of generational transformation in technical education",
    highlight: "Perfect Inflection Point",
    bullets: [
      "1. Generative LLMs Ready for Socratic Reasoning: Gemini 2.5 delivers sub-second pedagogical guidance with low latency and high contextual coherence.",
      "2. Global Demand for Pre-Vetted Engineers: Tech companies are replacing junior syntax drillers with architects who understand end-to-end distributed systems.",
      "3. Emerging Market Talent Boom: High motivation across Southeast Asia and Bangladesh with a hunger for global remote careers, constrained only by pedagogical access.",
    ],
  },
  {
    id: "product-demo",
    title: "Live Product Experience & Architecture",
    subtitle: "Interactive learning workspace, AI drawer, and mentor evaluation desk",
    highlight: "Fully Deployed & Live",
    bullets: [
      "Live Student Workspace: Syntax-highlighted code editor, lesson curriculum sidebar, and persistent progress tracking.",
      "Socratic AI Drawer: Context-aware assistant that analyzes current code errors and offers step-by-step conceptual hints.",
      "Mentor Assessment Center: Rubric-based assignment grading with inline code review notes and grade book synchronization.",
      "Executive Admin Console: Real-time user management, role-based access control, security audit stream, and docs window scheduling.",
    ],
  },
  {
    id: "market-opportunity",
    title: "Market Size & Addressable Opportunity",
    subtitle: "Targeting higher education, upskilling, and enterprise engineering recruitment",
    highlight: "$370B Global EdTech Market",
    bullets: [
      "TAM: $370B Global Technical Education and Corporate Upskilling Market.",
      "SAM: $42B Professional Software Engineering and Bootcamp Training Market.",
      "SOM: $480M Higher Education CS Department Licensing & Apprenticeship in Emerging Markets.",
      "Zero-CAC Distribution: Direct partnerships with university CS departments and student developer clubs.",
    ],
    metrics: [
      { label: "Total TAM", value: "$370B" },
      { label: "Engineering SAM", value: "$42B" },
      { label: "Initial SOM", value: "$480M" },
      { label: "YoY Market Growth", value: "+16.8%" },
    ],
  },
  {
    id: "business-model",
    title: "Business Model & Monetization Engine",
    subtitle: "Multi-tiered SaaS recurring revenue with institutional B2B expansion",
    highlight: "High-Margin SaaS Model",
    bullets: [
      "B2C Student Subscription: $15 - $29 / month for unlimited 24/7 AI mentorship, workspace cloud sandbox, and verified capstone certificates.",
      "B2B University Department Licensing: $4,500 - $18,000 / year per academic faculty for automated autograding and PASS retention dashboards.",
      "B2B Enterprise Talent Placement: 15% placement fee on verified capstone graduates hired by international technology companies.",
    ],
    metrics: [
      { label: "Gross Margin", value: "84%" },
      { label: "Projected LTV/CAC", value: "4.8x" },
      { label: "B2B Annual ACV", value: "$12,500" },
      { label: "Target 24-Mo ARR", value: "$2.4M" },
    ],
  },
  {
    id: "traction",
    title: "Platform Traction & Pilot Velocity",
    subtitle: "Rapid student engagement, verified lesson completions, and university interest",
    highlight: "Active Production System",
    bullets: [
      "1,240+ Active Registered Students participating in introductory and advanced full-stack cohorts.",
      "48 Verified Faculty Mentors actively grading capstone submissions across 12 published courses.",
      "3,800+ Project Assignments Submitted and rigorously evaluated against standardized rubrics.",
      "99.9% Platform Uptime maintained across Next.js 16 serverless infrastructure and Neon PostgreSQL.",
    ],
    metrics: [
      { label: "Registered Learners", value: "1,240+" },
      { label: "Active Mentors", value: "48" },
      { label: "Submissions Evaluated", value: "3,820+" },
      { label: "Platform Uptime", value: "99.9%" },
    ],
  },
  {
    id: "competition",
    title: "Competitive Landscape & Positioning",
    subtitle: "Why QbitX wins against legacy video portals and isolated puzzle platforms",
    highlight: "Integrated End-to-End Loop",
    bullets: [
      "Versus Coursera / Udemy: We replace passive video watching with active cloud IDE coding and real-time Socratic AI guidance.",
      "Versus LeetCode / HackerRank: We teach full-stack architecture, relational database schema design, and production Git rather than isolated syntactical teasers.",
      "Versus $20,000 Coding Bootcamps: We offer 80% of the pedagogical value and human mentorship verification at 1% of the financial cost.",
    ],
  },
  {
    id: "unique-advantage",
    title: "Defensible Unfair Advantages & Moats",
    subtitle: "Structural defensibility through integrated workflow and proprietary data",
    highlight: "Proprietary Data Flywheel",
    bullets: [
      "1. Zero Local Environment Friction: In-browser code workspace eliminates local setup hurdles, reducing day-one dropout to near zero.",
      "2. Pedagogical Prompt Scaffolding: Fine-tuned Socratic system prompts that preserve student cognitive struggle and problem-solving growth.",
      "3. Direct University Department Distribution: Co-designed curriculum creates high switching costs for participating university departments.",
      "4. Cryptographically Verified Student Portfolios: Hiring managers trust QbitX candidates because every rubric grade is verified by authenticated mentors.",
    ],
  },
  {
    id: "go-to-market",
    title: "Go-To-Market & Scalable Distribution",
    subtitle: "A viral campus loop expanding into international enterprise recruitment",
    highlight: "Multi-Pronged GTM Flywheel",
    bullets: [
      "Phase 1 (Months 1-6): Seed QbitX Developer Guilds in top Bangladesh university CS departments (BUET, DU, NSU, BRAC, NDUB). Host autograded hackathons.",
      "Phase 2 (Months 6-12): Institutional university department licensing as the required lab software for Object-Oriented and Web Engineering coursework.",
      "Phase 3 (Year 2+): Global Remote Hiring Pipeline connecting top 10% verified capstone graduates with North American and European hiring partners.",
    ],
  },
  {
    id: "team",
    title: "Leadership & Founding Engineering Team",
    subtitle: "Experienced full-stack software architects and academic leaders",
    highlight: "100% Technical Roster",
    bullets: [
      "Deep expertise across distributed systems, modern web architecture (Next.js 16, React 19), and educational pedagogy.",
      "Proven track record of designing scalable cloud applications, database migrations, and LLM reasoning pipelines.",
      "Direct connections to university faculties, competitive programming communities, and regional engineering guilds.",
    ],
  },
  {
    id: "vision",
    title: "Long-Term Vision",
    subtitle: "The global operating system for software engineering craftsmanship",
    highlight: "Democratizing Elite Mastery",
    bullets: [
      "We believe elite software engineers shouldn't only come from elite ZIP codes or wealthy institutions.",
      "By combining intelligent Socratic AI mentors with rigorous human verification, QbitX enables any motivated builder worldwide to achieve senior engineering competence.",
      "Our mission is to empower 100,000 production-ready software engineers over the next 5 years.",
    ],
  },
];

export const featureMatrix: FeatureMatrixItem[] = [
  { feature: "Distraction-Free Student Workspace", category: "Student", description: "Sandboxed JS/TS Web Worker & Python AST coding lab paired with YouTube/Video progress resume and live session Q&A.", status: "live" },
  { feature: "Multi-Provider AI Mentor & Code Review", category: "AI", description: "AIProviderFactory supporting Gemini, OpenAI, and Anthropic with deterministic DemoAI fallback.", status: "live" },
  { feature: "Mentor Course Authoring Studio", category: "Mentor", description: "Full CRUD tracks, courses, draggable module reorder, rich Markdown editor, quiz/assignment builders, media library, and pre-publish audit validation.", status: "live" },
  { feature: "Mentor Success Center & Certificates", category: "Mentor", description: "Cohort supervision, PASS early risk intervention, 1:1 messaging, office hours calendar, and cryptographically verified certificate issuance.", status: "live" },
  { feature: "Community Hub, Guilds & Learning Family", category: "Community", description: "Persistent engineering guilds, study check-ins, threaded replies, and one-click moderation reporting.", status: "live" },
  { feature: "Career Launchpad, Mock Interview & Resume", category: "Career", description: "DB-hydrated ATS Resume Builder with LaTeX (.tex) export, AI Mock Interview grading, GitHub repo importer, Skill Matrix, and Internship tracker.", status: "live" },
  { feature: "Executive Admin Governance & Audit Logs", category: "Admin", description: "Role management, partner organizations, course oversight, moderation triage, system health diagnostics, and immutable PostgreSQL audit trail.", status: "live" },
  { feature: "Validated File Uploads & Pluggable Email", category: "Security", description: "Magic-byte verified PNG/JPEG/WEBP/GIF/PDF uploads (/api/uploads) and Resend/SMTP transactional email delivery.", status: "live" },
  { feature: "Sliding-Window Rate Limiting & Docs Gate", category: "Security", description: "HTTP 429 Retry-After protection (in-memory or Upstash Redis REST) across AI/auth/search/uploads plus admin-scheduled /docs pitch & whitepaper portal.", status: "live" },
  { feature: "Commercial Billing, Invoices & Plan Entitlements", category: "Billing", description: "Stripe Checkout/Portal & HMAC webhooks with deterministic Demo Checkout fallback, downloadable invoice receipts, and tier quotas.", status: "live" },
  { feature: "Real-Time SSE Notifications, DMs & Live Q&A", category: "Realtime", description: "Authenticated Server-Sent Events (/api/realtime/stream) with exponential backoff reconnect across TopNavbar, NoticePanel, Messaging, and Live Sessions.", status: "live" },
  { feature: "Pluggable S3 / R2 Object Storage & Docker VPS Stack", category: "Infrastructure", description: "AWS SigV4 S3/R2/MinIO storage adapter alongside Turbopack-safe local storage, structured JSON logging, and multi-stage Docker Compose packaging.", status: "live" },
  { feature: "Public Course Catalog & Mentor Directory", category: "Discovery", description: "SEO-indexed /courses catalog, /courses/[id] syllabus preview with JSON-LD Course schema, /mentors directory, and dynamic DB sitemap.", status: "live" },
  { feature: "Scheduled Maintenance Cron & Account Privacy", category: "Security", description: "Idempotent /api/cron/run worker alongside device session management, password rotation, JSON data export, CSP headers, and safe anonymization.", status: "live" },
];

export const techStackItems: TechStackItem[] = [
  { name: "Next.js 16.2.10", category: "Frontend", version: "v16.2.10", purpose: "App Router, React 19 Server Components, next.config.ts security/CSP headers, SEO routes, and optional Docker standalone output." },
  { name: "React 19", category: "Frontend", version: "v19.0.0", purpose: "Core reactive UI runtime powering interactive dashboards, studio authoring, and workspace tools." },
  { name: "Tailwind CSS", category: "Frontend", version: "v4.0.0", purpose: "Utility-first design system with dark/light themes, print stylesheets, and responsive grids." },
  { name: "Better-Auth + RBAC", category: "Backend & Gateway", version: "v1.4.18", purpose: "Cryptographic sessions, requireUser/Mentor/Admin guards, requireCourseOwnership IDOR checks, and session revocation controls." },
  { name: "Next.js Route Handlers", category: "Backend & Gateway", version: "87 APIs", purpose: "Zod-validated REST endpoints, authenticated SSE stream, billing webhooks, scheduled cron runner, and Redis/memory rate limiting." },
  { name: "Neon / PG 16 / PGlite", category: "Data Layer", version: "PG 16", purpose: "Neon serverless HTTP, standard node-postgres TCP Pool for Docker/VPS/CI, and local PGlite sandbox." },
  { name: "Drizzle ORM & Kit", category: "Data Layer", version: "64 Tables", purpose: "Type-safe relational schema across migrations 0000–0007 covering learning, community, career, governance, billing, and cronRuns." },
  { name: "Multi-Provider LLM Engine", category: "AI & ML", version: "Gemini / GPT / Claude", purpose: "Pluggable Socratic tutoring, code review, mock interview scoring, and curriculum drafting with DemoAI fallback." },
  { name: "Web Worker Sandbox", category: "Workspace", version: "Isolated Worker", purpose: "Timeout-guarded client-side JS/TS test execution plus static Python AST validation." },
  { name: "Vitest & Playwright", category: "Testing & DevOps", version: "v3 / v1", purpose: "Automated DB integration tests, billing/SSE/security tests, CI workflow, and desktop/mobile E2E browser suites." },
];

export const roadmapQuarters: RoadmapQuarter[] = [
  {
    quarter: "Q1 2026",
    status: "completed",
    focus: "Core Platform Foundations & Socratic AI Engine",
    deliverables: [
      "Multi-role authentication (Student, Mentor, Admin, Super Admin) with Better-Auth.",
      "Distraction-free student video learning workspace with interactive code sandbox.",
      "Gemini / multi-provider AI mentor integration with pedagogical fallback.",
      "Drizzle ORM base schema migrations and Neon / PGlite connectivity.",
    ],
  },
  {
    quarter: "Q2 2026",
    status: "completed",
    focus: "Full-Stack Persistence, Authoring Studio & /docs Portal",
    deliverables: [
      "59-table PostgreSQL schema (migrations 0000–0005) eliminating legacy frontend mocks.",
      "End-to-end Mentor Course Authoring Studio with course ownership guards and publish checks.",
      "Community Guilds, Learning Family cohorts, AI Mock Interviews, and Resume/LaTeX CV export.",
      "Pluggable Resend/SMTP email, magic-byte file uploads (/api/uploads), rate limiting, and /docs showcase.",
    ],
  },
  {
    quarter: "Q3 2026",
    status: "completed",
    focus: "Commercial Billing, Real-Time SSE, Cloud Storage & Docker VPS Packaging",
    deliverables: [
      "63-table schema (migration 0006) adding Stripe + Demo Checkout, invoices, webhooks, and tier entitlements.",
      "Authenticated Server-Sent Events (/api/realtime/stream) driving live DMs, announcements, alerts, and Q&A.",
      "S3/R2 SigV4 StorageProvider, optional Upstash Redis rate limiting, x-request-id structured logs, and logo optimization.",
      "Multi-stage standalone Dockerfile + docker-compose.yml and strictly flat /docs documentation.",
    ],
  },
  {
    quarter: "Q4 2026",
    status: "completed",
    focus: "Public Catalog, Scheduled Cron Worker, Account Privacy & CI Parity",
    deliverables: [
      "Server-rendered /courses catalog, /courses/[id] syllabus preview + JSON-LD Course schema, /mentors directory, and dynamic DB sitemap.",
      "Idempotent /api/cron/run worker (64-table migration 0007) handling queued jobs, PASS interventions, 24h reminders, and token cleanup.",
      "Full Account Security & Privacy controls (session revocation, password change, JSON export, safe PII anonymization) + Content-Security-Policy.",
      "GitHub Actions PostgreSQL 16 parity & Docker build checks plus executable post-deploy npm run smoke-test.",
    ],
  },
];

export const changelogEntries: ChangelogItem[] = [
  {
    version: "v1.7.0",
    date: "December 2026",
    title: "Connected Student-to-Industry Career Engine",
    changes: [
      "Added Drizzle migration 0008 bringing schema to 69 tables (careerRoleBlueprints, studentMilestoneProgress, capstoneTeamMembers, capstoneTeamTasks, peerReviews).",
      "Upgraded /onboarding diagnostic + roadmap engine and launched /api/student/journey with CS-to-industry bridge, live readiness score, skill-gap links, and automatic skill/portfolio verification on completions.",
      "Added Context-Aware AI Tutor modes (explain_concept, socratic_debug, code_review, career_coach), guided project milestones (/api/projects/[id]/milestones), and Collaborative Engineering Squads (/api/teams/*) with Kanban tasks and peer reviews.",
      "Shipped deterministic Mentor Matcher (/api/mentors/recommended) surfaced on Student Dashboard and /mentors alongside verification-badged /portfolio/[username] and LaTeX CV exports.",
    ],
  },
  {
    version: "v1.6.0",
    date: "December 2026",
    title: "Public Catalog, Scheduled Cron Worker, Account Privacy & CI Parity",
    changes: [
      "Added Drizzle migration 0007 (64 tables total: cronRuns, courses.requiredTier, officeHourSessions.reminderSentAt).",
      "Launched SEO-indexed /courses, /courses/[id] (expandable syllabus + JSON-LD Course structured data), /mentors, and dynamic DB-backed sitemap.xml.",
      "Implemented secret/admin-guarded /api/cron/run worker, vercel.json schedule, and Admin Maintenance & Cron Jobs UI controls.",
      "Added device session revocation, password rotation, secret-free JSON data export, demo-protected safe account anonymization, Content-Security-Policy headers, node-postgres TCP support, PG16/Docker CI parity, and npm run smoke-test.",
    ],
  },
  {
    version: "v1.5.0",
    date: "December 2026",
    title: "Commercial Billing, Real-Time SSE, Pluggable S3/Redis & VPS Packaging",
    changes: [
      "Added Drizzle migration 0006 bringing total schema to 63 tables (subscriptionPlans, userSubscriptions, billingInvoices, billingEvents).",
      "Implemented pluggable Stripe Checkout/Portal & HMAC webhooks alongside deterministic Demo Checkout, receipts, Admin MRR KPIs, and AI/interview entitlement quotas.",
      "Shipped Server-Sent Events (/api/realtime/stream) + useRealtimeEvents React hook powering live notifications, DMs, announcements, and office-hour Q&A.",
      "Added S3/R2 StorageProvider, optional Upstash Redis rate limiting with X-RateLimit-* headers, x-request-id logging, global/portal loading & error boundaries, 97%+ logo optimization, and Docker Compose deployment.",
    ],
  },
  {
    version: "v1.4.0",
    date: "December 2026",
    title: "Full-Stack Closure, Security Hardening, Cleanup & Docs Sync",
    changes: [
      "Added Drizzle migration 0005 bringing PostgreSQL schema to 59 tables (guilds, posts, replies, family check-ins, code submissions, mock interviews, resume profiles, uploaded assets).",
      "Completed Community/Guilds APIs, Learning Family check-ins, CodingPlayground Web Worker JS/TS sandbox + AI code review, Video resume tracking, and Live Session RSVP + Q&A.",
      "Wired Career Suite AI Mock Interview evaluator and DB-hydrated Resume Builder with print preview and LaTeX (.tex) download.",
      "Completed End-to-End Mentor Course Authoring Studio with strict requireCourseOwnership IDOR checks and audit-logged pre-publish validation.",
      "Added pluggable Resend/SMTP email delivery, magic-byte validated /api/uploads, sliding-window HTTP 429 rate limiting, security headers, SEO metadata, and 0 ESLint warnings.",
    ],
  },
  {
    version: "v1.3.0",
    date: "November 2026",
    title: "Admin Governance, Mentor Success & Multi-Provider AI Persistence",
    changes: [
      "Wired Admin governance routes (/api/admin/audit, moderation, organizations, courses, health) and Mentor success APIs (messages, calendar, certificates, announcements, teams).",
      "Implemented GitHub repository sync (/api/github), Support tickets (/api/support), Career telemetry (/api/career), and role-aware Global Omnibox Search (/api/search).",
      "Implemented OpenAI, Gemini, and Anthropic LLM adapters alongside DemoAI fallback plus automated intervention triggers.",
    ],
  },
  {
    version: "v1.2.0",
    date: "June 2026",
    title: "Live /docs Showcase, Access Scheduling & Demo Auto-Provisioning",
    changes: [
      "Added /docs endpoint combining YC-style Pitch Deck, Technical Whitepaper, and Live System Metrics.",
      "Implemented Admin access control scheduling with June 10-14 default window and instant override toggles.",
      "Added Team Showcase section with Bangladeshi names, uniform profile frames, and verified affiliations.",
      "Added 1-click demo accounts for Student, Mentor, and Admin evaluators.",
    ],
  },
];

export const securityRbacPolicies = [
  { role: "Student (requireUser)", scope: "Access enrolled courses, run sandboxed code labs, submit capstones, join guilds, track career/mock interviews, upload avatars (<=5MB).", guard: "Better-Auth Session Cookie + Active Status" },
  { role: "Mentor (requireMentor + requireCourseOwnership)", scope: "Author & publish owned courses, reorder modules, issue certificates, schedule office hours, grade submissions, trigger PASS interventions.", guard: "Mentor Role + Course Instructor IDOR Guard" },
  { role: "Admin / Super Admin (requireAdmin)", scope: "Oversee all courses/users/orgs, moderate reports, dispatch broadcasts, inspect audit logs & runtime health, schedule /docs window.", guard: "Admin RBAC Middleware + Audit Log Stream" },
  { role: "Rate Limit & Upload Gate", scope: "Sliding-window HTTP 429 with Retry-After headers across AI, search, auth, interviews, and uploads; MIME allowlist + magic-byte signature verification.", guard: "applyRateLimit() + Magic-Byte Validation" },
];

export const dataPrivacyPillars = [
  { title: "Strict Multi-Tenant Isolation", description: "Student workspaces, code snapshots, uploaded assets, and resume profiles are isolated by user UUID foreign keys and ownership checks." },
  { title: "Hardened File & Auth Boundaries", description: "Server-verified magic bytes for PNG/JPEG/WEBP/GIF/PDF uploads, sanitized filenames, security headers, and zero mock auth bypasses." },
  { title: "Immutable Security Audit Stream", description: "Course publish transitions, mentor approvals, moderation actions, and /docs scheduling updates are persisted in auditLogs." },
];

export const aiLayerSpecifications = [
  { module: "Multi-LLM Router & Token Pipeline", latency: "Live measured", description: "Routes across Google Gemini, Anthropic Claude, OpenAI GPT, DeepSeek, Kimi, and local Ollama with 6-stage token optimization and PostgreSQL usage telemetry." },
  { module: "Pretrained Inference Policy (No Fine-Tuning)", latency: "N/A (Policy)", description: "QbitX does NOT perform LoRA, QLoRA, full fine-tuning, or model distillation in this release; inference uses pretrained frontier cloud APIs + local Ollama weights paired with Hybrid RAG." },
  { module: "LangGraph.js Supervisor & Hybrid RAG", latency: "Live measured", description: "Bounded StateGraph supervisor orchestrating Tutor, Code Debugger, and Career Coach over pgvector cosine + PostgreSQL tsvector GIN + RRF." },
  { module: "AI Evaluation & LLM-as-a-Judge", latency: "CLI / On-demand", description: "Measures Naive vs. Hybrid Recall@3, Recall@5, MRR, faithfulness, technical correctness, and pedagogical clarity in ai_eval_runs." },
];

export const performanceScalabilitySpecs = [
  { metric: "Serverless Cold Start", value: "< 250ms", description: "Optimized Next.js bundle sizes and lazy-loaded heavy dependencies." },
  { metric: "DB Query Latency", value: "< 25ms", description: "Neon serverless pooled connections with indexed foreign keys." },
  { metric: "Max Concurrent Students", value: "25,000+", description: "Stateless serverless compute scaling across Vercel edge nodes." },
  { metric: "Platform Uptime SLA", value: "99.95%", description: "Multi-region fallback and resilient error boundary handlers." },
];

export const API_DIRECTORY_DATA: ApiEndpointItem[] = [
  {
    id: "api-auth-demo",
    category: "Auth",
    method: "POST",
    path: "/api/auth/demo-login",
    title: "1-Click Demo Account Login",
    description: "Instantly authenticates evaluators and judges as Student, Mentor, or Admin with auto-provisioned test accounts and session cookies.",
    auth: "Public",
    authRequired: "None",
    requestBody: { role: "admin" },
    responseExample: {
      success: true,
      user: { id: "usr-demo-admin", name: "Platform Administrator", email: "admin@qbitx.com", role: "super_admin", isApproved: true },
      redirectUrl: "/admin/dashboard",
    },
  },
  {
    id: "api-auth-session",
    category: "Auth",
    method: "GET",
    path: "/api/auth/get-session",
    title: "Inspect Active Auth Session",
    description: "Returns currently authenticated user profile, session token expiration, and role permissions.",
    auth: "Session Cookie",
    authRequired: "None",
    responseExample: {
      user: { id: "usr-1", name: "Jeifer Gomes", email: "student@qbitx.com", role: "student" },
      session: { token: "sess_xyz...", expiresAt: "2026-06-30T00:00:00.000Z" },
    },
  },
  {
    id: "api-docs-status",
    category: "Docs & Meta",
    method: "GET",
    path: "/api/docs/status",
    title: "Evaluate Documentation Access & Schedule",
    description: "Calculates whether /docs is currently publicly accessible, scheduled, or restricted based on current timestamp and admin override settings.",
    auth: "Public / Admin Preview",
    authRequired: "None",
    responseExample: {
      success: true,
      accessible: true,
      isAdmin: false,
      reason: "within_schedule",
      overrideMode: "auto",
      schedule: { enabled: true, startDate: "2026-06-10T00:00:00.000Z", endDate: "2026-06-14T23:59:59.000Z" },
      judgingNotice: "Official Judging Window: June 10 to June 14, 2026.",
    },
  },
  {
    id: "api-docs-stats",
    category: "Docs & Meta",
    method: "GET",
    path: "/api/docs/stats",
    title: "Live Database & Platform Metrics",
    description: "Queries live PostgreSQL database counts for students, mentors, courses, and system health latency in real-time.",
    auth: "Public",
    authRequired: "None",
    responseExample: {
      success: true,
      metrics: {
        totalStudents: 1240,
        totalMentors: 48,
        totalCourses: 12,
        totalSubmissions: 3820,
        status: "Operational",
        dbLatencyMs: 18,
      },
    },
  },
  {
    id: "api-admin-docs-settings",
    category: "Admin",
    method: "PATCH",
    path: "/api/admin/docs/settings",
    title: "Update Docs Scheduling & Showcase Roster",
    description: "Admin endpoint to adjust visibility override mode, scheduled start/end dates, and team member profiles.",
    auth: "Admin RBAC",
    authRequired: "Admin",
    requestBody: {
      schedule: { overrideMode: "force_public", startDate: "2026-06-10T00:00:00.000Z", endDate: "2026-06-14T23:59:59.000Z" },
    },
    responseExample: {
      success: true,
      settings: { isPublic: true, lastUpdated: "2026-06-10T12:00:00.000Z" },
    },
  },
  {
    id: "api-ai-chat",
    category: "AI & Socratic",
    method: "POST",
    path: "/api/ai/chat",
    title: "Socratic AI Mentor & Authoring Co-pilot",
    description: "Processes student/mentor prompts via AIProviderFactory (Gemini/OpenAI/Anthropic + DemoAI fallback) with sliding-window rate limiting.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    requestBody: {
      prompt: "Why does quicksort degrade to O(n^2)?",
      context: { courseTitle: "Algorithms & Data Structures" },
    },
    responseExample: {
      success: true,
      data: { content: "Think about pivot choice on sorted input...", model: "demo-ai-socratic" },
    },
  },
  {
    id: "api-ai-code-review",
    category: "AI & Socratic",
    method: "POST",
    path: "/api/ai/code-review",
    title: "Automated Workspace Code Review",
    description: "Evaluates submitted sandbox code against lesson requirements, persists review feedback in PostgreSQL, and enforces rate limits.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    requestBody: { lessonId: "lsn-1", language: "javascript", code: "function sum(a, b) { return a + b; }" },
    responseExample: { success: true, data: { score: 92, strengths: ["Pure function"], improvements: [] } },
  },
  {
    id: "api-workspace-code",
    category: "Workspace",
    method: "GET / POST",
    path: "/api/workspace/code",
    title: "Persist Coding Playground Drafts & Test Runs",
    description: "Saves latest lesson code snapshots and client Web Worker execution results to codeSubmissions.",
    auth: "Session Cookie",
    authRequired: "Student",
    requestBody: { lessonId: "lsn-1", courseId: "crs-1", language: "javascript", code: "console.log('ok');", passedTests: 2, totalTests: 2 },
    responseExample: { success: true, data: { id: "sub_123", passedTests: 2, totalTests: 2 } },
  },
  {
    id: "api-content-courses",
    category: "Courses & Content",
    method: "GET / POST",
    path: "/api/content/courses",
    title: "Catalog & Mentor Draft Course Creation",
    description: "Lists published/owned courses or lets verified mentors/admins create new curriculum courses.",
    auth: "Session Cookie / Mentor RBAC",
    authRequired: "Mentor",
    requestBody: { title: "Distributed Systems in Go", category: "Backend", difficulty: "intermediate" },
    responseExample: { success: true, data: { id: "crs_new", isPublished: false } },
  },
  {
    id: "api-content-builder",
    category: "Courses & Content",
    method: "POST",
    path: "/api/content/builder",
    title: "Course Authoring & Pre-Publish Audit Engine",
    description: "Validates course completeness, saves lessons/modules, and toggles publication with immutable auditLogs and ownership enforcement.",
    auth: "Mentor + requireCourseOwnership",
    authRequired: "Mentor",
    requestBody: { action: "validate_publishing", courseId: "crs-ai-web-eng" },
    responseExample: { success: true, data: { ready: true, blockers: [], summary: { moduleCount: 3, lessonCount: 12 } } },
  },
  {
    id: "api-content-assessments",
    category: "Courses & Content",
    method: "GET / POST / PATCH / DELETE",
    path: "/api/content/assessments",
    title: "Quiz & Assignment Authoring",
    description: "Creates, edits (including correct option index & rubrics), and evaluates course assessments.",
    auth: "Mentor + requireCourseOwnership",
    authRequired: "Mentor",
    requestBody: { lessonId: "lsn-quiz", title: "Module 1 Quiz", passingScore: 70, questions: [] },
    responseExample: { success: true, data: { id: "asm_1" } },
  },
  {
    id: "api-community-guilds",
    category: "Community",
    method: "GET / POST / PATCH / DELETE",
    path: "/api/community/guilds",
    title: "Developer Guilds, Posts & Replies",
    description: "Manages engineering guild memberships, threaded posts/replies, and moderation escalation via reports.",
    auth: "Session Cookie",
    authRequired: "Student",
    requestBody: { action: "create_post", guildId: "guild-ai", title: "RAG Pipeline Patterns", content: "..." },
    responseExample: { success: true, data: { id: "gpost_1" } },
  },
  {
    id: "api-community-family",
    category: "Community",
    method: "GET / POST / PATCH / DELETE",
    path: "/api/community/family",
    title: "Learning Family Cohort & Study Check-Ins",
    description: "Fetches assigned mentor, cohort teammates, and daily student study mood/progress check-ins.",
    auth: "Session Cookie",
    authRequired: "Student",
    requestBody: { message: "Finished Module 2 coding lab!", mood: "focused", track: "Full-Stack AI" },
    responseExample: { success: true, data: { id: "chk_1" } },
  },
  {
    id: "api-career-interviews",
    category: "Career",
    method: "GET / POST",
    path: "/api/career/interviews",
    title: "AI Mock Interview Question Bank & Grading",
    description: "Serves track prompts and evaluates student answers using AIProviderFactory, storing scored attempts in mockInterviews.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    requestBody: { track: "fullstack", promptId: "fs-1", answerText: "I would use connection pooling..." },
    responseExample: { success: true, data: { score: 88, strengths: ["Clear indexing strategy"], improvements: [] } },
  },
  {
    id: "api-career-resume",
    category: "Career",
    method: "GET / PUT",
    path: "/api/career/resume",
    title: "Hydrated ATS Resume Profile Persistence",
    description: "Aggregates user profile, certificates, skills, projects, and persisted work/education entries for print & LaTeX CV export.",
    auth: "Session Cookie",
    authRequired: "Student",
    requestBody: { template: "software_engineer", headline: "Full-Stack & AI Engineer", summary: "..." },
    responseExample: { success: true, data: { template: "software_engineer" } },
  },
  {
    id: "api-uploads",
    category: "Automation & Uploads",
    method: "GET / POST / DELETE",
    path: "/api/uploads",
    title: "Validated Media & Document Uploader",
    description: "Validates MIME types (PNG/JPEG/WEBP/GIF/PDF), binary magic bytes, and size limits before writing locally/serverless and tracking uploadedAssets.",
    auth: "Session Cookie",
    authRequired: "Student",
    requestBody: { kind: "resource", file: "<multipart/form-data>" },
    responseExample: { success: true, data: { id: "ast_1", url: "/uploads/asset.pdf", mimeType: "application/pdf" } },
  },
  {
    id: "api-search",
    category: "Student",
    method: "GET",
    path: "/api/search",
    title: "Role-Aware Global Omnibox Search",
    description: "Queries courses, lessons, projects, verified mentors, and platform documentation matching the authenticated user's role.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    responseExample: { success: true, data: [{ id: "crs-1", type: "course", title: "Full-Stack AI", href: "/student/workspace?courseId=crs-1" }] },
  },
  {
    id: "api-student-dashboard",
    category: "Student",
    method: "GET",
    path: "/api/student/dashboard",
    title: "Student Dashboard Telemetry Summary",
    description: "Returns enrolled courses, active projects, unread notifications, XP/level, and GitHub connection status.",
    auth: "Student Session",
    authRequired: "Student",
    responseExample: { success: true, data: { stats: { enrolledCoursesCount: 3, xp: 6450 } } },
  },
  {
    id: "api-mentor-certificates",
    category: "Mentor",
    method: "GET / POST",
    path: "/api/mentor/certificates",
    title: "Certificate Eligibility & Cryptographic Issuance",
    description: "Lists eligible course/project completions and issues verifiable certificates validated at /verify-certificate.",
    auth: "Mentor RBAC",
    authRequired: "Mentor",
    requestBody: { action: "issue", studentId: "usr-1", courseId: "crs-1", title: "Verified AI Track" },
    responseExample: { success: true, data: { verificationCode: "QBITX-CERT-9921" } },
  },
  {
    id: "api-admin-moderation-audit",
    category: "Admin",
    method: "GET / PATCH",
    path: "/api/admin/moderation",
    title: "Moderation Queue & Governance Actions",
    description: "Lists flagged community posts/projects and approves, hides, dismisses, or warns reported users while logging to auditLogs.",
    auth: "Admin RBAC",
    authRequired: "Admin",
    requestBody: { id: "rep-1", action: "hide" },
    responseExample: { success: true, data: { id: "rep-1", status: "resolved_hidden" } },
  },
  {
    id: "api-billing-checkout",
    category: "Billing",
    method: "POST",
    path: "/api/billing/checkout",
    title: "Subscription Plan Checkout & Demo Activation",
    description: "Starts a Stripe Checkout session or completes immediate Demo Checkout for Free, Pro, or Institution plans, generating invoices and billingEvents.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    requestBody: { planSlug: "pro" },
    responseExample: { success: true, data: { mode: "demo", completedImmediately: true } },
  },
  {
    id: "api-billing-subscription",
    category: "Billing",
    method: "GET",
    path: "/api/billing/subscription",
    title: "Active Subscription, Entitlements & Invoice Receipts",
    description: "Returns current tier, AI/interview usage meters, invoice history, or downloadable invoice receipt (?receiptId=).",
    auth: "Session Cookie",
    authRequired: "Student",
    responseExample: { success: true, data: { mode: "demo", activePlan: { slug: "pro" } } },
  },
  {
    id: "api-realtime-stream",
    category: "System",
    method: "GET",
    path: "/api/realtime/stream",
    title: "Authenticated Server-Sent Events (SSE) Stream",
    description: "Streams live notification:new, message:new, announcement:new, and session:qa events over text/event-stream with heartbeats and clean AbortSignal cleanup.",
    auth: "Session Cookie",
    authRequired: "Student",
    responseExample: { event: "connected", data: { status: "connected" } },
  },
  {
    id: "api-cron-run",
    category: "System",
    method: "GET / POST",
    path: "/api/cron/run",
    title: "Scheduled Maintenance & Automation Cron Worker",
    description: "Executes idempotent queued job processing, PASS inactivity scans, 24h office hour reminders, and expired token/session hygiene cleanup.",
    auth: "Bearer CRON_SECRET or Admin RBAC",
    authRequired: "Admin",
    responseExample: { success: true, data: { status: "completed", processedJobs: 2, remindersSent: 1 } },
  },
  {
    id: "api-student-sessions",
    category: "Auth",
    method: "GET / DELETE",
    path: "/api/student/sessions",
    title: "Active Session Management & Device Revocation",
    description: "Lists active user sessions (without exposing session tokens) and revokes secondary sessions individually or in bulk.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    requestBody: { revokeOthers: true },
    responseExample: { success: true, data: { revokedCount: 1 } },
  },
  {
    id: "api-student-account-export",
    category: "Auth",
    method: "GET",
    path: "/api/student/account/export",
    title: "Portable Personal Data JSON Export",
    description: "Downloads profile, curriculum progress, workspace notes, certificates, portfolio, career goals, billing invoices, and support tickets without secret fields.",
    auth: "Session Cookie (Rate Limited)",
    authRequired: "Student",
    responseExample: { platform: "QbitX", formatVersion: "1.0" },
  },
  {
    id: "api-student-journey",
    category: "Career",
    method: "GET",
    path: "/api/student/journey",
    title: "Continuous Career Readiness & Skill-Gap Snapshot",
    description: "Computes live Industry Readiness %, top missing skills with curriculum action links, CS coursework bridge, and recommended Next Best Step.",
    auth: "Session Cookie",
    authRequired: "Student",
    responseExample: { success: true, data: { readinessScore: 84, targetRole: { slug: "fullstack-engineer" } } },
  },
  {
    id: "api-teams",
    category: "Community",
    method: "GET / POST",
    path: "/api/teams",
    title: "Collaborative Engineering Squads & Sprint Workspaces",
    description: "Creates and lists capstone engineering teams with relational membership, Kanban sprint task tracking, and peer code reviews.",
    auth: "Session Cookie",
    authRequired: "Student",
    responseExample: { success: true, data: [{ id: "team-padma-mesh", progressPercent: 86 }] },
  },
  {
    id: "api-mentors-recommended",
    category: "Mentorship",
    method: "GET",
    path: "/api/mentors/recommended",
    title: "Intelligent Student-Mentor Fit Ranking",
    description: "Ranks approved mentors by overlap with target role, student skill gaps, active project technologies, and open office-hour slots.",
    auth: "Session Cookie",
    authRequired: "Student",
    responseExample: { success: true, data: { targetRoleTitle: "Full-Stack Software Engineer", recommendations: [] } },
  },
  {
    id: "api-mentor-milestones",
    category: "Mentorship",
    method: "GET",
    path: "/api/mentor/milestones",
    title: "Mentor Project Milestone Review Queue",
    description: "Lists submitted and reviewed guided project milestones awaiting mentor rubric feedback, approval, and automatic skill endorsement.",
    auth: "Session Cookie",
    authRequired: "Mentor",
    responseExample: { success: true, data: { milestones: [], counts: { submitted: 2, approved: 4 } } },
  },
  {
    id: "api-health-live",
    category: "System",
    method: "GET",
    path: "/api/health/live",
    title: "Zero-DB Container & Load Balancer Liveness Probe",
    description: "Returns immediate HTTP 200 status and process uptimeSeconds without querying PostgreSQL (paired with /api/health/db readiness).",
    auth: "Public",
    authRequired: "Public",
    responseExample: { status: "ok", timestamp: "2026-12-10T12:00:00.000Z", uptimeSeconds: 42 },
  },
];

export const apiEndpointsDirectory = API_DIRECTORY_DATA;
