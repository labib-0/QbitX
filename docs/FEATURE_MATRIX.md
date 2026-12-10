# QbitX Platform Feature & Role Permission Matrix

Synchronized against server-side route guards in `src/server/auth/session.ts`, `src/server/auth/course-ownership.ts`, and plan quotas in `src/server/billing/index.ts`.

| Platform Capability | Public / Guest | Student (`student`) | Mentor (`mentor`) | Admin (`admin` / `super_admin`) |
| :--- | :---: | :---: | :---: | :---: |
| **Public Course Catalog, Syllabus & Mentor Directory** | ✅ (`/courses`, `/courses/[id]`, `/mentors`) | ✅ | ✅ | ✅ |
| **View `/docs` Pitch Deck & Whitepaper** | Scheduled Window / Override | Scheduled Window / Override | Scheduled Window / Override | Always (Admin Override) |
| **Account Sessions, Password Rotation, JSON Export & Safe Deletion** | ❌ | ✅ (`Settings`) | ✅ | ✅ (Protected in Demo) |
| **Export Public LaTeX CV & View `/portfolio/[username]`** | ✅ | ✅ | ✅ | ✅ |
| **View Public Subscription Pricing Plans (`/api/billing/plans`)** | ✅ | ✅ | ✅ | ✅ |
| **Self-Serve Plan Checkout, Portal & Invoice Receipts** | ❌ | ✅ | ✅ | ✅ |
| **Real-Time Notifications, DMs, Announcements & Q&A (SSE)** | ❌ | ✅ | ✅ | ✅ |
| **Browse & Search Published Courses (`Ctrl+K`)** | Partial | ✅ | ✅ | ✅ |
| **Interactive Video Resume & Live Session RSVP/Q&A** | ❌ | ✅ | ✅ | ✅ |
| **Career Diagnostic, CS-to-Industry Bridge & Readiness Loop** | ❌ | ✅ (`/onboarding`, `/api/student/journey`) | Read Student Progress | ✅ |
| **Context-Aware AI Tutor (Explain / Socratic Debug / Review / Career)** | ❌ | ✅ (Tier Quota) | ✅ | ✅ (Unlimited) |
| **Guided Project Milestones & Collaborative Engineering Squads** | ❌ | ✅ (`Projects`, `My Team`) | Supervise, Review Milestones & Endorse Skills | ✅ |
| **Intelligent Mentor Matching & Match Transparency** | Directory Preview | ✅ (`/api/mentors/recommended`) | Ranked by Fit & Availability | ✅ |
| **24/7 Multi-Provider Socratic AI Mentor & Mock Interviews** | ❌ | ✅ (Tier Quota) | ✅ | ✅ (Unlimited) |
| **Join Guilds, Publish Posts & Cohort Check-Ins** | ❌ | ✅ | ✅ | ✅ |
| **Flag Content to Moderation Queue** | ❌ | ✅ | ✅ | ✅ |
| **Career Suite: Roadmaps, Skills, Internships, Resume Builder** | ❌ | ✅ | ✅ | ✅ |
| **GitHub Repo Sync & Portfolio Import** | ❌ | ✅ | ✅ | ✅ |
| **Upload Profile Pictures & Course Media (`S3` or `Local`)** | ❌ | ✅ | ✅ | ✅ |
| **Author Courses, Modules, Lessons, Quizzes & Rubrics (Owned Only)** | ❌ | ❌ | ✅ (`requireCourseOwnership`) | ✅ (Global) |
| **Validate & Publish/Unpublish Courses (Audit-Logged)** | ❌ | ❌ | ✅ (`requireCourseOwnership`) | ✅ (Global) |
| **Grade Capstone & Milestone Submissions + Issue Verified Certificates** | ❌ | ❌ | ✅ (`/mentor/assignments?tab=milestones`) | ✅ |
| **Office Hours Calendar, Direct Messages & PASS Early Interventions** | ❌ | Book / Reply Only | ✅ Full Schedule | ✅ |
| **Approve Mentors & Manage Partner Organizations** | ❌ | ❌ | ❌ | ✅ |
| **Manage All User Accounts, Courses & Moderation Queue** | ❌ | ❌ | ❌ | ✅ |
| **Inspect Commercial Revenue (MRR/Invoices) & Runtime Health** | ❌ | ❌ | ❌ | ✅ |
| **Schedule `/docs` Visibility Window & Feature Flags** | ❌ | ❌ | ❌ | ✅ |
| **Trigger Automation Rules, Scheduled Jobs & Maintenance Cron** | ❌ | ❌ | ❌ | ✅ (`/api/cron/run`) |
