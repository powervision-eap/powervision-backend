# Azure Best Practices — PowerVision Backend

This document covers the Azure and Kubernetes best practices implemented in the PowerVision backend, aligned with the [Microsoft Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/) pillars: **Reliability**, **Security**, **Cost Optimization**, **Operational Excellence**, and **Performance Efficiency**.

---

## Table of Contents

1. [Connection Pooling](#1-connection-pooling)
2. [Retry with Exponential Backoff](#2-retry-with-exponential-backoff)
3. [Azure Cache for Redis (Production)](#3-azure-cache-for-redis-production)
4. [Secrets Management — Azure Key Vault](#4-secrets-management--azure-key-vault)
5. [Managed Identity — Workload Identity](#5-managed-identity--workload-identity)
6. [TLS Everywhere (HIPAA)](#6-tls-everywhere-hipaa)
7. [Least-Privilege Database Users](#7-least-privilege-database-users)
8. [Network Policies (Zero-Trust)](#8-network-policies-zero-trust)
9. [Azure Front Door + WAF (Production)](#9-azure-front-door--waf-production)
10. [Observability — Application Insights + Prometheus](#10-observability--application-insights--prometheus)
11. [Container Security Hardening](#11-container-security-hardening)
12. [Graceful Shutdown & Zero-Downtime Deploys](#12-graceful-shutdown--zero-downtime-deploys)
13. [Auto-Scaling & High Availability](#13-auto-scaling--high-availability)
14. [Rate Limiting (Defense in Depth)](#14-rate-limiting-defense-in-depth)
15. [CI/CD Security Scanning](#15-cicd-security-scanning)
16. [Swagger / API Documentation](#16-swagger--api-documentation)
17. [Session Lifecycle Management](#17-session-lifecycle-management)
18. [Pod Security Standards (PSS)](#18-pod-security-standards-pss)

---

## 1. Connection Pooling

**Pillar:** Performance Efficiency

Azure Database for PostgreSQL has a per-server connection limit. Without pooling, each request opens a new TCP connection → SSL handshake → auth, adding ~50ms latency.

**Configuration** (`src/config/database.config.ts`):

| Setting | Value | Purpose |
|---------|-------|---------|
| `DB_POOL_MAX` | 20 | Maximum connections in pool |
| `DB_POOL_MIN` | 5 | Pre-warmed connections |
| `DB_POOL_IDLE_TIMEOUT` | 30s | Close idle connections |
| `DB_POOL_TIMEOUT` | 2s | Timeout for acquiring connection |

**Health check:** `GET /health/db/pool` (admin-only) returns current pool stats.

---

## 2. Retry with Exponential Backoff

**Pillar:** Reliability

Transient failures (network blips, Azure service restarts, rate limiting) are handled automatically by `RetryInterceptor` (`src/common/interceptors/retry.interceptor.ts`).

| Setting | Value |
|---------|-------|
| Max retries | 3 |
| Backoff | Exponential: 1s → 2s → 4s |
| Retryable codes | 408, 429, 500, 502, 503, 504 |
| Network errors | `ECONNRESET`, `ETIMEDOUT` |

---

## 3. In-Cluster Redis (All Environments)

**Pillar:** Cost Optimization, Simplicity

All environments use in-cluster Redis (`redis:7-alpine`). Azure Cache for Redis is **not required** for SOC 2 compliance — Redis stores ephemeral data only (session cache, rate-limit counters, BullMQ job queues). The source of truth is always PostgreSQL.

| Environment | Redis | Volume |
|-------------|-------|--------|
| **Dev** | In-cluster (`redis:7-alpine`) | `emptyDir` |
| **Staging** | In-cluster (`redis:7-alpine`) | `emptyDir` |
| **Production** | In-cluster (`redis:7-alpine`) | `emptyDir` |

**If Redis restarts:**
- Sessions: Users re-authenticate (tokens still valid in DB)
- Rate limits: Counters reset (acceptable)
- BullMQ: Active jobs retry, repeatable jobs re-register automatically

**Cost savings:** ~$90-120/month by not using Azure Cache for Redis.

**Future upgrade path:** If Redis data persistence becomes critical (e.g., long-running job state), upgrade to Azure Cache for Redis Premium P1 with VNet integration.

---

## 4. Secrets Management — Azure Key Vault

**Pillar:** Security

Secrets are never stored in code, ConfigMaps, or environment variable files.

| Layer | Mechanism |
|-------|-----------|
| **Local dev** | `.env` file (gitignored) |
| **AKS** | Azure Key Vault CSI driver → K8s Secret `backend-secrets` |

**Secrets in Key Vault** (`k8s/secret.yaml`):
- `postgres-admin-password` → `DB_PASSWORD`
- `jwt-secret` → `JWT_SECRET`
- `session-secret` → `SESSION_SECRET`
- `azure-storage-connection-string` → `AZURE_STORAGE_CONNECTION_STRING`
- `redis-password` → `REDIS_PASSWORD`
- `appinsights-connection-string` → `APPLICATIONINSIGHTS_CONNECTION_STRING`

**Application-level cache** (`AzureKeyVaultService`):
- 60-second TTL for in-memory caching of fetched secrets
- `clearCache()` method for immediate invalidation on rotation
- Graceful fallback to env vars if Key Vault is unreachable

---

## 5. Managed Identity — Workload Identity

**Pillar:** Security

No service principal passwords or client secrets in config. AKS pods authenticate to Azure services via Workload Identity (successor to AAD Pod Identity).

```yaml
# k8s/base/serviceaccount.yaml
annotations:
  azure.workload.identity/client-id: ""   # Set per environment
  azure.workload.identity/tenant-id: ""   # Set per environment
```

**Used by:** Key Vault CSI driver, Blob Storage, Communication Services, Notification Hubs.

---

## 6. TLS Everywhere (HIPAA)

**Pillar:** Security

HIPAA requires encryption in transit for all environments, not just production.

| Environment | TLS | Certificate |
|-------------|-----|-------------|
| Dev | ✅ | cert-manager / Let's Encrypt |
| Staging | ✅ | cert-manager / Let's Encrypt |
| Production | ✅ | Azure Front Door managed cert |

**Database:** `DB_SSL=true` in all AKS environments. `rejectUnauthorized=true` in production.

**Redis:** `REDIS_TLS=true` in production (Azure Cache for Redis port 6380).

---

## 7. Least-Privilege Database Users

**Pillar:** Security

Each environment uses a dedicated database user with minimal permissions (no DDL, no superuser):

| Environment | DB User | Permissions |
|-------------|---------|-------------|
| Dev | `app_dev` | SELECT, INSERT, UPDATE, DELETE |
| Staging | `app_staging` | SELECT, INSERT, UPDATE, DELETE |
| Production | `app_prod` | SELECT, INSERT, UPDATE, DELETE |

**Setup SQL:**
```sql
CREATE ROLE app_prod LOGIN PASSWORD '...' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_prod;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_prod;
```

Migrations should be run by a separate `app_migrations` user with DDL privileges, invoked via a CI/CD job — not the application runtime user.

**Setup script:** [`scripts/db-setup-users.sql`](../scripts/db-setup-users.sql) — run as superuser on each environment.

---

## 8. Network Policies (Zero-Trust)

**Pillar:** Security

Network policies restrict both ingress and egress traffic at the pod level.

**Backend pods** (`k8s/base/networkpolicy.yaml`):

| Direction | Allowed | Port |
|-----------|---------|------|
| Ingress | kube-system, same namespace | 3000 |
| Egress | kube-dns | 53 (UDP/TCP) |
| Egress | In-cluster Redis | 6379 |
| Egress | Azure Cache for Redis | 6380 |
| Egress | Azure PostgreSQL | 5432 |
| Egress | Azure services (HTTPS) | 443 |

**Redis pods:** Ingress from backend only (port 6379), egress to DNS only.

---

## 9. Application Gateway WAF_v2 (Production)

**Pillar:** Security, Reliability

Production traffic flows through Azure Application Gateway with WAF_v2, provisioned by Bicep (`infra/modules/appgateway.bicep`):

```
Client → App Gateway WAF_v2 → AKS → Backend/Web Pods
```

**Architecture — two separate repos, one namespace:**

| Repo | Ingress Host | Ingress Controller |
|------|-------------|-------------------|
| `powervision-backend` | `api.powervision.com` | App Gateway (prod) / NGINX (dev/staging) |
| `powervision-web` | `cms.powervision.com` | App Gateway (prod) / NGINX (dev/staging) |

Both deploy to the same `powervision` namespace. The web's BFF proxy reaches the backend via internal cluster DNS (`http://backend:80`).

**WAF rules (managed by Bicep):**
- OWASP 3.2 managed ruleset (SQL injection, XSS, LFI, RFI)
- Bot Manager ruleset
- Custom rate-limit rules
- Prevention mode (blocks, not just detects)

**Ingress annotations** (prod only):
- `kubernetes.io/ingress.class: azure/application-gateway`
- SSL redirect, connection draining, health probes
- WAF policy reference via `appgw.ingress.kubernetes.io/waf-policy-for-path`

> **Note:** WAF is production-only. Dev and staging use NGINX ingress with cert-manager TLS.

---

## 10. Observability — Application Insights + Prometheus

**Pillar:** Operational Excellence

### Application Insights

Initialized before NestJS bootstrap in `src/main.ts`:
- Auto-collect: requests, performance, exceptions, dependencies, console logs
- Connection string stored in Azure Key Vault (not in ConfigMap)

### Prometheus Metrics

Endpoint: `GET /metrics` (public, no auth — scraped by Prometheus)

**Default metrics** (via `prom-client`):
- `process_cpu_*` — CPU usage
- `nodejs_heap_*` — Memory/heap stats
- `nodejs_eventloop_*` — Event loop lag
- `nodejs_gc_*` — Garbage collection

**Custom metrics:**

| Metric | Type | Labels |
|--------|------|--------|
| `http_request_duration_seconds` | Histogram | method, route, status_code |
| `http_requests_total` | Counter | method, route, status_code |
| `auth_failures_total` | Counter | reason |
| `queue_jobs_processed_total` | Counter | queue, status |

**Deployment annotations** (`k8s/base/deployment.yaml`):
```yaml
prometheus.io/scrape: "true"
prometheus.io/port: "3000"
prometheus.io/path: "/metrics"
```

---

## 11. Container Security Hardening

**Pillar:** Security

| Control | Implementation |
|---------|---------------|
| Non-root user | `runAsUser: 1001`, `runAsNonRoot: true` |
| Read-only filesystem | `readOnlyRootFilesystem: true` |
| Drop all capabilities | `capabilities: { drop: [ALL] }` |
| Seccomp profile | `RuntimeDefault` |
| No privilege escalation | `allowPrivilegeEscalation: false` |
| Multi-stage Docker build | Builder → slim runner, `npm ci --omit=dev` |
| Resource limits | CPU/memory requests and limits on all containers |
| Resource quotas | Namespace-level `ResourceQuota` and `LimitRange` |

---

## 12. Graceful Shutdown & Zero-Downtime Deploys

**Pillar:** Reliability

| Mechanism | Configuration |
|-----------|--------------|
| Rolling update strategy | `maxSurge: 1`, `maxUnavailable: 0` (base) |
| NestJS shutdown hooks | `app.enableShutdownHooks()` in `main.ts` |
| preStop hook | `sleep 5` — gives ingress 5s to remove pod from endpoints |
| Termination grace period | 30s for BullMQ workers to finish active jobs |
| PodDisruptionBudget | `minAvailable: 1` — at least 1 pod during voluntary disruptions |
| Startup probe | Allows up to 150s for app initialization (failureThreshold: 30 × 5s) |
| Revision history | `revisionHistoryLimit: 5` for easy rollbacks |

**Pod lifecycle during deployment:**
```
1. New pod starts, passes startup probe
2. New pod passes readiness probe → added to endpoints
3. Old pod receives preStop → sleep 5s (removed from endpoints)
4. Old pod receives SIGTERM → NestJS drains connections
5. BullMQ workers finish active jobs within 30s grace period
6. Old pod terminates
```

---

## 13. Auto-Scaling & High Availability

**Pillar:** Performance Efficiency, Reliability

### HPA (Horizontal Pod Autoscaler)

| Setting | Dev | Staging | Production |
|---------|-----|---------|-----------|
| Min replicas | 1 | 1 | 3 |
| Max replicas | 3 | 3 | 10 |
| CPU target | 70% | 70% | 70% |
| Memory target | 80% | 80% | 80% |
| Scale-up window | 60s | 60s | 60s |
| Scale-down window | 300s | 300s | 300s |

### Topology Spread

| Environment | Strategy | Behavior |
|-------------|----------|----------|
| Dev | Pod anti-affinity (preferred) | Spread across nodes |
| Staging | `topologySpreadConstraints` | Best-effort AZ spread (`ScheduleAnyway`) |
| Production | `topologySpreadConstraints` | Strict AZ spread (`DoNotSchedule`) |

---

## 14. Rate Limiting (Defense in Depth)

**Pillar:** Security, Reliability

Rate limiting is applied at multiple layers:

| Layer | Mechanism | Config |
|-------|-----------|--------|
| Azure Front Door WAF | Custom rate-limit rule | 100 req/min per IP (prod) |
| NGINX Ingress | `limit-rps` annotation | 50 rps, burst 5x (prod) |
| NestJS Global | `ThrottlerModule` | 100 req/60s (all envs) |
| NestJS Per-endpoint | `@Throttle()` decorator | e.g., 5 req/60s on `/auth/register` |

**Test environment:** `ThrottleBehindLoginGuard` bypasses application-level throttling when `NODE_ENV=test` to prevent E2E test flakiness.

---

## Environment Matrix

| Feature | Dev | Staging | Production |
|---------|-----|---------|-----------|
| Redis | In-cluster | In-cluster | In-cluster |
| TLS | ✅ cert-manager | ✅ cert-manager | ✅ Azure Front Door |
| WAF | ❌ | ❌ | ✅ Azure Front Door WAF |
| DB User | `app_dev` | `app_staging` | `app_prod` |
| DB SSL | ✅ | ✅ | ✅ (`rejectUnauthorized`) |
| Key Vault | Optional | ✅ | ✅ |
| App Insights | Optional | ✅ | ✅ |
| Prometheus | ✅ | ✅ | ✅ |
| Network Policy | ✅ | ✅ | ✅ |
| Swagger | ✅ (local only) | ❌ | ❌ |
| CSP Headers | ❌ | ✅ | ✅ |
| Security Scan | ✅ (CI) | ✅ (CI) | ✅ (CI + Trivy) |
| Pod replicas | 1 | 1 | 3 |
| HPA max | 3 | 3 | 10 |
| Zone spread | Node-level | Best-effort AZ | Strict AZ |

---

## 15. CI/CD Security Scanning

**Pillar:** Security

The CI/CD pipeline includes two layers of security scanning:

### Dependency Audit

Runs `npm audit --audit-level=high --omit=dev` on every push/PR. Fails the build if any production dependency has a known HIGH or CRITICAL vulnerability.

### Container Image Scanning (Trivy)

After the Docker image is built and pushed to ACR, [Trivy](https://github.com/aquasecurity/trivy) scans it for OS-level and library vulnerabilities. Blocks deployment on CRITICAL/HIGH findings (ignores unfixed CVEs).

```yaml
# .github/workflows/ci-cd.yml
- name: Trivy vulnerability scan
  uses: aquasecurity/trivy-action@0.28.0
  with:
    image-ref: ${{ env.ACR_REGISTRY }}/${{ env.IMAGE_NAME }}:${{ needs.prepare.outputs.version }}
    severity: CRITICAL,HIGH
    exit-code: "1"
    ignore-unfixed: true
```

**Pipeline order:** Lint → Unit Tests → E2E Tests → Security Scan → Build → Docker Push + Trivy → Deploy

---

## 16. Swagger / API Documentation

**Pillar:** Security

Swagger UI is only available in local development (`NODE_ENV=development`). It is **disabled in staging and production** to prevent API surface area exposure.

| Environment | Swagger (`/docs`) | CSP Headers |
|-------------|-------------------|-------------|
| Development | ✅ Enabled | ❌ Disabled (for Swagger UI) |
| Staging | ❌ Disabled | ✅ Enabled |
| Production | ❌ Disabled | ✅ Enabled |

```typescript
// src/main.ts
const isDev = process.env.NODE_ENV === 'development';
```

---

## 17. Session Lifecycle Management

**Pillar:** Security, Reliability

User sessions are managed end-to-end with creation, validation, timeout, and cleanup:

| Phase | Mechanism |
|-------|-----------|
| **Creation** | `issueTokens()` creates a `UserSession` record with calculated `expiresAt` |
| **Validation** | `SessionActivityGuard` checks for an active, non-revoked session on every authenticated request |
| **Activity tracking** | Last activity timestamp updated in Redis cache per request |
| **Timeout** | `ScheduledProcessor` (BullMQ cron) revokes sessions idle > 30 minutes |
| **Cleanup** | `token-cleanup` job deletes revoked sessions older than 24 hours |
| **Audit** | Session revocation logged to `AuditLog` with reason and inactivity duration |

All scheduled jobs use BullMQ repeatable jobs (not `@nestjs/schedule`) to ensure **single-worker execution across all AKS pods**.

---

## 18. Pod Security Standards (PSS)

**Pillar:** Security

The `powervision` namespace enforces the **restricted** Pod Security Standard via Kubernetes Pod Security Admission (AKS 1.25+).

```yaml
# k8s/base/namespace.yaml
labels:
  pod-security.kubernetes.io/enforce: restricted
  pod-security.kubernetes.io/warn: restricted
```

This enforces:
- Non-root containers (`runAsNonRoot: true`)
- Drop all capabilities (`capabilities: { drop: [ALL] }`)
- Read-only root filesystem
- Seccomp profile (`RuntimeDefault`)
- No privilege escalation

Any pod that violates these constraints will be **rejected** by the admission controller.

---

## References

- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
- [AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
- [Azure Cache for Redis Best Practices](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/cache-best-practices)
- [Azure Key Vault CSI Driver](https://azure.github.io/secrets-store-csi-driver-provider-azure/)
- [Azure Front Door WAF](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview)
- [HIPAA on Azure](https://learn.microsoft.com/en-us/azure/compliance/offerings/offering-hipaa-us)
