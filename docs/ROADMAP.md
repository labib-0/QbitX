# QbitX Product Engineering Roadmap

## 1. Completed Platform Milestones

- [x] **Phases 1–15 (Baseline & `/docs` Showcase)**: Multi-role Auth (Better-Auth + Demo Login), Distraction-Free Workspace, Mentor Success Center, Admin Console, LaTeX CV Export, Certificate Registry (`/verify-certificate`), Public Portfolios (`/portfolio/[username]`), and Scheduled `/docs` Showcase.
- [x] **Phases 16–18 (Full-Stack Persistence, Authoring Studio & Security)**: 59-table PostgreSQL migrations (`0004`–`0005`), multi-provider LLM adapters (`AIProviderFactory`), Guilds & Learning Family, CodingPlayground Web Worker sandbox, AI Mock Interviews, End-to-End Mentor Course Authoring (`requireCourseOwnership`), Resend/SMTP email, magic-byte `/api/uploads`, HTTP 429 rate limiting, and GitHub Actions CI (`0` TypeScript/ESLint errors or warnings).
- [x] **Phase 19 (Commercial Release Readiness — v1.5.0)**:
  - Subscription plans, user subscriptions, invoices, webhook deduplication (`0006` -> **63 tables**), Stripe + Demo Checkout, and plan entitlement checks (`checkEntitlement`).
  - Authenticated SSE real-time stream (`/api/realtime/stream`) + `useRealtimeEvents` hook across Notifications, Announcements, Direct Messaging, and Live Session Q&A.
  - Pluggable S3/R2/MinIO + Local storage provider, optional Upstash Redis distributed rate limiting, structured JSON observability (`x-request-id`), `global-error.tsx` & portal `loading.tsx` boundaries, compressed brand logos, WCAG dialog/drawer focus handling, and VPS/Docker Compose deployment bundle.

---

## 2. Future Post-Launch Enhancements

1. **Multi-Seat Institution Self-Serve Invites**: Organization bulk CSV invite workflows tied to `University & Guild` plan seat quotas.
2. **Automated Webhook-Driven GitHub Grading**: GitHub App PR webhooks triggering automated Vitest grading pipelines on capstone repos.
3. **Mobile Progressive Web App (PWA)**: Offline lecture note caching and background push notifications.
