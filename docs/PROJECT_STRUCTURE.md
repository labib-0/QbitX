# QbitX Project Structure & Flat Documentation Layout

```text
QbitX/
├── .github/workflows/ci.yml    # GitHub Actions CI quality & E2E gate
├── Dockerfile                  # Multi-stage Next.js standalone image
├── docker-compose.yml          # PostgreSQL 16 + auto-migrate + app stack
├── next.config.ts              # Conditional standalone output, image hosts, security headers
├── docs/                       # Strictly flat platform documentation (no subdirectories)
│   ├── README.md
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── ARCHITECTURE_DECISIONS.md
│   ├── DATABASE_SCHEMA.md
│   ├── DATABASE_OPERATIONS.md
│   ├── API_DOCUMENTATION.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── FEATURE_MATRIX.md
│   ├── RBAC.md
│   ├── SECURITY.md
│   ├── TESTING.md
│   ├── CHANGELOG.md
│   ├── RELEASE_HISTORY.md
│   └── ROADMAP.md
├── e2e/                        # Playwright Desktop Chrome & Mobile E2E tests
├── public/                     # Compressed brand logos & gitkept local upload store
└── src/
    ├── proxy.ts                # Next.js 16 edge proxy (auth redirects, security headers, x-request-id)
    ├── hooks/                  # Client React hooks (useRealtimeEvents SSE client)
    ├── app/                    # App Router pages, global-error, portal loading skeletons & API routes
    ├── components/             # Student, Mentor, Admin dashboards, Workspace, Career & Search UI
    ├── server/                 # Server-only modules: auth, billing, db, email, http, observability, realtime, storage
    ├── services/               # AI multi-provider adapters & domain automation engine
    └── tests/                  # Vitest unit & integration test suites
```
