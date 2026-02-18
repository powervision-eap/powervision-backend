# Changelog

All notable changes to the PowerVision Backend will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.4] - 2026-02-18

### Added
- **Azure Cache for Redis (prod)** — production uses managed Azure Redis; in-cluster Redis scaled to 0
- **TLS on dev ingress** — cert-manager TLS for HIPAA compliance across all environments
- **Egress network policies** — restrict outbound traffic to known Azure services only
- **Topology spread for staging** — zone-aware pod scheduling (`ScheduleAnyway`)
- **Prometheus metrics endpoint** — `GET /metrics` with `prom-client` (HTTP duration, request count, auth failures, queue jobs)
- **preStop lifecycle hook** — 5s drain for zero-downtime rolling deploys on AKS
- **Application Insights in Key Vault** — connection string synced from Key Vault via CSI driver
- **Azure Front Door + WAF (prod)** — OWASP 3.2, Bot Manager, rate limiting, FDID header validation
- **CI/CD security scanning** — `npm audit` gate + Trivy container image scan
- **Pod Security Standards** — namespace enforces `restricted` PSS profile
- **DB setup script** — `scripts/db-setup-users.sql` for least-privilege roles
- **Azure best practices docs** — `docs/azure-best-practices.md` (17 sections)
- `CHANGELOG.md`

### Changed
- **Least-privilege DB users** — `pgadmin` replaced with `app_dev`, `app_staging`, `app_prod`
- **Swagger restricted to dev** — `isDev` changed from `!== 'production'` to `=== 'development'`; staging no longer exposes `/docs`
- **Key Vault cache TTL** — reduced from 5 minutes to 60 seconds for faster secret rotation

### Fixed
- `HealthModule` — removed invalid controller export (NestJS auto-exposes controllers)
- Session boundary test — added 1s buffer to prevent CI timing race
- `npm audit` — resolved `fast-xml-parser` (HIGH) and `ajv` (moderate) vulnerabilities

## [0.2.3] - 2026-02-17

### Added
- **UserSession creation in `issueTokens()`** — fixes 401 errors; `SessionActivityGuard` now has session records to validate
- `parseExpiry()` helper — converts JWT expiry strings (e.g., `7d`) to milliseconds
- Unit tests for `ThrottleBehindLoginGuard` test-env bypass
- Unit tests for `parseExpiry()` and `UserSession` creation

### Changed
- **`synchronize: true` for test env** — allows E2E tests to auto-create DB tables in CI
- **`GlobalExceptionFilter`** — shows error details in non-production environments (`!isProduction`)
- **`ThrottleBehindLoginGuard`** — bypasses rate limiting when `NODE_ENV=test`
- **E2E config** — `maxWorkers: 1`, `testTimeout: 60000` for stable CI runs

### Fixed
- Eliminated all 125 ESLint warnings across 24 files (`@typescript-eslint/no-explicit-any`, `no-unsafe-*`)
- `ImportJobError` interface replaces `Record<string, any>[]` throughout import pipeline
- `JwtService.verify<T>()` generic replaces `as any` casts
- All E2E tests passing (auth, booking, profile, reports)

## [0.2.2] - 2026-02-16

### Added
- Initial CI/CD pipeline with GitHub Actions
- Kubernetes manifests (Kustomize base + overlays)
- Azure integrations (Key Vault, Blob, Email, SignalR, Notification Hubs)
- BullMQ job processing with dead-letter queue
- Application Insights telemetry
- Multi-stage Docker build
