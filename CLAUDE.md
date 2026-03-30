# PowerVision Backend

EAP case management backend. NestJS 11.x + Fastify + TypeORM 0.3.x + PostgreSQL.

## Commands

```bash
nvm use                         # Node 24.11.1
npm run start:dev               # Dev server (watch mode, auto-sync DB)
npm run build && npm run start:prod
npm test                        # All unit tests (100% coverage enforced)
npm run test:cov                # Coverage report
npm run test:e2e               # E2E tests (currently disabled in CI — fix: Role seed in test DB)
npm run lint                    # ESLint (pre-commit hook)
npm run db:seed                 # Seed roles, permissions, categories
npm run migration:generate      # Generate TypeORM migration
npm run migration:run           # Run pending migrations
./scripts/deploy.sh             # Build + push + deploy to AKS (see workspace CLAUDE.md)
./scripts/deploy.sh --skip-ci --skip-trivy  # Fast deploy (skip lint/test/scan)
```

## Critical Rules

- **NEVER commit agent work artifacts** — see workspace `CLAUDE.md` § "NEVER do these" and `.claude/rules/agent-artifacts.md`
- **NEVER push directly to `main`** — main is updated via PR from `staging` only
- **NEVER hard delete** — all entities use soft delete via `BaseEntity.deletedAt`
- **NEVER skip audit logging** — all mutations MUST call `auditService.log()`
- **NEVER hardcode secrets** — use `configService.get('app.jwtSecret')`, not `process.env`
- **NEVER use @nestjs/schedule** — use BullMQ repeatable jobs (safe across AKS pods)
- **NEVER use Drizzle ORM** — project uses TypeORM exclusively
- **NEVER put PII in logs** — mask emails, names, IDs (SOC 2 + HIPAA)
- **NEVER store secrets in plaintext** — hash tokens (bcrypt/sha256) before DB storage
- **NEVER set `SKIP_OTP=true` in staging or prod** — local dev OTP bypass only (defined in `.env.example`)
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

## Git Workflow & Deployment

- **Git identity**: `mikee.quimson@powervisioneap.com` / `Mikee Quimson` (run `git config` in this repo)
- **CI**: `.github/workflows/ci-cd.yml` — runs lint, test, security scan, build on every push. **CD jobs are disabled** (`if: false`) — deploy via `./scripts/deploy.sh` instead (see workspace CLAUDE.md for full workflow).
- **Sequence**: commit + push your code changes first, then run `./scripts/deploy.sh`.
- **Deploy script auto-commits** `k8s/overlays/<env>/kustomization.yaml` after applying — never skip this.

| Branch | Deploy target | How to update |
|---|---|---|
| `develop` | Dev | Push directly, then `./scripts/deploy.sh` |
| `staging` | Staging (not yet provisioned) | Merge from `develop` |
| `main` | Production (not yet provisioned) | PR from `staging` only |

## Deployment (Azure — Dev only)

Full infra reference: workspace `CLAUDE.md` → Azure Infrastructure · `docs/reference/azure-infrastructure.md`.

## Testing

All unit tests passing with 100% coverage (statements + branches, enforced in `package.json`). E2E tests are **disabled** in CI (`if: false` — TODO: fix register endpoint returning 400 due to missing Role seed in test DB). Run locally with `./scripts/deploy.sh` (spins up Postgres + Redis in Docker).

`SKIP_OTP=true` in `.env` bypasses OTP verification during local testing — **NEVER set in staging or prod**.

- `test/utils/test-helpers.ts` (mock factories), `test/utils/fixtures.ts` (entity factories)
- `Test.createTestingModule` with mock providers, never real DB
- Services need: mock repo + mock audit. Controllers need: mock service.
- Every DTO, controller endpoint, and service method must have tests

## Compliance

SOC 2 Type II, HIPAA, Philippine Data Privacy Act (RA 10173):
- Audit trail on ALL mutations with old/new values
- MFA mandatory, password complexity enforced, account lockout 5 attempts
- Session timeout: admin 15 min · non-admin 30 min (backend JWT expiry 30 min), data retention 7yr, anonymization after 90 days

## Shared Validators

Password rules (regex, messages, min/max lengths) are centralised — **never duplicate them in a DTO**:

```typescript
import { STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH } from 'src/common/validators/password.constants';
```

Used by all 7 password-bearing DTOs and `users.service.ts` (service-layer defence check). The same regex is mirrored in `powervision-web/src/lib/validators.ts` — keep them in sync.

## Docs (read on demand)

- Architecture + entity map: `docs/CODEMAPS/INDEX.md`
- Development patterns: `docs/GUIDES/development.md`
- Setup + env vars: `docs/GUIDES/setup.md`
- API endpoints (208): `docs/API/endpoints.md`
- Code templates: `docs/GUIDES/patterns.md`
