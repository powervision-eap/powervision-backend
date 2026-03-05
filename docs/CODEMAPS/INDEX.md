# Architecture

## System Overview

PowerVision is an EAP (Employee Assistance Program) case management system with two client interfaces:
- **CMS** (Content Management System) — web app for staff (admin, hotline, counselors, managers)
- **Mobile App** — for employees and dependents

The backend serves both via a single NestJS REST API.

## High-Level Architecture

```
                    ┌─────────── INTERNET ───────────┐
                    │                                 │
               ┌────▼─────┐                           │
               │ Azure    │  WAF + SSL + routing       │
               │ App GW   │  /api/* → backend          │
               │ v2       │  /* → web frontend         │
               └────┬─────┘                            │
                    │                                  │
          ┌─────────▼──────────── VNet ───────────────┐│
          │                                           ││
          │  ┌──────────┐    ┌──────────────────┐     ││
          │  │   AKS    │───▶│    PostgreSQL     │     ││
          │  │ 2-20 pods│    │  (TypeORM 0.3.x)  │     ││
          │  └────┬─────┘    └──────────────────┘     ││
          │       │                                    ││
          │  ┌────▼─────┐    ┌──────────────────┐     ││
          │  │  Redis   │    │   Blob Storage    │     ││
          │  │ (cache + │    │  (files/images)   │     ││
          │  │  BullMQ) │    └──────────────────┘     ││
          │  └──────────┘                              ││
          │                                            ││
          │  ┌──────────┐    ┌──────────────────┐     ││
          │  │ SignalR   │    │ Communication    │     ││
          │  │ (chat)    │    │ Svc (email/SMS)  │     ││
          │  └──────────┘    └──────────────────┘     ││
          │                                            ││
          │  ┌──────────┐    ┌──────────────────┐     ││
          │  │ Notif.   │    │   Key Vault      │     ││
          │  │ Hubs     │    │  (secrets)        │     ││
          │  └──────────┘    └──────────────────┘     ││
          └────────────────────────────────────────────┘│
                                                        │
     ┌──────────────────────────────────────────────────┘
     │  MANAGEMENT: Entra ID, App Insights, Log Analytics,
     │  Azure Monitor, DevOps, Defender, Policy, Backup, ACR
```

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Framework | NestJS 11 + Fastify | Enterprise-grade API, 2-3x faster than Express |
| Language | TypeScript 5.4 (strict) | Type safety, decorators |
| ORM | TypeORM 0.3.x | 40 entities (39 domain + BaseEntity), PostgreSQL, migrations |
| Database | PostgreSQL 16 | Primary relational store |
| Cache | Redis (ioredis) | Session store, query cache |
| Queue | BullMQ (via Redis) | Background jobs, repeatable scheduling |
| Dead Letter | Azure Queue Storage | Failed job sink |
| CMS Auth | Entra ID (OIDC) + JWT + OTP | Staff SSO |
| Mobile Auth | JWT + bcrypt + OTP | Employee custom auth |
| Email/SMS | Azure Communication Services | OTP, notifications, templates |
| Push | Azure Notification Hubs | iOS (APNS) + Android (FCM) |
| Files | Azure Blob Storage V2 | Logos, avatars, imports, exports |
| Secrets | Azure Key Vault | Production secrets |
| Real-time | Azure SignalR Service | In-app chat |
| Calendar | Microsoft Graph API | Outlook two-way sync |
| APM | Application Insights | Request tracing, dependencies |
| Import/Export | exceljs + pdfkit | Bulk upload, report generation |
| Templates | handlebars | Dynamic email rendering |
| OTP | otplib | 6-digit TOTP codes |

## Authentication Architecture

### CMS Staff (Entra ID SSO)

```
Browser → /auth/entra/login → Redirect to Microsoft
  → Callback with auth code
  → Backend exchanges code for Entra ID token
  → Backend issues internal JWT (15min access + 7d refresh)
  → If mfaEnabled: OTP verification required
  → Full access
```

### Mobile Employees (Custom JWT + OTP)

```
Mobile App → /mobile/auth/login
  → Validate company code + employee number
  → Send OTP via email/SMS
  → /mobile/auth/verify-otp → Issue JWT
```

Both flows issue the same JWT format with `sub`, `type`, `accountId`, `employeeNumber` claims.

## Background Job Architecture (BullMQ)

All background processing uses BullMQ backed by Redis. No `@nestjs/schedule` — BullMQ handles distributed scheduling safely across 2-20 AKS pods.

### Queues

| Queue | Purpose | Concurrency | Retry |
|-------|---------|-------------|-------|
| `email` | Send via Azure Communication Services | 5/pod | 3x exponential |
| `notification` | Push via Azure Notification Hubs | 10/pod | 3x |
| `import` | Bulk CSV/XLSX employee imports | 1/pod | 1x manual |
| `report` | PDF/Excel report generation | 2/pod | 2x |
| `scheduled` | Session timeout checks, recurring cleanup tasks | 1/pod | 2x |

### Repeatable Jobs (Scheduled Tasks)

| Job | Queue | Schedule | Purpose |
|-----|-------|----------|---------|
| appointment-reminder-24h | notification | Every hour | Sessions starting in 24hr |
| appointment-reminder-1h | notification | Every 15 min | Sessions starting in 1hr |
| session-timeout-check | email | Every 5 min | Revoke idle sessions > 30min |
| token-cleanup | email | Daily 03:00 UTC | Delete expired OTPs/tokens |
| audit-retention | report | Daily 02:00 UTC | Archive old audit logs |
| account-anonymization | report | Daily 04:00 UTC | Anonymize deleted accounts > 90 days |

Failed jobs (all retries exhausted) are serialized to Azure Queue Storage as dead letters.

## Entity Map (39 Entities + BaseEntity)

32 entities extend `BaseEntity` (UUID `id`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `deletedAt`). 7 standalone entities have custom schemas (AuditLog, HeadcountHistory, ImportJob, Otp, PasswordResetToken, RolePermission, UserSession).

### Core System

| Entity | Table | Key Columns |
|--------|-------|-------------|
| User | users | email, passwordHash, role, mfaEnabled, failedLoginAttempts, lockedUntil, entraId |
| Role | roles | name, displayName, isSystem, isActive |
| RolePermission | role_permissions | roleId, module, canCreate/Read/Update/Delete |
| AuditLog | audit_logs | action, entityType, entityId, actorId, oldValue, newValue *(no soft delete)* |
| OTP | otps | code, type, expiresAt, attempts, isUsed |
| PasswordResetToken | password_reset_tokens | token (hashed), expiresAt |
| UserSession | user_sessions | refreshTokenHash, ipAddress, lastActivityAt, isRevoked |
| PasswordHistory | password_history | userId, passwordHash *(last 5 passwords, extends BaseEntity)* |

### Account Management

| Entity | Table | Key Columns |
|--------|-------|-------------|
| Account | accounts | name, companyCode, industry, logoUrl, brandColor, vatStatus, tin, headcount |
| AccountPoc | account_pocs | accountId, code, firstName, lastName, email, designation, authorizations |
| Contract | contracts | accountId, contractNumber, startDate, endDate, sessionLimit, sessionsUsed, programType |
| HeadcountHistory | headcount_histories | accountId, headcount, effectiveDate |
| ProgramScope | program_scopes | contractId, serviceCodeId, mode, sessionsIncluded, ppuRate |
| AccountAssessmentConfig | account_assessment_configs | accountId, templateId, isEnabled, isMandatory, frequency |

### Employee Management

| Entity | Table | Key Columns |
|--------|-------|-------------|
| Employee | employees | accountId, employeeNumber, firstName, lastName, email, companyCode, status |
| Dependent | dependents | employeeId, firstName, lastName, relationship, registrationCode |
| DataPrivacyConsent | data_privacy_consents | employeeId, version, consentText, isAccepted, acceptedAt |

### Case Management

| Entity | Table | Key Columns |
|--------|-------|-------------|
| Case | cases | caseNumber, employeeId, providerId, accountId, problemCategoryId, status, priority |
| CaseNote | case_notes | caseId, providerId, content, isEdited |
| CriticalCase | critical_cases | caseId, riskLevel, riskType, assessmentNotes, actionTaken, status |
| RiskFactor | risk_factors | criticalCaseId, type (risk/protective), factor |
| SafetyPlan | safety_plans | criticalCaseId, warningSignals, copingStrategies, emergencyContacts |

### Session Management

| Entity | Table | Key Columns |
|--------|-------|-------------|
| Session | sessions | caseId, providerId, sessionNumber, scheduledAt, status, attendance, sessionType |

### Provider Management

| Entity | Table | Key Columns |
|--------|-------|-------------|
| Provider | providers | userId, firstName, lastName, licenseNumber, specializations, credentials, maxCaseload |
| ProviderAvailability | provider_availabilities | providerId, dayOfWeek, startTime, endTime, isRecurring |

### Communication

| Entity | Table | Key Columns |
|--------|-------|-------------|
| ChatMessage | chat_messages | caseId, senderId, senderType, content, contentType, isRead |
| HotlineLog | hotline_logs | accountId, callerName, callType, channel, mode, contactType, durationSeconds |
| EmailTemplate | email_templates | accountId, code, name, subject, bodyHtml, variables |
| PushNotificationToken | push_notification_tokens | employeeId, platform, token, isActive |

### Assessments & Surveys

| Entity | Table | Key Columns |
|--------|-------|-------------|
| AssessmentTemplate | assessment_templates | code (WOS/GAD7/PHQ9), questions (JSON), scoringRules (JSON) |
| AssessmentResponse | assessment_responses | templateId, caseId, employeeId, answers (JSON), totalScore, riskLevel |
| SatisfactionSurvey | satisfaction_surveys | sessionId, employeeId, overallRating, counselorRating, isAnonymous |

### Content & Configuration

| Entity | Table | Key Columns |
|--------|-------|-------------|
| Faq | faqs | category, question, answer, sortOrder |
| CategorySet | category_sets | name, code, isActive |
| ProblemCategory | problem_categories | categorySetId, name, type, sequence |
| ProblemSubcategory | problem_subcategories | problemCategoryId, name |
| ServiceCode | service_codes | code, name, requestProcessorEmail, isBillable |
| ServiceOrder | service_orders | caseId, serviceCodeId, status |

### Data Operations

| Entity | Table | Key Columns |
|--------|-------|-------------|
| ImportJob | import_jobs | accountId, type, status, fileName, totalRows, processedRows, errors (JSON) |

## Module Map (26 Modules)

### CMS Modules

| Module | Path | Purpose | Key Dependencies |
|--------|------|---------|-----------------|
| auth | `modules/auth/` | CMS login, MFA, Entra ID SSO, password management | JwtModule, OtpModule, UsersModule |
| users | `modules/users/` | System user CRUD | AuditModule |
| accounts | `modules/accounts/` | Account + contracts + POCs + headcount | AuditModule |
| employees | `modules/employees/` | Employee directory + approval workflow | AuditModule |
| cases | `modules/cases/` | Case lifecycle + case notes | AuditModule |
| sessions | `modules/sessions/` | Session scheduling + attendance + limits | AuditModule |
| providers | `modules/providers/` | Counselor profiles + availability | AuditModule |
| hotline | `modules/hotline/` | Call logging + employee lookup + case linking | AuditModule, SessionsModule |
| critical-cases | `modules/critical-cases/` | Risk flagging + safety plans + notifications | AuditModule |
| assessments | `modules/assessments/` | Assessment templates + scoring + results | AuditModule |
| reports | `modules/reports/` | Dashboards + utilization + exports | Multiple modules |
| roles | `modules/roles/` | Dynamic RBAC management | AuditModule |
| category-sets | `modules/category-sets/` | Problem category config | AuditModule |
| email-templates | `modules/email-templates/` | Template CRUD + rendering | AuditModule |
| import | `modules/import/` | Bulk CSV/XLSX upload + job tracking | QueueModule, AuditModule |
| export | `modules/export/` | Data export (CSV/XLSX/PDF) | QueueModule |
| audit | `modules/audit/` | Immutable audit trail query | TypeORM (AuditLog) |
| otp | `modules/otp/` | OTP generation + verification | TypeORM (OTP) |

### Mobile Modules

| Module | Path | Purpose |
|--------|------|---------|
| mobile-auth | `modules/mobile-auth/` | Employee registration, login, OTP, consent, dependents |
| booking | `modules/booking/` | Available slots, create/reschedule/cancel appointments |
| chat | `modules/chat/` | Real-time messaging via SignalR |
| notifications | `modules/notifications/` | Push token management |
| profile | `modules/profile/` | Employee self-service, avatar, EAP coverage, dependents |
| surveys | `modules/surveys/` | Post-session satisfaction surveys |
| content | `modules/content/` | FAQs + EAP scope info |

### Integration Modules

| Module | Path | Azure Service |
|--------|------|--------------|
| azure-blob | `integrations/azure-blob/` | Blob Storage V2 |
| azure-email | `integrations/azure-email/` | Communication Services |
| azure-keyvault | `integrations/azure-keyvault/` | Key Vault |
| azure-signalr | `integrations/azure-signalr/` | SignalR Service |
| azure-notification-hubs | `integrations/azure-notification-hubs/` | Notification Hubs |
| outlook | `integrations/outlook/` | Microsoft Graph API |

### Infrastructure Modules

| Module | Path | Purpose |
|--------|------|---------|
| redis | `infrastructure/redis/` | Cache (ioredis + cache-manager) |
| queue | `infrastructure/queue/` | BullMQ (5 queues, 5 processors, dead-letter) |

## Config Namespace Architecture

All environment variables flow through `src/config/*.config.ts` using NestJS `registerAs()`:

| Namespace | Config File | Keys |
|-----------|------------|------|
| `app` | app.config.ts | nodeEnv, port, url, jwtSecret, jwtAccessExpiry, jwtRefreshExpiry, throttleTtl, throttleLimit, allowedOrigins |
| `database` | database.config.ts | host, port, database, username, password, ssl, pool.max, pool.min |
| `redis` | redis.config.ts | host, port, password, tls, db |
| `azure` | azure.config.ts | keyVault.url, signalR.connectionString, blob.connectionString, communication.connectionString, applicationInsights.connectionString |

Some Azure services read env vars directly: `AZURE_AD_*`, `AZURE_EMAIL_SENDER`, `AZURE_NOTIFICATION_HUB_*`, `MICROSOFT_GRAPH_*`.

## Security Architecture

| Layer | Implementation |
|-------|---------------|
| Authentication | JWT (15min access + 7d refresh), Passport strategies |
| MFA | OTP via email/SMS (otplib TOTP) |
| SSO | Azure Entra ID OIDC for CMS staff |
| Authorization | Dynamic RBAC via @Roles() + RolesGuard + role_permissions table |
| Rate Limiting | @nestjs/throttler (100 req/min configurable) |
| Input Validation | class-validator DTOs on all endpoints |
| Security Headers | @fastify/helmet |
| CORS | Configurable allowed origins |
| Soft Delete | All entities (except AuditLog) use deletedAt column |
| Audit Trail | Immutable AuditLog for all mutations |
| Password | bcrypt (10 rounds), 8+ chars with complexity |
| Lockout | 5 failed attempts, 15min lockout |
| Session Timeout | 30min inactivity via Redis |

## Compliance Requirements

| Standard | Key Requirements |
|----------|-----------------|
| SOC 2 Type II | Audit trail, access controls, encryption, monitoring |
| HIPAA | PHI protection, minimum necessary, BAAs |
| RA 10173 (PH DPA) | Consent, data retention, breach notification |

Data retention: employee records 5yr, sessions 7yr, audit logs 7yr. Deleted accounts anonymized after 90 days.

## Related Docs

- [Setup Guide](../GUIDES/setup.md) - Installation
- [Development Guide](../GUIDES/development.md) - Coding patterns
- [API Reference](../API/endpoints.md) - All endpoints
