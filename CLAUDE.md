# PowerVision Backend

EAP case management backend. NestJS 11 + Fastify + TypeORM + PostgreSQL.

## Commands

```bash
nvm use                         # Node 24.11.1
npm run start:dev               # Dev server (watch mode, auto-sync DB)
npm run build && npm run start:prod
npm test                        # Run all unit tests
npm run test:cov                # Must maintain 100% coverage
npm run lint                    # ESLint (pre-commit hook runs this automatically)
npm run db:seed                 # Seed roles, permissions, categories
npm run migration:generate      # Generate TypeORM migration
npm run migration:run           # Run pending migrations
```

## Critical Rules

- **NEVER commit agent work artifacts** — audit reports, review summaries, verify scripts, change logs, or any file generated as an agent session side-effect. Delete them before committing. If documentation is worth keeping, write it to `docs/sessions/YYYY-MM-DD-description.md` or use a detailed git commit message. See `.claude/rules/agent-artifacts.md` for full guidance.
- **NEVER push directly to `main`** — main is updated via PR from `staging` only
- **NEVER hard delete** — all entities use soft delete via `BaseEntity.deletedAt`
- **NEVER skip audit logging** — all mutations MUST call `auditService.log()`
- **NEVER hardcode secrets** — use `configService.get('app.jwtSecret')`, not `process.env`
- **NEVER use @nestjs/schedule** — use BullMQ repeatable jobs (safe across AKS pods)
- **NEVER use Drizzle ORM** — project uses TypeORM exclusively
- **NEVER put PII in logs** — mask emails, names, IDs (SOC 2 + HIPAA)
- **NEVER store secrets in plaintext** — hash tokens (bcrypt/sha256) before DB storage
- **ALWAYS extend BaseEntity** for new entities (provides id, audit cols, soft delete)
- **ALWAYS add `@Roles()` or `@Public()`** to every endpoint (guards are global)
- **ALWAYS validate input** with class-validator DTOs (no `enableImplicitConversion`)
- **ALWAYS use config namespace** — `configService.get('app.key')`, not `process.env.X`
- **ALWAYS clone entity before mutation** when logging oldValue in audit trail

## Tech Stack

- **ORM**: TypeORM 0.3.x (NOT Drizzle) — **Database**: PostgreSQL (NOT MSSQL)
- **Cache/Queue**: Redis + BullMQ — **Auth**: JWT + MFA/OTP + Entra ID SSO
- **41 entities**, **27 modules**, **6 Azure integrations**, **5 BullMQ queues** (email, notification, report, scheduled, import)
- Guards (JWT, Roles, Throttle) and interceptors are global — no `@UseGuards` on controllers
- Swagger at `/docs` (not `/api/docs`)

## Git Workflow & CI/CD

- **Single workflow**: `.github/workflows/ci-cd.yml`
- **Deploy only triggers when `package.json` version changes** (CI runs on every push, no bypasses)

| Branch | Deploy target | How to update |
|---|---|---|
| `develop` | Dev | Push directly |
| `staging` | Staging (not yet provisioned) | Merge from `develop` |
| `main` | Production (not yet provisioned) | PR from `staging` only |

## Deployment (Azure — Dev only for now)

- **AKS Cluster**: `powervision-dev-aks` (Standard_B2als_v2, 1 node, 64 GB disk)
- **Namespace**: `powervision`
- **ACR**: `powervisiondevacr.azurecr.io/powervision-backend` (multi-arch: amd64+arm64)
- **Hostname**: `https://powervision-dev-ing.southeastasia.cloudapp.azure.com` (web BFF proxy)
- **Backend is NOT internet-facing** — accessed only via web BFF proxy at `/api/v1/*`
- **Database**: `powervision-dev-postgres.postgres.database.azure.com` (B1ms, user: `app_dev`)
- **Key Vault**: `powervision-dev-kv` (14 secrets, UPPERCASE-WITH-HYPHENS naming)
- **Storage**: `powervisiondevsa`
- **Monthly cost**: ~$53/mo (full stack)
- **Full infra reference**: `docs/reference/azure-infrastructure.md`

> **⚡ Azure Free Tier**: PostgreSQL B1ms is $0/mo under Azure's 12-month free tier
> (750 hrs/mo free). Subscription created Feb 2026, expires ~Feb 2027.
> After expiry, PostgreSQL adds ~$16/mo → total ~$69/mo.
> Budget alert set at $100/mo.

## Testing

**Current state (Sprint 1 complete):** 104 suites / 1,737 tests — all passing, 100% coverage.

- 100% coverage threshold enforced in `package.json` (statements + branches)
- `test/utils/test-helpers.ts` (mock factories), `test/utils/fixtures.ts` (entity factories)
- `Test.createTestingModule` with mock providers, never real DB
- Services need: mock repo + mock audit. Controllers need: mock service.
- Every DTO that has custom validation logic must have a `.spec.ts` file
- Every controller endpoint must be tested in its `.controller.spec.ts`
- Every service method (including edge cases) must be tested in its `.service.spec.ts`

## Compliance

SOC 2 Type II, HIPAA, Philippine Data Privacy Act (RA 10173):
- Audit trail on ALL mutations with old/new values
- MFA mandatory, password complexity enforced, account lockout 5 attempts
- Session timeout: admin roles 15 min · non-admin roles 30 min (enforced client-side; backend JWT expiry 30 min), data retention 7yr (audit logs, sessions), anonymization after 90 days

## Docs (read on demand, not auto-loaded)

- Architecture + entity map: docs/CODEMAPS/INDEX.md
- Development patterns: docs/GUIDES/development.md
- Setup + env vars: docs/GUIDES/setup.md
- API endpoints (208): docs/API/endpoints.md
- Code templates (entity/service/controller/module/test): docs/GUIDES/patterns.md
