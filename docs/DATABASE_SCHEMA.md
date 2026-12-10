# QbitX Database Schema & Data Models

Relational PostgreSQL schema declared with Drizzle ORM in `src/server/db/schema.ts` across migrations `0000` through `0008` (**69 tables total**), supporting Neon Serverless PostgreSQL, Docker PostgreSQL 16, and local PGlite.

---

## 1. Core Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ sessions : authenticates
    users ||--o| studentProfiles : has_student
    users ||--o| mentorProfiles : has_mentor
    users ||--o{ enrollments : enrolls
    users ||--o{ codeSubmissions : executes
    users ||--o{ mockInterviews : attempts
    users ||--o| resumeProfiles : owns
    users ||--o{ uploadedAssets : uploads
    users ||--o{ userSubscriptions : subscribes
    users ||--o{ billingInvoices : billed
    subscriptionPlans ||--o{ userSubscriptions : defines
    users ||--o{ auditLogs : records

    tracks ||--o{ courses : organizes
    courses ||--o{ modules : contains
    modules ||--o{ lessons : contains
    lessons ||--o{ assessments : tests
    lessons ||--o{ learningResources : attaches
    lessons ||--o{ lessonProgress : tracks
    lessons ||--o{ codeSubmissions : stores

    guilds ||--o{ guildMembers : joins
    guilds ||--o{ guildPosts : publishes
    guildPosts ||--o{ guildReplies : threads
```

---

## 2. Complete Inventory of All 69 Drizzle PostgreSQL Tables

### A. Authentication & Profiles (6 Tables)
1. `users` — Primary user records, roles (`student`, `mentor`, `admin`, `super_admin`), status, image, timestamps.
2. `sessions` — Cryptographically signed Better-Auth sessions (`token`, `expiresAt`, IP/user-agent).
3. `accounts` — Credential password hashes and OAuth provider links.
4. `verifications` — Email verification and password reset tokens.
5. `studentProfiles` — University, department, academic year, XP, level, social URLs, track, skills JSON.
6. `mentorProfiles` — Headline, company, expertise tags, CV/verification document URLs, `isApproved` governance flag.

### B. Curriculum & Learning Hierarchy (10 Tables)
7. `tracks` — Curated engineering tracks (`slug`, `title`, `icon`, `isPublished`).
8. `courses` — Courses (`trackId`, `instructorId`, `difficulty`, `version`, `isPublished`, `isFeatured`, `status`).
9. `modules` — Ordered course modules (`courseId`, `orderIndex`).
10. `lessons` — Multi-type lessons (`video`, `reading`, `coding_lab`, `quiz`, `assignment`, `project`, `live_session`, `youtubeVideoId`, `contentMarkdown`, `starterCode`, `solutionCode`, `testCases`).
11. `learningResources` — Lesson attachments (`title`, `url`, `resourceType`, `sizeText`).
12. `enrollments` — Student course enrollments (`progressPercent`, `status`, timestamps).
13. `lessonProgress` — Per-lesson `watchTimeSeconds` and `isCompleted` progress tracking.
14. `assessments` — Quizzes and assignments linked to lessons (`passingScore`, `rubricJson`).
15. `assessmentQuestions` — Quiz question stems, options JSON, `correctOptionIndex`, explanations.
16. `assessmentAttempts` — Graded student quiz/assignment attempts and score history.

### C. Capstone Projects & Mentorship (6 Tables)
17. `projects` — Capstone briefs, tech stack tags, difficulty, starter repositories.
18. `projectMilestones` — Phased deliverable requirements per project.
19. `projectEnrollments` — Active student capstones and milestone progression.
20. `projectSubmissions` — Submitted GitHub repository and live deployment URLs.
21. `projectReviews` — Mentor rubric scores, markdown feedback, and approval status.
22. `mentorshipRequests` — 1:1 student-to-mentor mentorship request queue.

### D. Workspace & AI Interaction (7 Tables)
23. `aiConversations` — Threaded student/mentor AI chat sessions.
24. `aiMessages` — User and assistant turn history per conversation.
25. `aiCodeReviews` — AI evaluation results, scores, and improvement suggestions.
26. `workspaceNotes` — Student private lesson notes with tags and pin flags.
27. `workspaceBookmarks` — Saved lesson/video timestamp bookmarks.
28. `workspaceDiscussions` — Per-lesson questions and live session Q&A threads.
29. `workspaceDiscussionReplies` — Threaded answers on lesson discussions.
30. `codeSubmissions` *(migration `0005`)* — Per-lesson saved coding drafts, Web Worker test counts, and stdout logs.

### E. Community Hub & Cohorts (5 Tables — `0005`)
31. `guilds` — Topic-focused engineering guilds with slugs, descriptions, and icons.
32. `guildMembers` — Many-to-many guild memberships and member roles.
33. `guildPosts` — Community feed posts authored inside guilds.
34. `guildReplies` — Nested replies on guild discussions.
35. `familyCheckins` — Daily student cohort/learning-family progress and mood updates.

### F. Career Launchpad, GitHub & Portfolio (8 Tables)
36. `portfolioItems` — Showcased engineering projects and imported GitHub repositories.
37. `careerGoals` — Tracked student roadmap milestones and completion percentages.
38. `skillAssessments` — Proficiency scores, target scores, verification source, and mentor endorsements.
39. `internshipApplications` — Tracked internship applications (`saved`, `applied`, `interviewing`, `offer`, `rejected`).
40. `githubConnections` — Connected GitHub username, avatar, profile URL, and cached repository snapshot.
41. `certificates` — Issued course/project credentials with unique verification codes.
42. `mockInterviews` *(migration `0005`)* — AI mock interview prompts, student responses, rubric scores, strengths, and improvements.
43. `resumeProfiles` *(migration `0005`)* — Persisted ATS resume template choice, headline, summary, experience JSON, and education JSON.

### G. Mentor Operations, Governance, Automation & Media (18 Tables)
44. `directMessages` — Persistent mentor-student 1:1 direct message history.
45. `officeHourSessions` — Scheduled mentorship office hours, meeting links, student RSVPs, and `reminderSentAt` *(0007)* idempotency timestamp.
46. `announcements` — Cohort announcements with priority and pin flags.
47. `capstoneTeams` — Cohort teams, sprint stages, health status, and mentor guidance.
48. `studentInterventions` — PASS early-warning records for disengaged or at-risk learners.
49. `notifications` — User-facing alert queue delivered to TopNavbar & NoticePanel.
50. `supportTickets` — Help Desk & mentorship support requests.
51. `organizations` — Partner universities, labs, bootcamps, and corporate seat allocations.
52. `moderationReports` — Flagged guild posts, discussions, and project submissions queue.
53. `featureFlags` — Admin-controlled runtime feature switches and `/docs` schedule config.
54. `auditLogs` — Immutable governance trail recording admin/mentor/authoring mutations.
55. `automationRules` — Event-driven trigger-condition-action workflow definitions.
56. `automationJobs` — Scheduled/queued automation task records.
57. `automationLogs` — Audit history of executed automation workflows.
58. `learningEvents` — Workspace telemetry (`lesson_completed`, `quiz_submitted`, `project_submitted`).
59. `uploadedAssets` *(migration `0005`)* — Tracked user-uploaded images and PDFs with verified MIME metadata, byte sizes, and storage URLs.
60. `cronRuns` *(migration `0007`)* — Execution telemetry log for scheduled maintenance cycles (`processedJobs`, `interventionsCreated`, `remindersSent`, `tokensPruned`).

### H. Commercial Billing & Plan Entitlements (4 Tables — `0006`)
61. `subscriptionPlans` — Tier catalog (`free`, `pro`, `institution`), monthly pricing in cents, features list, and typed entitlement quotas (`courses.requiredTier` added in `0007`).
62. `userSubscriptions` — Active Stripe or Demo subscriptions, billing periods, and cancel-at-period-end state.
63. `billingInvoices` — Issued/paid invoice ledger with unique `QBIX` invoice numbers and downloadable receipt links.
64. `billingEvents` — Idempotent Stripe/demo billing event log deduplicated by unique `externalEventId`.

### I. Connected Career Journey, Project Milestones & Collaborative Squads (5 Tables — `0008`)
65. `careerRoleBlueprints` — Structured target engineering roles (`requiredSkills`, `academicPrerequisites`, recommended courses and projects).
66. `studentMilestoneProgress` — Per-student guided project milestone checklist state, GitHub PR URLs, and mentor rubric feedback.
67. `capstoneTeamMembers` — Relational team memberships (`teamId`, `userId`, role) synced with `capstoneTeams`.
68. `capstoneTeamTasks` — Collaborative sprint Kanban task board (`todo`, `in_progress`, `in_review`, `done`, assignee, PR link).
69. `peerReviews` — Teammate code/submission reviews, star ratings, and constructive engineering feedback.
