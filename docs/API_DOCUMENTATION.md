# QbitX API Endpoint Catalog

Complete catalog of all **96 Next.js App Router API routes** under `src/app/api/`, verified against live RBAC guards (`src/server/auth/session.ts` and `src/server/auth/course-ownership.ts`), Zod schemas, billing entitlement checks (`src/server/billing/index.ts`), and sliding-window rate limits (`src/server/http/rate-limit.ts`).

---

## 1. Authentication & Mentorship Discovery (`/api/auth/*`, `/api/mentors/*`, `/api/mentorship/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/auth/[...all]` | GET, POST | Public / Better-Auth | Email/password signup/login, session issue/refresh, verification & password reset flows. |
| `/api/auth/demo-login` | GET, POST | Public (Rate Limited) | 1-click evaluator login for Student, Mentor, and Super Admin accounts. |
| `/api/mentors` | GET, POST | Public / Logged-in | Search public approved mentor directory; submit mentor application (sets pending approval). |
| `/api/mentors/recommended` | GET | `requireUser` | Rank approved mentors against student target role, open skill gaps, active projects, and upcoming office hours with match reasons. |
| `/api/mentors/me` | GET | `requireUser` | Fetch current mentor application and approval status. |
| `/api/mentorship/request` | GET, POST | `requireUser` | Create or list 1:1 mentorship requests. |
| `/api/mentorship/request/[id]` | PATCH | `requireMentor` / Owner | Accept, decline, or update mentorship request status. |

---

## 2. Student Dashboard, Profile & Career Suite (`/api/student/*`, `/api/career/*`, `/api/github`, `/api/support`, `/api/portfolio/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/student/dashboard` | GET | `requireUser` | Aggregated enrollments, XP/level, active projects, unread alerts, GitHub sync state. |
| `/api/student/profile` | GET, PATCH | `requireUser` | Read and update student academic/social profile. |
| `/api/student/notifications` | GET, POST | `requireUser` | Fetch notifications; mark individual or all notifications read. |
| `/api/student/certificates` | GET | `requireUser` | Retrieve student certificates and verification codes. |
| `/api/student/onboarding` | GET, POST | `requireUser` | Read blueprints/diagnostic MCQs; persist CS coursework + target role + diagnostic answers and generate personalized career roadmap & readiness baseline. |
| `/api/student/journey` | GET | `requireUser` | Unified continuous-journey telemetry: target role, readiness score, top skill gaps with 1-click links, CS-to-industry bridge, and next best step. |
| `/api/student/settings/theme` | POST | `requireUser` | Persist theme preference. |
| `/api/student/sessions` | GET, DELETE | `requireUser` (Rate Limited) | List active signed-in devices (`isCurrent`, IP, user-agent, expiry) and revoke single or other sessions. |
| `/api/student/account/password` | POST | `requireUser` (Rate Limited) | Verify current password via Better-Auth crypto, update hash, and optionally revoke other sessions. |
| `/api/student/account/export` | GET | `requireUser` (Rate Limited) | Download portable JSON archive of user profile, enrollments, progress, certificates, career data, and invoices (never exports secrets). |
| `/api/student/account` | DELETE | `requireUser` (Rate Limited) | Confirmation-guarded (`confirmText: "DELETE"`) account termination, demo-account protection (`403`), subscription cancellation, and PII anonymization. |
| `/api/github` | GET, POST | `requireUser` | Connect GitHub username, cache/sync repositories, and import repos into `portfolioItems`. |
| `/api/support` | GET, POST, PATCH | `requireUser` / Staff | Create support tickets & view user or staff queue. |
| `/api/career` | GET, POST, PATCH | `requireUser` | Persist career roadmap goals, endorsed/self-tracked skills, and internship pipeline. |
| `/api/career/interviews` | GET, POST | `requireUser` (Rate Limited) | Track mock interview question banks + AI rubric scoring persisted to `mockInterviews`. |
| `/api/career/resume` | GET, PUT | `requireUser` | Hydrate and persist structured ATS resume summary, experience, and education JSON. |
| `/api/portfolio/cv/latex` | GET | Public / Rate Limited | Generate downloadable `.tex` LaTeX source hydrated from profile, projects, certificates, and `resumeProfiles`. |

---

## 3. Interactive Workspace & Community (`/api/workspace/*`, `/api/community/*`, `/api/projects/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/workspace/notes` | GET, POST, DELETE | `requireUser` | Private student notes per lesson/course. |
| `/api/workspace/bookmarks` | GET, POST, DELETE | `requireUser` | Lesson timestamp bookmarks. |
| `/api/workspace/discussions` | GET, POST | `requireUser` | Threaded lesson discussions and live session Q&A. |
| `/api/workspace/events` | GET, POST | `requireUser` | Upcoming office hours/events & telemetry event ingestion. |
| `/api/workspace/code` | GET, POST | `requireUser` | Persist sandboxed CodingPlayground drafts and test run pass/fail telemetry (`codeSubmissions`). |
| `/api/community/guilds` | GET, POST, PATCH, DELETE | `requireUser` | Join/leave developer guilds, publish posts/replies, delete own posts, escalate reports to moderation. |
| `/api/community/family` | GET, POST, PATCH, DELETE | `requireUser` | Cohort mentor/peer roster and persisted student study check-ins. |
| `/api/projects` | GET, POST | `requireUser` | List capstone projects or author new projects (Mentor/Admin). |
| `/api/projects/[id]` | GET, PATCH, DELETE | `requireUser` / Mentor | Inspect project details, milestones, and submissions; edit/delete project. |
| `/api/projects/[id]/enroll` | POST | `requireUser` | Enroll current student in a capstone project. |
| `/api/projects/[id]/submit` | GET, POST | `requireUser` | Submit GitHub repo + live demo URL for review or fetch submissions. |
| `/api/projects/[id]/milestones` | GET, POST, PATCH | `requireUser` / `requireMentor` | Track checklist completion & GitHub PR deliverables per milestone; mentor rubric approval/revision loop advancing project progress. |
| `/api/projects/[id]/review` | POST | `requireMentor` | Grade student project submission, promote approved capstones to verified portfolio, and verify skills automatically. |
| `/api/teams` | GET, POST | `requireUser` | Browse open capstone engineering squads or create a new student project team. |
| `/api/teams/[id]/members` | POST, DELETE | `requireUser` | Join or leave a collaborative engineering squad (capped at 5 members) with relational + cache sync. |
| `/api/teams/[id]/tasks` | GET, POST, PATCH | `requireUser` | Shared sprint Kanban board (`todo`, `in_progress`, `in_review`, `done`) automatically computing squad progress percentage. |
| `/api/teams/[id]/reviews` | GET, POST | `requireUser` | Constructive peer code and PR reviews inside collaborative project squads. |

---

## 4. Content Hierarchy & Mentor Authoring Studio (`/api/content/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/content/tracks` | GET, POST, PATCH, DELETE | Public GET / `requireMentor` | Manage learning pathway tracks. |
| `/api/content/courses` | GET, POST | Optional GET / `requireMentor` | List published/owned courses or create a draft course. |
| `/api/content/courses/[id]` | GET, PATCH, DELETE | Optional GET / `requireCourseOwnership` | Fetch full module/lesson hierarchy, update metadata, or delete owned course. |
| `/api/content/modules` | GET, POST, PATCH, DELETE | `requireMentor` + `requireCourseOwnership` | CRUD modules and transactional drag-and-drop `orderedIds` sort updates. |
| `/api/content/lessons` | GET, POST | `requireMentor` + `requireCourseOwnership` | List or create reading, video, coding lab, quiz, or live session lessons. |
| `/api/content/lessons/[id]` | GET, PATCH, DELETE | `requireUser` / `requireCourseOwnership` | Fetch lesson detail or edit Markdown, video ID, starter/solution code, test cases. |
| `/api/content/assessments` | GET, POST | `requireUser` / `requireCourseOwnership` | Author visual quizzes (multiple choice) and rubric assignments. |
| `/api/content/assessments/[id]` | GET, PATCH, DELETE | `requireUser` / `requireCourseOwnership` | Answers stay hidden unless staff owner requests `?includeAnswers=true`. |
| `/api/content/assessments/[id]/submit` | POST | `requireUser` | Evaluate quiz attempt and compute completion credit. |
| `/api/content/activities` | GET, POST | `requireUser` / `requireMentor` | Fetch or create lesson activities backed by `lessons` and `assessments`. |
| `/api/content/resources` | GET, POST, DELETE | `requireUser` / `requireCourseOwnership` | Manage lesson media resources (`learningResources`). |
| `/api/content/enroll` | POST | `requireUser` | Enroll student in a published course. |
| `/api/content/progress` | GET, POST | `requireUser` | Persist lesson completion and periodic video watch time without resetting completed state. |
| `/api/content/search` | GET | `requireUser` (Rate Limited) | Full-text PostgreSQL `ilike` search over courses, lessons, and tracks. |
| `/api/content/builder` | POST | `requireMentor` + `requireCourseOwnership` | Validate pre-publish checklist (`validate_publishing`), toggle live state (`publish_course`), save module/lesson, log to `auditLogs`. |

---

## 5. Mentor Success Center (`/api/mentor/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/mentor/stats` | GET | `requireMentor` | Cohort aggregate stats, pending reviews, and active metrics. |
| `/api/mentor/students` | GET | `requireMentor` | Student roster with progress, quiz averages, and risk status. |
| `/api/mentor/submissions` | GET | `requireMentor` | Pending and graded project submissions queue. |
| `/api/mentor/milestones` | GET | `requireMentor` | Submitted and reviewed guided project milestones queue with student/project details and status filter. |
| `/api/mentor/teams` | GET, PATCH | `requireMentor` | Supervise capstone squads, sprint stage, risk status, and mentor feedback. |
| `/api/mentor/messages` | GET, POST | `requireMentor` / `requireUser` | Persistent direct messaging threads between mentors and students. |
| `/api/mentor/calendar` | GET, POST, PATCH, DELETE | `requireUser` / `requireMentor` | Office hours creation, student booking/RSVP, status completion, and cancellation. |
| `/api/mentor/certificates` | GET, POST | `requireMentor` | Review eligible graduates and issue/approve/revoke verifiable certificates. |
| `/api/mentor/announcements` | GET, POST, PATCH | `requireUser` / `requireMentor` | Publish/pin cohort announcements surfacing in student notifications. |
| `/api/mentor/interventions` | GET, POST, PATCH | `requireMentor` | Detect at-risk students (PASS engine), dispatch interventions, and mark resolved. |

---

## 6. AI Engine, Uploads, Search & Automation (`/api/ai/*`, `/api/uploads`, `/api/search`, `/api/automation/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/ai/chat` | GET, POST, DELETE | `requireUser` (Rate Limited) | Socratic tutoring & authoring AI via Gemini/OpenAI/Anthropic or DemoAI fallback. |
| `/api/ai/code-review` | GET, POST | `requireUser` (Rate Limited) | Structured AI code review feedback persisted in `aiCodeReviews`. |
| `/api/search` | GET | `requireUser` (Rate Limited) | Global `Ctrl+K` omnibox search across courses, lessons, projects, mentors, and docs. |
| `/api/uploads` | GET, POST, DELETE | `requireUser` | Magic-byte + MIME-validated (`png/jpeg/webp/gif/pdf`) file uploads tracked in `uploadedAssets`. |
| `/api/automation/events` | POST | `requireUser` / Admin | Dispatch domain events into PostgreSQL workflow triggers and `automationLogs`. |
| `/api/automation/jobs` | GET, POST | `requireAdmin` | Inspect scheduled automation jobs or execute due automation rules. |
| `/api/automation/rules` | GET, PATCH | `requireAdmin` | Inspect or toggle automated workflow rules. |

---

## 7. Admin Governance, Docs Showcase & System Health (`/api/admin/*`, `/api/docs/*`, `/api/health/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/admin/stats` | GET | `requireAdmin` | Platform-wide KPI telemetry and recent audit events. |
| `/api/admin/users` | GET, PATCH | `requireAdmin` | List accounts, filter roles, suspend/activate accounts, or adjust roles. |
| `/api/admin/mentors` | GET, PATCH | `requireAdmin` | Review pending mentor applications and approve/reject. |
| `/api/admin/courses` | GET, PATCH | `requireAdmin` | Platform-wide publish, unpublish, feature, or archive course oversight. |
| `/api/admin/organizations` | GET, POST, PATCH | `requireAdmin` | Manage partner universities, bootcamps, corporate seats, and status. |
| `/api/admin/moderation` | GET, PATCH | `requireAdmin` | Review reported discussions/guilds/projects and approve/hide/warn/dismiss. |
| `/api/admin/broadcasts` | POST | `requireAdmin` | Send global or audience-scoped announcements to active users. |
| `/api/admin/settings` | GET, PATCH | `requireAdmin` | Toggle platform-wide runtime feature flags. |
| `/api/admin/audit` | GET | `requireAdmin` | Paginated, searchable security audit log stream (`auditLogs`). |
| `/api/admin/billing` | GET | `requireAdmin` | Revenue telemetry (MRR, ARR, active paid seats, plan distribution, recent invoices). |
| `/api/admin/health` | GET | `requireAdmin` | Live DB latency, migration count, AI mode, storage mode, billing mode, rate-limit backend, SSE count & memory/uptime. |
| `/api/admin/docs/settings` | GET, PATCH | Public GET / `requireAdmin` PATCH | Retrieve/modify `/docs` visibility window schedule (`June 10–14` default) and showcase team roster. |
| `/api/docs/status` | GET | Public / Session-Aware | Evaluate current `/docs` visibility and return countdown / admin preview flags. |
| `/api/docs/stats` | GET | Public | Live PostgreSQL metrics for students, mentors, courses, submissions, and DB latency. |
| `/api/health/live` | GET | Public | Zero-DB liveness probe returning `{ status: "ok", timestamp, uptimeSeconds }` for containers and load balancers. |
| `/api/health/db` | GET | Public | Database connectivity and migration readiness probe. |

---

## 8. Commercial Billing & Real-Time Streaming (`/api/billing/*`, `/api/realtime/*`)

| Endpoint | Methods | Auth Guard | Notes |
| :--- | :--- | :--- | :--- |
| `/api/billing/plans` | GET | Public | Lists active pricing tiers (`free`, `pro`, `institution`), features, and entitlements. |
| `/api/billing/subscription` | GET | `requireUser` | Fetches active plan, usage meters, invoices, or downloads receipt (`?receiptId=`). |
| `/api/billing/checkout` | POST | `requireUser` (Rate Limited) | Launches Stripe Checkout session or completes deterministic Demo Checkout immediately. |
| `/api/billing/portal` | POST | `requireUser` (Rate Limited) | Cancels, resumes, or switches subscriptions (and opens Stripe Customer Portal when configured). |
| `/api/billing/webhook` | POST | HMAC `Stripe-Signature` | Verifies Stripe webhook signatures and processes billing events idempotently via `billingEvents`. |
| `/api/realtime/stream` | GET | `requireUser` | Authenticated SSE (`text/event-stream`) emitting `notification:new`, `message:new`, `announcement:new`, and `session:qa` with keep-alive heartbeats. |
| `/api/cron/run` | GET, POST | `Bearer <CRON_SECRET>` or `requireAdmin` | Idempotent scheduled maintenance worker: processes queued jobs, creates inactivity interventions, dispatches 24h office-hour reminders, prunes expired tokens/sessions, and logs `cronRuns`. |
