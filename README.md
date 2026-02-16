# PowerVision Backend

Employee Assistance Program (EAP) case management system - REST API

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | NestJS 11 + Fastify |
| Language | TypeScript 5.4 (strict mode) |
| ORM | TypeORM 0.3.x |
| Database | PostgreSQL 16 |
| Cache/Queue | Redis 7 + BullMQ |
| Auth | JWT + MFA/OTP, Entra ID SSO (CMS) |
| Cloud | Microsoft Azure (20 services) |
| Container | Docker + Azure Kubernetes Service |
| CI/CD | GitHub Actions |
| Runtime | Node.js 24.11.1 |

## Quick Start

### With Docker Compose (recommended)

```bash
cp .env.example .env          # Configure environment
docker compose up              # PostgreSQL + Redis + App
```

### Manual Setup

```bash
nvm use                        # Node 24.11.1
npm install                    # Install dependencies
cp .env.example .env           # Configure environment
npm run start:dev              # Dev server at http://localhost:3000
```

Swagger docs: [http://localhost:3000/docs](http://localhost:3000/docs)

## Commands

```bash
# Development
npm run start:dev              # Dev server (watch mode, auto-sync DB)
npm run build                  # Production build
npm run start:prod             # Production server

# Testing
npm test                       # 1,287 unit tests, 84 suites
npm run test:cov               # Coverage report (100% enforced)
npm run test:e2e               # 101+ E2E tests (5 suites)

# Load Testing (requires k6)
npm run load-test:all          # Run all load tests
npm run load-test:dashboard    # Dashboard (100 concurrent users)
npm run load-test:auth         # Auth endpoints (100 concurrent users)

# Code Quality
npm run lint                   # ESLint with auto-fix
npm run lint:check             # ESLint (CI, no fix)
npm run typecheck              # tsc --noEmit
npm run format:check           # Prettier check

# Database
npm run db:seed                # Seed roles, permissions, categories
npm run migration:generate     # Generate TypeORM migration
npm run migration:run          # Run pending migrations
npm run migration:revert       # Revert last migration
```

## Architecture

```
src/
├── main.ts                  # Fastify bootstrap + Swagger + Helmet + CORS
├── app.module.ts            # Root module (26 feature modules)
├── config/                  # registerAs('namespace') config pattern
│   ├── app.config.ts        # JWT, throttle, CORS, env
│   ├── database.config.ts   # PostgreSQL connection
│   ├── redis.config.ts      # Redis connection
│   └── azure.config.ts      # Azure service credentials
├── database/
│   ├── entities/            # 42 TypeORM entities (31 extend BaseEntity)
│   ├── migrations/          # TypeORM migrations (FK + UNIQUE constraints)
│   ├── seeds/               # Role, permission, category seed data
│   └── data-source.ts       # TypeORM data source for migrations
├── modules/                 # 26 feature modules
│   ├── auth/                # CMS auth (JWT + MFA + Entra ID SSO)
│   ├── mobile-auth/         # Mobile auth (JWT + OTP)
│   ├── users/               # System user management
│   ├── accounts/            # EAP client accounts + contracts + POCs
│   ├── employees/           # Employee directory + onboarding
│   ├── cases/               # Case management + case notes
│   ├── sessions/            # Session scheduling + attendance
│   ├── providers/           # Counselor profiles + availability
│   ├── hotline/             # 24/7 hotline call logging
│   ├── critical-cases/      # Risk flagging + safety plans
│   ├── assessments/         # WOS/GAD-7/PHQ-9 assessments
│   ├── booking/             # Mobile appointment booking
│   ├── chat/                # Real-time messaging (SignalR)
│   ├── notifications/       # Push notifications
│   ├── profile/             # Mobile employee self-service
│   ├── surveys/             # Post-session satisfaction surveys
│   ├── reports/             # Analytics dashboards + exports
│   ├── import/              # Bulk CSV/XLSX employee import
│   ├── export/              # Data export (CSV/XLSX/PDF)
│   ├── roles/               # Dynamic RBAC role management
│   ├── category-sets/       # Problem category configuration
│   ├── content/             # FAQs + EAP scope info
│   ├── email-templates/     # Handlebars email templates
│   ├── audit/               # Immutable audit trail (SOC 2)
│   └── otp/                 # OTP generation + verification
├── common/                  # Shared infrastructure
│   ├── decorators/          # @Public, @Roles, @CurrentUser, @ApiPaginated
│   ├── guards/              # JwtAuthGuard, RolesGuard, ThrottleBehindLoginGuard
│   ├── interceptors/        # Logging, response transform, cache
│   ├── filters/             # Global exception filter
│   ├── pipes/               # ParseUuidPipe
│   └── dto/                 # PaginationDto, PaginatedResponseDto, SortDto
├── integrations/            # Azure SDK wrappers
│   ├── azure-blob/          # File storage (Blob Storage V2)
│   ├── azure-email/         # Email/SMS (Communication Services)
│   ├── azure-keyvault/      # Secrets (Key Vault)
│   ├── azure-signalr/       # Real-time chat (SignalR)
│   ├── azure-notification-hubs/  # Push notifications
│   └── outlook/             # Calendar sync (Microsoft Graph)
└── infrastructure/          # Background processing
    ├── redis/               # Cache module (ioredis)
    └── queue/               # BullMQ queues + processors
        ├── processors/      # email, notification, import, report, scheduled
        └── dead-letter.service.ts  # Failed job sink (Azure Queue Storage)
```

## Testing

| Type | Count | Coverage |
|------|-------|----------|
| Unit Tests | 1,287 tests (84 suites) | 100% statements, branches, functions, lines |
| E2E Tests | 101+ tests (5 suites) | Auth, booking, reports, profile, files |
| Load Tests | 4 k6 scripts | Dashboard, booking, reports, auth |

```bash
npm test                       # Unit tests
npm run test:e2e               # E2E tests
npm run load-test:all          # Load tests (requires k6)
```

## Features

- **Authentication** - JWT + MFA/OTP, Entra ID SSO for CMS staff, custom auth for mobile
- **Authorization** - Dynamic RBAC with per-module CRUD permissions
- **Case Management** - Full lifecycle: intake, assignment, sessions, notes, resolution
- **Provider Network** - Counselor profiles, availability, scheduling, caseload management
- **Hotline Portal** - Call logging, employee lookup, quick registration, case linking
- **Critical Cases** - Risk flagging, safety plans, crisis notifications, dashboard
- **Mobile Backend** - Registration, booking, chat, assessments, push notifications, profile
- **Reports** - Utilization, engagement, HR dashboard, account listing, PDF/Excel export
- **Bulk Operations** - CSV/XLSX employee import, async data export
- **Assessments** - WOS, GAD-7, PHQ-9 with scoring engine and risk levels
- **Background Jobs** - BullMQ queues for email, notifications, imports, reports
- **Audit Trail** - Immutable logging of all mutations for SOC 2 compliance
- **Caching** - Redis-backed global caching with 5-minute TTL
- **Database Integrity** - 45 foreign key constraints, UNIQUE constraints on business keys

## Security

- JWT with short-lived tokens (15min access, 7d refresh)
- MFA mandatory for login (OTP via email/SMS)
- Password: 8+ chars with complexity requirements
- Account lockout after 5 failed attempts (15min)
- Session timeout: 30min inactivity
- Role-based access control (RBAC) with dynamic permissions
- Rate limiting (100 req/min configurable)
- Helmet.js security headers
- Input validation (class-validator) on all endpoints
- Handlebars HTML escaping on email templates
- URL parameter encoding on external API calls
- Soft delete only (no hard deletes)
- Audit trail on all data mutations

## Compliance

- **SOC 2 Type II** - Security, Availability, Confidentiality
- **HIPAA** - Health Information Privacy (EAP data is PHI)
- **Philippine Data Privacy Act (RA 10173)** - Data protection
- Data retention: employee records 5yr, sessions 7yr, audit logs 3yr
- Deleted accounts anonymized after 90 days

## Documentation

### Development

- [Setup Guide](docs/GUIDES/setup.md) - Installation and configuration
- [Development Guide](docs/GUIDES/development.md) - Coding patterns and workflows
- [Architecture](docs/CODEMAPS/INDEX.md) - System architecture and entity map
- [API Reference](docs/API/endpoints.md) - 167 endpoints documented
- [Migration Guide](docs/GUIDES/MIGRATION_GUIDE.md) - Database migration and rollback procedures
- Swagger UI at `/docs` when running

### Testing

- [Load Testing Guide](docs/GUIDES/LOAD_TESTING.md) - k6 load test usage and baselines
- [Penetration Testing Plan](docs/security/PENETRATION_TESTING.md) - OWASP methodology

### Operations

- [Backup & Recovery](docs/operations/BACKUP_RECOVERY.md) - Azure PostgreSQL backup strategy
- [Disaster Recovery](docs/operations/DISASTER_RECOVERY.md) - RTO <1hr, RPO <15min runbook
- [DLQ Recovery](docs/operations/DLQ_RECOVERY.md) - Dead letter queue recovery procedures

## CI/CD

GitHub Actions pipeline runs on every PR and push to `main`:

```
Lint + Typecheck + Format → Unit Tests (100% coverage)
                          → E2E Tests (PostgreSQL + Redis)
                          → Build → Docker Image (main only)
```

## Deployment

### Azure Resources (Development)

**Resource Group**: `powervision-dev-rg` | **Region**: Southeast Asia | **Naming**: `powervision-dev-*`

| Resource | Name | Purpose |
|----------|------|---------|
| AKS | powervision-dev-aks | Container orchestration (B2s_v2, 1 node) |
| ACR | powervisiondevacr | Docker image registry |
| PostgreSQL | powervision-dev-postgres | Primary database (Flexible Server) |
| Redis | In-cluster (redis:7-alpine) | Cache + BullMQ queues |
| Key Vault | powervision-dev-kv | Secret management (purge protection, RBAC) |
| Storage | powervisiondevsa | Blob storage (uploads, exports, backups) |
| App Insights | powervision-dev-appinsights | APM + telemetry |
| Log Analytics | powervision-dev-logs | Centralized logging |
| VNet | powervision-dev-vnet | Network isolation (aks-subnet, db-subnet) |
| NSG | powervision-dev-aks-nsg | Network security rules |
| Alert Rules | powervision-dev-critical-alerts | Critical monitoring alerts |

### Architecture

```
                    Internet
                       |
              [Nginx Ingress Controller]
              (20.43.157.128:80)
                       |
            ┌──────────┴──────────┐
            |   AKS Cluster       |
            |   (B2s_v2, 1 node)  |
            |                     |
            |  ┌───────────────┐  |     ┌──────────────────────┐
            |  | Backend Pod   |──|────>| PostgreSQL Flexible   |
            |  | (NestJS)      |  |     | powervision-dev-postgres|
            |  └───────┬───────┘  |     └──────────────────────┘
            |          |          |
            |  ┌───────┴───────┐  |     ┌──────────────────────┐
            |  | Redis Pod     |  |     | Key Vault             |
            |  | (7-alpine)    |  |     | powervision-dev-kv    |
            |  └───────────────┘  |     └──────────────────────┘
            |                     |
            └─────────────────────┘     ┌──────────────────────┐
                       |                | Blob Storage          |
                       └───────────────>| powervisiondevsa      |
                                        └──────────────────────┘
```

### AKS Deployment

```bash
# Build and push image
az acr login --name powervisiondevacr
docker build -t powervisiondevacr.azurecr.io/powervision-backend:latest .
docker push powervisiondevacr.azurecr.io/powervision-backend:latest

# Deploy to AKS
az aks get-credentials --resource-group powervision-dev-rg --name powervision-dev-aks
kubectl apply -f k8s/ -n powervision

# Verify
kubectl get pods -n powervision
curl http://20.43.157.128/api/health
```

Backend runs in `powervision` namespace with nginx ingress at `http://20.43.157.128`.

### Health Check

```bash
curl http://20.43.157.128/api/health
# {"data":{"status":"healthy","version":"0.1.0",...}}
```

## Docker

```bash
# Local development (recommended)
docker compose up

# Production build
docker build -t powervision-backend:latest .
docker run -p 3000:3000 --env-file .env powervision-backend:latest
```

## License

Proprietary - PowerVision EAP
