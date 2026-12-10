# QbitX Security Policy, RBAC & Data Privacy Specification

Overview of authentication flows, server-side RBAC enforcement, HTTP/CSP headers, session governance, rate limiting, and user privacy controls.

---

## 1. Authentication & Session Controls
- **Better-Auth Architecture**: Email/password credential accounts stored in PostgreSQL (`users`, `accounts`, `sessions`, `verifications`) using `better-auth/crypto` password hashing (`hashPassword` / `verifyPassword`).
- **Cookie Security**: Signed `HttpOnly`, `SameSite=Lax` session cookies (`better-auth.session_token`, `__Secure-better-auth.session_token`).
- **Active Session Governance (`/api/student/sessions`)**: Users can inspect active signed-in devices (`userAgent`, IP, expiry, `isCurrent`) without exposing session tokens, and revoke individual secondary sessions or sign out all other devices.
- **Credential Rotation (`/api/student/account/password`)**: Requires verifying the existing password before hashing a new password, with optional revocation of other active sessions.
- **Demo Showcase Guard**: Seeded evaluator accounts are blocked (`403`) from destructive self-deletion while `DEMO_MODE !== "false"`.

---

## 2. Authorization & RBAC Route Protection
- **`src/server/auth/session.ts`**: Server route guards (`getServerSession()`, `requireUser()`, `requireRole()`, `requireMentor()`, `requireAdmin()`, `requireOwnership()`) enforce authentication and role authorization on all protected API handlers and block `suspended` or `deleted` accounts.
- **Resource Ownership (`src/server/auth/course-ownership.ts`)**: `requireCourseOwnership()` prevents cross-mentor IDOR mutations across courses, modules, lessons, and assessments (admins exempt).
- **Proxy Protection (`src/proxy.ts`)**: Redirects unauthenticated visitors away from `/student/*`, `/mentor/*`, `/admin/*`, and `/dashboard`, and injects unique `x-request-id` tracing headers.

---

## 3. HTTP Headers, CSP & Web Vulnerability Mitigations
- **Security Headers (`next.config.ts` & `src/proxy.ts`)**:
  - `Content-Security-Policy`: Scoped policy allowing `'self'`, Next.js inline/eval scripts, `blob:` Web Workers for CodingPlayground sandboxes, Google Fonts, YouTube embeds, and Stripe Checkout while blocking `<object>` (`object-src 'none'`) and third-party framing (`frame-ancestors 'self'`).
  - `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Validated File Uploads (`/api/uploads`)**: Strict MIME allowlist (`image/png`, `image/jpeg`, `image/webp`, `image/gif`, `application/pdf`), binary magic-byte header verification, 5 MB limit, and path-traversal sanitization.
- **Rate Limiting (`src/server/http/rate-limit.ts`)**: Sliding-window HTTP `429` (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`) backed by Upstash Redis REST in production or isolated memory in development/tests.
- **Scheduled Cron Security (`/api/cron/run`)**: Protected by constant-time `crypto.timingSafeEqual` verification of `Authorization: Bearer <CRON_SECRET>` or authenticated Admin session (`401` on invalid/missing authorization).

---

## 4. Data Privacy, Export & Safe Anonymization
- **Public Catalog Isolation (`src/server/catalog/public-catalog.ts`)**: Public `/courses/[id]` syllabus queries explicitly select public metadata only—never serialized lesson markdown, coding starter/solution code, or quiz answer keys.
- **Portable Data Export (`/api/student/account/export`)**: Authenticated download of profile, learning progress, workspace notes/bookmarks, certificates, portfolio items, career metrics, invoices, and tickets as a JSON attachment—excluding credential hashes and session tokens.
- **FK-Safe Account Deletion (`/api/student/account`)**: Requires `{ confirmText: "DELETE" }`, cancels active subscriptions, deletes PII/session/credential rows, anonymizes the core user record (`status = "deleted"`) without violating foreign keys, logs to `auditLogs`, and clears auth cookies.
