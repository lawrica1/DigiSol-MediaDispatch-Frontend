# DigiSol MediaDispatch — Frontend

> Frontend of MediaDispatch: `apps/web` (Next.js), `apps/desktop` (Tauri) and a web-only slice of two shared packages (`@md/core`: modules, roles, password limits; `@md/creative-library`: browser renderer, shared document code, assets). The API, worker, database, infra and the full shared packages live in [DigiSol-MediaDispatch-Backend](https://github.com/lawrica1/DigiSol-MediaDispatch-Backend); keep the two slices in sync with it. Production image: `docker build --target web .`. Web E2E tests start the backend from a built backend checkout next to this one (or `BACKEND_DIR`). The layout table below describes the original combined repo.

Multi-tenant social publishing platform for DigiSol Group (internal marketing first, client campaigns through DigiSol Ad Studio second).
Specification: design pack v1.0 (SDD, DID, UM, 132 screens). Build plan: `docs/plan/PHASE-3-BUILD-PLAN.md`.

**Status: sub-phases 3.1 to 3.6 built** (foundation, publishing, Creative Studio, plan/engage/measure, money/messaging/AI/SEO,
admin and desktop). All 22 modules and 132 tabs have working screens in English and French. Sub-phase 3.7 (hardening, load tests,
more browsers) is next.

## Layout

| Path | What |
|---|---|
| `apps/api` | Express 5 API: auth (Argon2id, TOTP, WebAuthn, Google/Microsoft/Facebook), RBAC, all module routes, signed webhooks; OpenAPI 3.1 at `/api/docs` |
| `apps/web` | Next.js 16 web app: CoreSuite layout, EN/FR, light/dark, low-bandwidth mode; Playwright + axe tests in `e2e/` |
| `apps/worker` | BullMQ worker: publishing, media and render, engage, growth and admin queues |
| `apps/desktop` | Tauri 2 desktop app (Windows, macOS, Linux); see `apps/desktop/README.md` |
| `packages/core` | Shared rules: roles and permissions, the 22 modules and 132 tabs, errors, money |
| `packages/db` | Prisma schema (97 tables), migrations with row-level security, seed |
| `packages/{connectors,preflight,publishing}` | Platform connectors with sandbox platforms, Preflight rules, publishing executor |
| `packages/{creative-library,studio,media}` | Template library, Creative Studio engine, media storage and scanning |
| `packages/engage` | Campaigns, calendar, approvals, inbox, analytics and notification rules |
| `packages/{payments,sms,ai-gateway,seo,growth}` | Payments, SMS, AI gateway, SEO crawler and their shared logic |
| `packages/admin` | API keys, signed webhooks, feature flags, admin network checks, data export and deletion |
| `packages/config` | Shared ESLint and TypeScript presets |
| `infra/` | `docker-compose.dev.yml`, `scripts/db-roles.sh`, `scripts/ci-local.sh` |
| `docs/` | Plan, research, ADRs, security register, OpenAPI, verification reports |

## Run it locally

Needs Node 26 LTS, pnpm 12 and Docker.

```bash
cp .env.example .env            # then fill MASTER_KEY and JWT_SECRET: openssl rand -base64 32
pnpm install
pnpm infra:up                   # PostgreSQL 16 + TimescaleDB, Redis, Meilisearch, Loki, Mailpit, SeaweedFS (S3), ClamAV
pnpm build
set -a; . ./.env; set +a
pnpm db:migrate && infra/scripts/db-roles.sh && pnpm db:seed
pnpm dev                        # web http://localhost:3000, API http://localhost:4000, mail http://localhost:8025
```

The seed creates the "DigiSol Group" organisation with its 10 internal workspaces, the fictional client workspace "Mboa Foods SARL",
and "Mboa Foods SARL · sample data" (90 days of sample figures, campaigns, inbox conversations, a waiting approval and a boost) so
Campaigns, Analytics and the Inbox can be tried at once. Its channels are samples with no account behind them: replies there are refused.
Demo users (`owner@`, `admin@`, `manager@`, `creator@`, `community@`, `analyst@demo.example.com`) are created only when `SEED_PASSWORD`
is set; a Super Admin only when `SEED_SUPERADMIN_EMAIL` is set. Owners and admins are asked to set up two-step sign-in on first sign-in.
Each internal workspace starts with the "DigiSol Brand Atlas v1.0" brand kit.

Creative Studio (3.3): uploads go straight from the browser to storage (SeaweedFS on :8333 in development), so `MEDIA_ORIGINS` must
list the storage origin. The worker (`apps/worker`) scans every upload with ClamAV before anything else reads it, renders exports
with the released template renderer in headless Chromium (`PW_CHROMIUM_PATH` or Playwright's Chromium), and signs AI media with
C2PA. See `docs/adr/0009-creative-studio-rendering.md` and `docs/adr/0010-media-storage-and-scanning.md`.

Plan, engage and measure (3.4): replies, inbox and insights sync, reports, recurring posts, reminders and digests run in the worker
(`md-engage` queue). Boosts never spend money in this version (`ADS_MODE=sandbox`). Client review links open at
`PUBLIC_WEB_URL/review/<token>` without an account. See `docs/adr/0011-plan-engage-measure.md`.

Money, messaging, AI and SEO (3.5): payments (Campay, Fapshi, Stripe), SMS (Africa's Talking, Twilio), the AI gateway and the SEO
crawler all run in `sandbox` mode unless set otherwise, and production refuses sandbox. In sandbox no money moves, no SMS is sent and
no paid AI or search data is used; card checkouts open the in-app test page `/<locale>/billing/sandbox-checkout`. Invoice PDFs, SMS
broadcasts, payment reconciliation, crawls and rank checks run in the worker (`md-growth` queue). Settings are listed in
`.env.example`. See `docs/adr/0012-money-messaging-ai-seo.md`.

Admin and desktop (3.6): Security & Audit (login activity, threat events, API keys, data export and deletion with a certificate),
Settings (workspace, language and region, integrations, signed webhooks, developer API) and the Super Admin console. The console
needs a session signed in with a security key and `ADMIN_ACCESS=cloudflare` or `cidr` (production refuses `off`). Desktop
installers are built from `apps/desktop`. See `docs/adr/0013-admin-and-desktop.md`.

## Test

```bash
pnpm lint && pnpm typecheck
pnpm test                       # unit tests with coverage
pnpm test:integration           # real PostgreSQL: RLS attack tests, auth, team, security keys (TEST_PG_ADMIN_URL)
pnpm --filter @md/web test:e2e  # browser: every screen, accessibility (axe), EN/FR, themes, phone width, Studio wizard (< 5 min), approvals to client review, inbox reply, MoMo and card checkout
infra/scripts/ci-local.sh       # the whole CI pipeline, logs in ci-reports/
```

## Security notes

- Tenants are isolated by PostgreSQL row-level security; see `docs/adr/0002-tenant-isolation-rls.md`.
- The few places that bypass it are listed in `docs/security/SYSTEM-ROLE-USES.md`, and a test fails if a new one appears.
- Secrets live in `.env` locally and Docker secrets in production; never in the repository. `.env` is git-ignored.
