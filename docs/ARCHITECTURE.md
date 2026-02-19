# PowerVision EAP — Architecture Reference

**Version**: 1.0
**Date**: 2026-02-19
**Environments**: Dev (active) · Staging (future) · Production (future)

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Technology Stack](#2-technology-stack)
3. [Repository Structure](#3-repository-structure)
4. [Frontend Architecture (Next.js)](#4-frontend-architecture-nextjs)
5. [Backend Architecture (NestJS)](#5-backend-architecture-nestjs)
6. [Azure Infrastructure](#6-azure-infrastructure)
7. [Kubernetes Architecture](#7-kubernetes-architecture)
8. [Networking & Traffic Flow](#8-networking--traffic-flow)
9. [CI/CD Pipeline](#9-cicd-pipeline)
10. [Security Architecture](#10-security-architecture)
11. [Environment Comparison](#11-environment-comparison)
12. [Cost Summary](#12-cost-summary)

---

## 1. System Overview

PowerVision EAP (Employee Assistance Program) is a full-stack case management platform for mental health service delivery. The system consists of three components:

```
┌─────────────────────────────────────────────────────────────┐
│                      BROWSER / CLIENT                       │
│                                                             │
│  ┌───────────────┐    ┌──────────────┐   ┌──────────────┐  │
│  │   Login/Auth   │    │  Dashboard    │   │   Reports    │  │
│  │   (4 pages)    │    │  (75 pages)   │   │  (7 pages)   │  │
│  └───────────────┘    └──────────────┘   └──────────────┘  │
└─────────────────────────┬───────────────────────────────────┘
                          │ HTTPS (port 80/443)
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    AZURE AKS CLUSTER                        │
│  ┌──────────────────────────────────────────────────────┐   │
│  │                powervision namespace                  │   │
│  │                                                      │   │
│  │  ┌────────────┐   ┌─────────────┐   ┌────────────┐  │   │
│  │  │  Next.js    │──▶│  NestJS     │──▶│  Redis     │  │   │
│  │  │  Web (BFF)  │   │  Backend    │   │  (in-K8s)  │  │   │
│  │  │  :3000      │   │  :3000      │   │  :6379     │  │   │
│  │  └────────────┘   └──────┬──────┘   └────────────┘  │   │
│  │                          │                           │   │
│  └──────────────────────────┼───────────────────────────┘   │
└─────────────────────────────┼───────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
  ┌──────────────┐  ┌──────────────┐    ┌──────────────┐
  │  PostgreSQL   │  │  Blob Storage │    │  Azure       │
  │  Flexible     │  │  (LRS)       │    │  SignalR      │
  │  Server       │  │              │    │  (Free F1)    │
  └──────────────┘  └──────────────┘    └──────────────┘
```

---

## 2. Technology Stack

### Frontend
| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 14.2.x |
| Language | TypeScript | 5.x |
| UI Library | React | 18.3.x |
| Styling | Tailwind CSS | 3.4.x |
| Components | Radix UI (15 packages) | Latest |
| Variants | CVA (class-variance-authority) | 0.7.x |
| State | Zustand | 4.x |
| HTTP | Axios | 1.x |
| Real-time | @microsoft/signalr | 8.x |
| Fonts | Philosopher (display), Roboto (body) | Google Fonts |
| Testing | Jest + React Testing Library | 29.x / 14.x |
| Runtime | Node.js | 24.11.1-alpine |

### Backend
| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | NestJS | 11.x |
| Language | TypeScript | 5.x |
| ORM | TypeORM | 0.3.x |
| Database | PostgreSQL | 15 |
| Cache | Redis (in-cluster) | 7-alpine |
| Queue | BullMQ | Latest |
| Auth | Passport (JWT + Local + Entra ID) | 0.7.x |
| Real-time | Azure SignalR | Free_F1 |
| Testing | Jest + Supertest | 29.x |
| Runtime | Node.js | 24.11.1-alpine |

### Infrastructure
| Layer | Technology |
|-------|-----------|
| IaC | Azure Bicep |
| Container Registry | Azure ACR (Basic) |
| Orchestration | Azure AKS (Kubernetes 1.33) |
| CI/CD | GitHub Actions |
| K8s Manifests | Kustomize (base + overlays) |
| Secrets | Azure Key Vault + K8s Secrets |
| Monitoring | Application Insights + Log Analytics |
| Ingress | Web App Routing (NGINX-based) |

---

## 3. Repository Structure

### Git Repositories

| Repository | URL | Branch Strategy |
|------------|-----|----------------|
| `powervision-web` | `git@github-powervision:powervision-eap/powervision-web.git` | develop → staging → main |
| `powervision-backend` | `git@github-powervision:powervision-eap/powervision-backend.git` | develop → staging → main |
| Root (infra) | Local only | main |

### Branch → Environment Mapping

```
develop  ──push──▶  Dev AKS
staging  ──push──▶  Staging AKS (future)
main     ──PR────▶  Production AKS (future)
```

> **Rule**: Never push directly to `main`. Production deploys only via PR from `staging`.

---

## 4. Frontend Architecture (Next.js)

### Route Structure

```
src/app/
├── (auth)/                      # Auth layout (no sidebar)
│   ├── login/                   #   Login page
│   ├── forgot-password/         #   Forgot password
│   ├── otp/                     #   OTP verification
│   └── reset-password/          #   Password reset
├── (dashboard)/                 # Dashboard layout (sidebar + navbar)
│   ├── dashboard/               #   Main dashboard
│   │   ├── accounts/            #   Account management (6 pages)
│   │   ├── cases/               #   Case management (3 pages)
│   │   ├── critical-cases/      #   Critical case escalation (3 pages)
│   │   ├── employees/           #   Employee management (7 pages)
│   │   ├── hotline/             #   Hotline operations (8 pages)
│   │   ├── notifications/       #   Notification center
│   │   ├── providers/           #   Provider management (7 pages)
│   │   ├── reports/             #   Reporting suite (7 pages)
│   │   ├── scheduling/          #   Session scheduling (3 pages)
│   │   ├── search/              #   Global search
│   │   ├── service-orders/      #   Service order processing (4 pages)
│   │   ├── settings/            #   Settings (16 pages)
│   │   ├── tasks/               #   Task management
│   │   └── users/               #   User administration (2 pages)
│   └── design-system/           #   Internal design system viewer
├── api/                         # BFF API routes
│   ├── auth/                    #   Auth endpoints (8 routes)
│   ├── health/                  #   Health check
│   └── v1/[...path]/            #   Catch-all proxy to backend
├── ui-kit/                      # Public UI component showcase
└── page.tsx                     # Root redirect
```

**Total**: 82 pages, 11 API routes

### API Layer (BFF Pattern)

The frontend acts as a Backend-for-Frontend proxy. The browser **never** communicates directly with the NestJS backend.

```
Browser → Next.js API Routes → Backend (http://backend:80)
                                  ↑ cluster-internal DNS
```

| Route | Handler | Purpose |
|-------|---------|---------|
| `/api/auth/*` | Dedicated route handlers | Login, logout, OTP, password flows |
| `/api/health` | Health check | Returns `200 OK` |
| `/api/v1/*` | Catch-all proxy | Forwards to `BACKEND_API_URL/api/v1/*` |

### Design System

| Token | Value | Usage |
|-------|-------|-------|
| Primary Green | `#12722E` | Headings (h1-h3), primary buttons, active states |
| Ivory | `#FFFFF0` | All backgrounds (replaces white everywhere) |
| Bronze | `#D3863A` | Accent, warning states |
| Ranger | `#13290B` | Body text (replaces black everywhere) |
| Forest | `#229944` | Success states, hover on green |
| Moonstone | `#5C9EAD` | Info states |
| Lapis | `#033F63` | Info dark |
| Auburn | `#AB2133` | Danger/destructive |

**Fonts**: Philosopher (h1-h3, display), Roboto (h4-h6, body, UI)

### UI Components (20 files in `src/components/ui/`)

avatar, badge, button, card, checkbox, container, dialog, dropdown-menu, input, link, loading, nav-link, page-header, select, sidebar, table, tabs, textarea, toast, tooltip

### Test Coverage

| Metric | Coverage |
|--------|---------|
| Statements | 100% |
| Branches | 100% |
| Lines | 100% |
| Functions | 100% |
| Test suites | 81 |
| Tests | 1,350 |
| Failed / Skipped | 0 / 0 |

---

## 5. Backend Architecture (NestJS)

### Module Map

```
src/
├── modules/                     # Feature modules
│   ├── auth/                    #   JWT + Local + Entra ID SSO
│   ├── mobile-auth/             #   Flutter app authentication
│   ├── users/                   #   User CRUD + roles
│   ├── roles/                   #   RBAC role management
│   ├── accounts/                #   Client account management
│   ├── employees/               #   Employee registry
│   ├── cases/                   #   Case lifecycle management
│   ├── critical-cases/          #   Critical case escalation
│   ├── sessions/                #   Counseling session tracking
│   ├── booking/                 #   Session booking/scheduling
│   ├── providers/               #   Provider management
│   ├── hotline/                 #   Hotline call logging
│   ├── chat/                    #   Real-time chat (SignalR)
│   ├── notifications/           #   Push notification dispatch
│   ├── reports/                 #   Report generation (CSV/Excel/PDF)
│   ├── surveys/                 #   Client satisfaction surveys
│   ├── assessments/             #   Clinical assessments
│   ├── import/                  #   Bulk CSV/XLSX import
│   ├── export/                  #   Data export
│   ├── audit/                   #   Audit trail logging
│   ├── otp/                     #   OTP generation/verification
│   ├── profile/                 #   User profile management
│   ├── content/                 #   CMS content management
│   ├── email-templates/         #   Email template management
│   ├── category-sets/           #   Problem category taxonomy
│   └── health/                  #   Health check endpoints
├── integrations/                # External service adapters
│   ├── azure-blob/              #   File storage (dev: local filesystem)
│   ├── azure-email/             #   Email delivery (dev: console log)
│   ├── azure-keyvault/          #   Secret management
│   ├── azure-notification-hubs/ #   Push notifications (dev: console log)
│   ├── azure-signalr/           #   Real-time messaging (dev: no-op)
│   └── outlook/                 #   Microsoft Graph calendar sync
├── infrastructure/
│   ├── queue/                   # BullMQ job processors
│   │   └── processors/
│   │       ├── email.processor  #   Email dispatch
│   │       ├── import.processor #   Bulk data import
│   │       ├── notification.processor # Push notifications
│   │       ├── report.processor #   Report generation
│   │       └── scheduled.processor # Cron jobs
│   └── redis/                   # Redis connection module
├── common/
│   ├── guards/                  # Auth, throttle, session guards
│   ├── interceptors/            # Logging, transform, retry
│   ├── filters/                 # Global exception filter
│   ├── decorators/              # @CurrentUser, @ApiPaginated
│   └── middleware/              # Request ID middleware
└── database/
    ├── entities/ (40 entities)  # TypeORM entity definitions
    └── migrations/              # Schema migrations
```

### Database Entities (40)

account, account-assessment-config, account-poc, assessment-response, assessment-template, audit-log, case, case-note, category-set, chat-message, contract, critical-case, data-privacy-consent, dependent, email-template, employee, faq, headcount-history, hotline-log, import-job, otp, password-history, password-reset-token, problem-category, problem-subcategory, program-scope, provider, provider-availability, push-notification-token, risk-factor, role, role-permission, safety-plan, satisfaction-survey, service-code, service-order, session, user, user-session

### Background Jobs (BullMQ via Redis)

| Queue | Purpose | Concurrency | Retries |
|-------|---------|------------|---------|
| `email` | Send emails via Azure Communication Services | 5/pod | 3x exponential |
| `notification` | Push notifications via Notification Hubs | 10/pod | 3x |
| `import` | Bulk CSV/XLSX employee imports | 1/pod | 1x manual |
| `report` | Generate CSV/Excel/PDF reports | 2/pod | 2x |
| `scheduled` | Cron: session reminders, cleanup | 1/pod | 1x |

---

## 6. Azure Infrastructure

### Dev Environment (Active — `powervision-dev-rg`)

| # | Resource | Name | SKU/Tier | Monthly Cost |
|---|----------|------|----------|-------------|
| 1 | Virtual Network | `powervision-dev-vnet` | 10.2.0.0/16 (2 subnets) | $0 |
| 2 | NSG | `powervision-dev-aks-nsg` | — | $0 |
| 3 | AKS Cluster | `powervision-dev-aks` | 1× B2s_v2, K8s 1.33.6 | ~$30 |
| 4 | PostgreSQL | `powervision-dev-postgres` | B1ms Burstable, 32GB, PG 15 | ~$13 |
| 5 | Blob Storage | `powervisiondevsa` | StorageV2, LRS, Hot | ~$2 |
| 6 | Key Vault | `powervision-dev-kv` | Standard, soft-delete + purge protection | ~$0 |
| 7 | Log Analytics | `powervision-dev-logs` | 30-day retention, no cap | ~$0 |
| 8 | Application Insights | `powervision-dev-appinsights` | 20% sampling, 30-day retention | ~$0 |
| 9 | Metric Alerts | `powervision-dev-critical-alerts` | — | $0 |
| 10 | Smart Detection | `Application Insights Smart Detection` | Auto-created | $0 |
| 11 | SignalR Service | `powervision-dev-signalr` | Free_F1, 20 connections | $0 |
| 12 | Container Registry | `powervisiondevacr` | Basic | ~$5 |
| 13 | Communication Services | `powervision-dev-comms` | Free (pay-per-email ~$0) | ~$0 |
| 14 | Email Service + Domain | `powervision-dev-email` | Azure-managed domain | $0 |
| | **Total** | | **14 resources** | **~$50/month** |

**AKS-Managed Resources** (in `MC_powervision-dev-rg_...`, 8 resources):
Public IPs (2), Load Balancer, Managed Identities (3), NSG, VMSS (devpool)

**Disabled in Dev** (enabled in prod only):
- ❌ Redis Cache — uses Redis in K8s pod instead
- ❌ Application Gateway / WAF — uses free NGINX ingress
- ✅ Communication Services — Email enabled (Azure-managed domain for OTP delivery)
- ❌ Notification Hubs — push notifications logged to console

### VNet Topology

```
powervision-dev-vnet (10.2.0.0/16)
├── aks-subnet   10.2.0.0/20    ← AKS nodes + pods
└── db-subnet    10.2.16.0/24   ← Reserved for future VNet-integrated PG
```

### Staging Environment (Future — `powervision-staging-rg`)

Same as dev. Identical Bicep config with `enableSignalR: true`, everything else disabled. ~$50/month.

| Difference from Dev | Value |
|--------------------|-------|
| AKS cluster name | `powervision-staging-aks` |
| PostgreSQL name | `powervision-staging-postgres` |
| Purpose | QA / integration testing before production |

### Production Environment (Future — `powervision-prod-rg`)

| Resource | SKU/Tier | Difference from Dev |
|----------|----------|-------------------|
| AKS | 3× D4s_v5, zone-redundant | 3 nodes, production-grade |
| PostgreSQL | D2s_v3 General Purpose, 64GB | HA, 35-day backup, auto-grow |
| Storage | ZRS | Zone-redundant |
| SignalR | Standard_S1 | Paid tier, higher connection limits |
| App Gateway | WAF_v2 (2 instances) | **NEW** — OWASP protection, SSL termination |
| Communication Services | Custom domain + SMS | Upgrade — custom domain, SMS |
| Notification Hubs | Standard | **NEW** — Push notifications (APNS + FCM) |
| Defender | Standard | **NEW** — Container + DB threat detection |
| Log Analytics | 365-day retention | SOC 2 compliance |
| App Insights | 100% sampling | Full telemetry |

**Production estimated cost**: ~$886–1,695/month

### Email Service Architecture (Azure Communication Services)

PowerVision uses Azure Communication Services for transactional email delivery (OTP codes, password resets, session reminders, case notifications).

#### Resources

| Resource | Name | Purpose |
|----------|------|---------|
| Communication Services | `powervision-dev-comms` | Main communication resource (global) |
| Email Service | `powervision-dev-email` | Email delivery engine |
| Azure-Managed Domain | `622c7551-...azurecomm.net` | Sender domain (auto-verified) |

#### Sender Address

```
DoNotReply@622c7551-19fa-4c26-9234-52d128ae11dc.azurecomm.net
```

- **Dev/Staging**: Azure-managed domain (`*.azurecomm.net`) — no DNS setup required
- **Production**: Custom verified domain (`DoNotReply@powervision.com`) — requires DNS records

#### Email Delivery Flow

```
User action (login, forgot password)
    │
    ▼
OTP Service
├── Rate limit check (5 OTPs/user/hour)
├── Generate 6-digit code (crypto.randomInt)
├── Save to DB (5-min TTL, 3 attempt limit)
└── Queue email job
        │
        ▼
BullMQ Email Queue (Redis)
├── Concurrency: 5 per pod
├── Retries: 3x with exponential backoff
└── Dead-letter queue on exhaustion
        │
        ▼
AzureEmailService
├── Has connection string? → Azure Communication Services (real delivery)
│   ├── beginSend (30s timeout)
│   └── pollUntilDone (30s timeout)
└── No connection string? → Console logging (local dev fallback)
```

#### Security Best Practices Applied

| # | Best Practice | Implementation |
|---|--------------|----------------|
| 1 | **Email authentication** | SPF ✅, DKIM ✅, DKIM2 ✅, DMARC ✅ — all auto-verified |
| 2 | **Secrets in Key Vault** | `AZURE-COMMUNICATION-CONNECTION-STRING` + `AZURE-EMAIL-SENDER` in `powervision-dev-kv` |
| 3 | **K8s secret injection** | Mounted via `secretKeyRef` with `optional: true` for graceful fallback |
| 4 | **Diagnostic logging** | `email-audit-logs` → Log Analytics (`powervision-dev-logs`) — send, status, engagement logs + all metrics |
| 5 | **Managed Identity** | System-assigned identity enabled (Principal ID: `85332e7d-...`) for future RBAC migration |
| 6 | **Key rotation ready** | Primary + secondary keys exist for zero-downtime rotation |
| 7 | **Data residency** | `Asia Pacific` data location — matches business region |
| 8 | **Engagement tracking disabled** | No open/click tracking — privacy-first |
| 9 | **Timeout protection** | 30s on `beginSend` + 30s on `pollUntilDone` — prevents hung connections |
| 10 | **Retry + dead-letter** | 3 retries via BullMQ → `DeadLetterService` on exhaustion |
| 11 | **OTP rate limiting** | 5 OTPs per user per hour (DB count check) |
| 12 | **OTP expiry** | 5-minute TTL, auto-cleaned by scheduled job |
| 13 | **Brute-force protection** | 3 incorrect attempts per code → code invalidated |
| 14 | **Timing-safe comparison** | `crypto.timingSafeEqual` prevents timing attacks on OTP verification |
| 15 | **Resource tagging** | `environment=dev, project=powervision, component=communication` |

#### Environment Comparison

| Feature | Dev | Staging (Future) | Production (Future) |
|---------|-----|-----------------|-------------------|
| Email delivery | ✅ Real (Azure) | ✅ Real (Azure) | ✅ Real (Azure) |
| Sender domain | Azure-managed (`*.azurecomm.net`) | Azure-managed (`*.azurecomm.net`) | Custom (`powervision.com`) |
| Authentication | Connection string (Key Vault) | Connection string (Key Vault) | RBAC + Managed Identity |
| SMS | ❌ Not enabled | ❌ Not enabled | ✅ Enabled |
| Diagnostic logs | ✅ Log Analytics | ✅ Log Analytics | ✅ Log Analytics (365-day retention) |

#### Configuration

**K8s Secrets** (`backend-secrets`):
```
AZURE_COMMUNICATION_CONNECTION_STRING  → Key Vault: AZURE-COMMUNICATION-CONNECTION-STRING
AZURE_EMAIL_SENDER                     → Key Vault: AZURE-EMAIL-SENDER
```

**Backend Code**: `src/integrations/azure-email/azure-email.service.ts`
- No environment guard — sends real emails wherever connection string is configured
- Falls back to console logging when no connection string (local dev without Azure)

#### Future Improvements (Production)

| Improvement | Priority | Description |
|------------|----------|-------------|
| Custom domain | 🔴 HIGH | Verify `powervision.com` domain for branded sender address |
| RBAC auth | 🟡 MEDIUM | Migrate from connection string to `DefaultAzureCredential` + AKS workload identity |
| Email templates | 🟡 MEDIUM | Use Azure Communication Services managed templates (vs code-based) |
| SMS delivery | 🟢 LOW | Enable SMS for OTP as alternative to email |
| Key rotation automation | 🟢 LOW | Azure Key Vault auto-rotation policy for connection string keys |

---

## 7. Kubernetes Architecture

### Namespace: `powervision`

```
┌──────────────────────────────────────────────────────────────────┐
│  Namespace: powervision                                          │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  Deployment   │  │  Deployment   │  │  Deployment   │          │
│  │  web (1)      │  │  backend (1)  │  │  redis (1)    │          │
│  │  Next.js      │  │  NestJS       │  │  redis:7      │          │
│  │  :3000        │  │  :3000        │  │  :6379        │          │
│  └──────┬───────┘  └──────┬───────┘  └──────────────┘           │
│         │                  │                                     │
│  ┌──────┴───────┐  ┌──────┴───────┐  ┌──────────────┐           │
│  │  Service      │  │  Service      │  │  Service      │          │
│  │  web:80       │  │  backend:80   │  │  redis:6379   │          │
│  │  ClusterIP    │  │  ClusterIP    │  │  ClusterIP    │          │
│  └──────┬───────┘  └──────────────┘  └──────────────┘           │
│         │                                                        │
│  ┌──────┴───────┐  ┌──────────────┐                              │
│  │  Ingress      │  │  Ingress      │                             │
│  │  web-ingress  │  │  backend-     │                             │
│  │  * → web:80   │  │  ingress      │                             │
│  │  (catch-all)  │  │  api-dev.*    │                             │
│  └──────────────┘  └──────────────┘                              │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  HPA          │  │  HPA          │  │  ConfigMap    │          │
│  │  web: 1→3     │  │  backend: 1→3 │  │  backend-     │          │
│  │  CPU:70%      │  │  CPU:70%      │  │  config (14)  │          │
│  │  Mem:80%      │  │  Mem:80%      │  ├──────────────┤           │
│  └──────────────┘  └──────────────┘  │  web-config(4)│          │
│                                       └──────────────┘           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  PDB          │  │  PDB          │  │  Secret       │          │
│  │  web-pdb      │  │  backend-pdb  │  │  backend-     │          │
│  │  minAvail: 1  │  │  minAvail: 1  │  │  secrets (7)  │          │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  NetworkPolicy│  │  NetworkPolicy│  │  NetworkPolicy│          │
│  │  web          │  │  backend      │  │  redis        │          │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
│                                                                  │
│  ResourceQuota: 4 CPU req / 8 CPU lim / 4Gi mem req / 8Gi lim   │
│  LimitRange: default 100m/128Mi req, 500m/512Mi lim              │
└──────────────────────────────────────────────────────────────────┘
```

### Deployment Specs

| Deployment | Image | Replicas | CPU Req/Lim | Mem Req/Lim | Probes |
|------------|-------|----------|-------------|-------------|--------|
| `web` | `powervisiondevacr.azurecr.io/powervision-web:latest` | 1 (HPA: 1→3) | 50m/500m | 128Mi/512Mi | startup, readiness, liveness on `/health` |
| `backend` | `powervisiondevacr.azurecr.io/powervision-backend:latest` | 1 (HPA: 1→3) | 50m/500m | 192Mi/512Mi | startup, readiness, liveness on `/health` |
| `redis` | `redis:7-alpine` | 1 | 10m/100m | 32Mi/128Mi | TCP probe on 6379 |

### ConfigMaps

**`backend-config`** (14 keys):
```
ALLOWED_ORIGINS          http://localhost:3001,http://localhost:3000,
                         http://powervision-dev.southeastasia.cloudapp.azure.com,
                         https://powervision-dev.southeastasia.cloudapp.azure.com
APP_URL                  http://backend.powervision.svc.cluster.local
NODE_ENV                 development
PORT                     3000
REDIS_HOST               redis.powervision.svc.cluster.local
REDIS_PORT               6379
DB_POOL_MAX              20
DB_POOL_MIN              5
DB_POOL_TIMEOUT          2000
DB_POOL_IDLE_TIMEOUT     30000
JWT_ACCESS_EXPIRY        15m
JWT_REFRESH_EXPIRY       7d
THROTTLE_LIMIT           100
THROTTLE_TTL             60000
```

**`web-config`** (4 keys):
```
NEXT_PUBLIC_API_URL          /api
BACKEND_API_URL              http://backend:80
NEXT_PUBLIC_DEV_MODE         false
NEXT_PUBLIC_SIGNALR_URL      https://signalr-dev.powervision.com
LOG_LEVEL                    info
```

### Secrets (`backend-secrets`, 7 keys from Key Vault)

| Key | Source |
|-----|--------|
| `DB_PASSWORD` | Azure Key Vault |
| `JWT_SECRET` | Azure Key Vault |
| `SESSION_SECRET` | Azure Key Vault |
| `REDIS_PASSWORD` | Azure Key Vault |
| `AZURE_STORAGE_CONNECTION_STRING` | Azure Key Vault |
| `AZURE_SIGNALR_CONNECTION_STRING` | Azure Key Vault |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | Azure Key Vault (optional) |

### Network Policies

| Policy | Pod Selector | Ingress | Egress |
|--------|-------------|---------|--------|
| `web-network-policy` | `component=web` | From ingress controller on :3000 | DNS (53), backend (:3000), HTTPS (:443) |
| `backend-network-policy` | `component=backend` | From ingress controller on :3000 | DNS (53), redis (:6379), PostgreSQL (:5432), HTTPS (:443) |
| `redis-network-policy` | `component=redis` | From backend on :6379 | DNS (53) only |

### K8s Manifest Structure (both repos)

```
k8s/
├── base/
│   ├── kustomization.yaml
│   ├── deployment.yaml          # IMAGE_TAG placeholder
│   ├── service.yaml
│   ├── configmap.yaml
│   ├── hpa.yaml
│   ├── pdb.yaml
│   ├── serviceaccount.yaml
│   ├── networkpolicy.yaml
│   └── redis.yaml               # (backend only)
└── overlays/
    ├── dev/
    │   ├── kustomization.yaml
    │   ├── deployment-patch.yaml # Dev resources, DB_HOST, image tag
    │   ├── configmap-patch.yaml  # Dev-specific config
    │   └── ingress.yaml          # Dev ingress rules
    ├── staging/
    │   ├── kustomization.yaml
    │   ├── deployment-patch.yaml
    │   ├── configmap-patch.yaml
    │   └── ingress.yaml
    └── prod/
        ├── kustomization.yaml
        ├── deployment-patch.yaml
        ├── configmap-patch.yaml
        └── ingress.yaml
```

---

## 8. Networking & Traffic Flow

### Dev Environment

```
Internet
    │
    ▼ (HTTP :80)
┌──────────────────────────────┐
│  Azure Load Balancer          │
│  Public IP: 20.43.157.128     │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│  Web App Routing (NGINX)      │
│  IngressClass:                │
│  webapprouting.kubernetes.    │
│  azure.com                    │
│                               │
│  Rules:                       │
│  * (catch-all) → web:80       │
│  api-dev.* → backend:80       │
└──────────────┬───────────────┘
               │
        ┌──────┴──────┐
        ▼             ▼
┌──────────────┐ ┌──────────────┐
│  web:80       │ │  backend:80   │
│  (ClusterIP)  │ │  (ClusterIP)  │
│       │       │ │       │       │
│  Next.js:3000 │ │  NestJS:3000  │
└───────┬──────┘ └───────┬──────┘
        │                │
        │  BFF proxy     │
        │  /api/v1/* ──▶ │
        │                │
        │                ├──▶ redis:6379 (ClusterIP, password-protected)
        │                ├──▶ powervision-dev-postgres:5432 (Azure PG, SSL)
        │                ├──▶ powervisiondevsa (Azure Blob, HTTPS)
        │                └──▶ powervision-dev-signalr (Azure SignalR, WSS)
        │
        └──▶ backend:80 (internal only — browser never reaches backend)
```

### Access URLs

| Environment | URL | Status |
|-------------|-----|--------|
| **Dev** | `http://powervision-dev.southeastasia.cloudapp.azure.com` | ✅ Active |
| **Dev (IP)** | `http://20.43.157.128` | ✅ Active |
| **Staging** | `https://staging.powervision.com` | 🔮 Future |
| **Production** | `https://app.powervision.com` | 🔮 Future |

---

## 9. CI/CD Pipeline

### Workflow: `ci-cd.yml` (identical triggers in both repos)

```
Triggers:
  push: [develop, staging, main]
  pull_request: [main]

Jobs:
  ┌─────────────────┐
  │  1. Test         │  ← All pushes + PRs
  │  - lint          │
  │  - type-check    │
  │  - unit tests    │
  │  - coverage check│
  └────────┬────────┘
           │ (on push only, version changed)
           ▼
  ┌─────────────────┐
  │  2. Build        │
  │  - Docker build  │
  │  - Push to ACR   │
  │  - Tag: version  │
  └────────┬────────┘
           │
    ┌──────┼──────┐
    ▼      ▼      ▼
  ┌────┐ ┌────┐ ┌────┐
  │Dev │ │Stg │ │Prod│
  │ AKS│ │ AKS│ │ AKS│
  └────┘ └────┘ └────┘
  (active)(future)(future)
```

### Deploy Gates

| Gate | Condition |
|------|-----------|
| Version gate | Deploy only when `package.json` version changes |
| Branch gate | `develop` → dev, `staging` → staging, `main` → prod |
| Manual override | `workflow_dispatch` bypasses version gate (dev only) |
| PR gate | `main` accepts PRs from `staging` only |

### Docker Build

| Step | Web | Backend |
|------|-----|---------|
| Base | `node:24.11.1-alpine` | `node:24.11.1-alpine` |
| Build stages | 3 (deps → builder → runner) | 2 (builder → runner) |
| Final image | Non-root (nextjs:1001) | Non-root (nestjs:1001) |
| Health check | `curl localhost:3000/health` | `node -e http.get('/health')` |
| Registry | `powervisiondevacr.azurecr.io/powervision-web` | `powervisiondevacr.azurecr.io/powervision-backend` |

### Kustomize Deploy Flow

```bash
# CI/CD replaces IMAGE_TAG placeholder with actual version
cd k8s/overlays/$ENVIRONMENT
kustomize edit set image powervisiondevacr.azurecr.io/powervision-web:$VERSION
kubectl apply -k .
kubectl rollout status deployment/web -n powervision
```

---

## 10. Security Architecture

### Authentication Flow

```
Browser → POST /api/auth/login → Next.js BFF → Backend /api/v1/auth/login
                                                     │
                                                     ▼
                                              Validate credentials
                                              Generate JWT (access + refresh)
                                              Create user-session in DB
                                                     │
                                                     ▼
Browser ← Set httpOnly cookies ← Next.js BFF ← { accessToken, refreshToken }
```

### Security Layers

| Layer | Implementation |
|-------|---------------|
| **Network** | Network policies (pod-to-pod isolation), NSG on VNet |
| **Transport** | PostgreSQL SSL required, Redis password-protected, HTTPS to Azure services |
| **Authentication** | JWT (15m access, 7d refresh), httpOnly cookies, OTP verification |
| **Authorization** | RBAC via role-permission entities, `@Roles()` decorator guards |
| **Rate limiting** | Throttle guard (100 req/min per IP) |
| **Container** | Non-root user (UID 1001), read-only root filesystem, drop ALL capabilities, seccomp RuntimeDefault |
| **Secrets** | Azure Key Vault → K8s Secrets (CI/CD sync), never in ConfigMaps or code |
| **CORS** | Explicit origin allowlist in backend ConfigMap |
| **Input validation** | class-validator DTOs on all endpoints |
| **Audit** | AuditService logs all mutations with user context |

### Container Security Context (all pods)

```yaml
securityContext:
  runAsNonRoot: true
  runAsUser: 1001
  fsGroup: 1001
  seccompProfile:
    type: RuntimeDefault
containers:
  - securityContext:
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities:
        drop: ["ALL"]
```

---

## 11. Environment Comparison

| Feature | Dev (Active) | Staging (Future) | Production (Future) |
|---------|-------------|-----------------|-------------------|
| **AKS Nodes** | 1× B2s_v2 | 1× B2s_v2 | 3× D4s_v5 |
| **K8s Version** | 1.33.6 | 1.33.x | 1.33.x |
| **PostgreSQL** | B1ms Burstable, 32GB | B1ms Burstable, 32GB | D2s_v3 GP, 64GB |
| **PG Backup** | 7 days | 7 days | 35 days |
| **PG HA** | Disabled | Disabled | Zone-redundant |
| **Redis** | In-cluster pod | In-cluster pod | In-cluster pod |
| **SignalR** | Free_F1 | Free_F1 | Standard_S1 |
| **Storage** | LRS | LRS | ZRS |
| **Ingress** | Web App Routing | Web App Routing | App Gateway WAF_v2 |
| **SSL/TLS** | None (HTTP) | cert-manager | App Gateway managed |
| **Communication** | ✅ Azure-managed domain | ✅ Azure-managed domain | ✅ Custom domain + SMS |
| **Notification Hub** | ❌ (console log) | ❌ (console log) | ✅ Standard tier |
| **Defender** | Free | Free | Standard |
| **Log Retention** | 30 days | 30 days | 365 days |
| **App Insights** | 20% sampling | 20% sampling | 100% sampling |
| **Zone Redundancy** | ❌ | ❌ | ✅ |
| **DB User** | `pgadmin` | `app_dev` (TODO) | `app_prod` |
| **SOC 2 Scope** | ❌ Out of scope | ❌ Out of scope | ✅ In scope |
| **Estimated Cost** | ~$50/month | ~$50/month | ~$886–1,695/month |

---

## 12. Cost Summary

### Monthly Cost by Environment

| Environment | Azure Resources | K8s Workloads | Total |
|-------------|----------------|---------------|-------|
| **Dev** | ~$50 (12 resources) | Included in AKS | **~$50** |
| **Staging** | ~$50 (same as dev) | Included in AKS | **~$50** |
| **Production** | ~$886–1,695 (full SOC 2) | Included in AKS | **~$886–1,695** |
| **Total (all 3)** | | | **~$986–1,795** |

### Dev Cost Breakdown

| Resource | Monthly |
|----------|---------|
| AKS (1× B2s_v2) | $30 |
| PostgreSQL (B1ms) | $13 |
| ACR (Basic) | $5 |
| Storage (LRS) | $2 |
| Key Vault, SignalR, Monitoring | $0 (free tiers) |
| **Total** | **~$50** |

---

*Document generated from live Azure and Kubernetes state on 2026-02-19.*
*Both repos on `develop` branch. Backend v0.2.4, Web v0.1.2.*
