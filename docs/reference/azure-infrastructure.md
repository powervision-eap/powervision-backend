# PowerVision — Azure Infrastructure Reference
> **Last verified: 2026-03-06 10:55 GMT+8** · Subscription `b121dda3-db22-439a-9471-7dc1e9b9d56d` · Tenant `a5ae1bb5-3388-4ddb-a2e4-cd002451dc8a`
>
> This is the **single source of truth** for Azure infrastructure across all environments.
> All other infra docs have been archived — do not create parallel references.

---

## Table of Contents

1. [Environment Status](#1-environment-status)
2. [Azure Resources — Dev (Live)](#2-azure-resources--dev-live)
3. [Azure Resources — Staging & Prod (Planned)](#3-azure-resources--staging--prod-planned)
4. [Comparison Table](#4-comparison-table)
5. [Networking](#5-networking)
6. [Key Vault Secrets](#6-key-vault-secrets)
7. [Kubernetes Workloads](#7-kubernetes-workloads)
8. [Bicep Modules](#8-bicep-modules)
9. [CI/CD Pipeline](#9-cicd-pipeline)
10. [Deployment Guide](#10-deployment-guide)
11. [Cost Breakdown](#11-cost-breakdown)
12. [RBAC & Access Control](#12-rbac--access-control)
13. [Remaining Blockers](#13-remaining-blockers)

---

## 1. Environment Status

| | Dev | Staging | Prod |
|---|:---:|:---:|:---:|
| **Deployed** | ✅ Live | ⏳ Not deployed | ⏳ Not deployed |
| **SOC 2 scope** | ❌ Out of scope | ❌ Out of scope | ✅ In scope |
| **Monthly cost** | **~$53/mo** ⚡ | ~$53/mo (est.) ⚡ | ~$990/mo (est.) |
| **Resource group** | `powervision-dev-rg` | `powervision-staging-rg` | `powervision-prod-rg` |
| **Region** | Southeast Asia | Southeast Asia | Southeast Asia |

---

## 2. Azure Resources — Dev (Live)

### Compute: AKS

| Property | Value |
|---|---|
| Cluster | `powervision-dev-aks` · Free tier · K8s `1.33.6` · Upgrade channel `patch` |
| Node pool | `apppool` · System mode · `Standard_B2als_v2` (2 vCPU / 4 GB) |
| Node | `aks-apppool-18351501-vmss000000` · IP `10.2.0.33` · Ubuntu 22.04.5 |
| OS disk | **64 GB Managed** (was 128 GB — reduced 2026-03-05, saves ~$5/mo) |
| Autoscaler | min=1, max=2, maxSurge=1 |
| OIDC + Workload Identity | ✅ Enabled |
| AAD / Entra auth | ❌ (out of scope for dev) |
| Monitoring addon | ❌ Off (no ama-logs — freed ~490 Mi memory) |
| Diagnostic settings | ❌ All off (6 resources × 0 settings) |
| Azure Policy | AKS addon ❌ Off · 4 RG-level assignments (DoNotEnforce / audit only) |
| Outbound IP | `20.43.146.235` |
| Ingress IP | `20.43.186.184` (ingress-nginx, hostNetwork) |

### Database: PostgreSQL

| Property | Value |
|---|---|
| Server | `powervision-dev-postgres` · `Standard_B1ms` Burstable · v15 |
| Storage | 32 GB · 7-day backup · no HA · no geo-backup |
| Network | Public access (dev intentional) |
| DB user | `app_dev` (least-privilege; `pgadmin` for migrations only) |
| Firewall | No rules (public access, dev intentional) |

### Key Vault

| Property | Value |
|---|---|
| Vault | `powervision-dev-kv` · Standard · RBAC · purge protection · soft delete 90 days |
| Network | Public (dev) |
| Secrets | 14 (see [Key Vault Secrets](#6-key-vault-secrets)) |

### ACR

| Property | Value |
|---|---|
| Registry | `powervisiondevacr` · Basic · admin disabled |
| Images | `powervision-backend` (15 tags) · `powervision-web` (15 tags) |
| Platforms | `linux/amd64` (arm64 removed from CI 2026-03-06 — QEMU emulation added ~20min; AKS runs amd64) |

### Other Resources

| Resource | Name | SKU | Notes |
|---|---|---|---|
| Storage | `powervisiondevsa` | Standard LRS | HTTPS · TLS 1.2 · blob public disabled · shared key disabled |
| SignalR | `powervision-dev-signalr` | Free_F1 | `disableLocalAuth: true` ✅ · 20 connections |
| Log Analytics | `powervision-dev-logs` | PerGB2018 | 30-day retention · daily cap 0.5 GB · ~1.6 MB/day ingestion |
| App Insights | `powervision-dev-insights` | Workspace-based | 20% sampling · metric alert disabled |
| Comms | `powervision-dev-comms` | Free | ACS + Email · domain linked ✅ · OTP working ✅ |
| Notification Hub | `powervision-dev-nh` | Free | Push notification testing |
| Managed Identity | `powervision-dev-backend-mi` | — | UAMI · 5 RBAC roles · federated credential `backend-sa-federation` |
| DNS Zone | `powervision.com` | — | NS on Cloudflare (not Azure NS) |
| Resource Locks | 4 × CanNotDelete | — | AKS, Key Vault, PostgreSQL, Storage |

### Diagnostic Settings (All Disabled)

| Resource | Settings Count | Reason |
|---|---|---|
| AKS | 0 | Dev out of SOC 2 scope — saves ~$77/mo kube-audit + ~$33/mo OMS |
| ACR | 0 | Dev out of scope |
| Key Vault | 0 | Dev out of scope |
| PostgreSQL | 0 | Dev out of scope |
| SignalR | 0 | Was generating 4,200 AzureMetrics/day — deleted 2026-03-05 |
| Comms | 0 | Dev out of scope |

---

## 3. Azure Resources — Staging & Prod (Planned)

### Staging — Same as dev (not yet deployed)

Identical Bicep config to dev. Same SKUs, same services. Shares ACR with dev.

**Blockers:** CI/CD `staging` job is `if: false` · DNS not configured.

### Prod — Full SOC 2 Stack

| Resource | SKU | Key Differences from Dev |
|---|---|---|
| AKS | Standard tier · `Standard_D2s_v5` × 3 | Zone-redundant · AAD auth · disableLocalAccounts · Defender · OMS · kube-audit |
| PostgreSQL | `Standard_D2s_v3` GP · 64 GB | 35-day backup · geo-redundant · zone-redundant HA · **private endpoint** |
| Key Vault | Standard | **Private endpoint** · diagnostics on |
| ACR | Standard (dedicated `powervisionprodacr`) | Defender vulnerability scanning |
| Storage | Standard ZRS | Zone-redundant |
| SignalR | Standard_S1 ($48/mo) | 1,000 connections |
| App Gateway | WAF_v2 | OWASP 3.2 · Bot Manager |
| Log Analytics | 365-day hot + 6-year archive | Full diagnostic ingestion |
| Defender | 5 Standard plans | AKS + Storage + ACR + PG + KV |
| Azure Policy | Default (enforced) | Blocks non-compliant resources |

---

## 4. Comparison Table

### AKS

| | Dev | Staging | Prod |
|---|---|---|---|
| Tier | Free | Free | **Standard** |
| VM | `B2als_v2` (2c/4G) | `B2als_v2` (2c/4G) | **`D2s_v5` (2c/8G)** |
| Nodes | 1 (scale to 2) | 1 (scale to 2) | **3 (scale to 6)** |
| OS disk | 64 GB Managed | 64 GB Managed | **Ephemeral** |
| Zones | ❌ | ❌ | **✅ 3 AZs** |
| AAD auth | ❌ | ❌ | **✅** |
| Monitoring | ❌ Off | ❌ Off | **✅ On** |
| Diagnostics | ❌ All off | ❌ All off | **✅ All on** |
| Policy | Audit | **Enforced** | **Enforced** |

### PostgreSQL

| | Dev | Staging | Prod |
|---|---|---|---|
| SKU | B1ms (1c/2G) | B1ms (1c/2G) | **D2s_v3 (2c/8G)** |
| Storage | 32 GB | 32 GB | **64 GB** |
| Backup | 7 days | 7 days | **35 days + geo** |
| HA | ❌ | ❌ | **✅ Zone-redundant** |
| Network | Public | Public | **Private endpoint** |

### Ingress

| | Dev | Staging | Prod |
|---|---|---|---|
| Edge | ingress-nginx Helm | ingress-nginx Helm | **App Gateway WAF_v2** |
| Web URL | `powervision-dev-ing.southeastasia.cloudapp.azure.com` | `cms-staging.powervision.com` | `cms.powervision.com` |
| Backend URL | BFF proxy only | `api-staging.powervision.com` | `api.powervision.com` |
| TLS | cert-manager / LE | cert-manager / LE | App Gateway managed |

### K8s Workloads

| | Dev | Staging | Prod |
|---|---|---|---|
| Backend replicas | 1 (HPA 1–3) | 1 (HPA 1–3) | **3 (HPA 3–10)** |
| Web replicas | 1 (HPA 1–3) | 1 (HPA 1–3) | **2 (HPA)** |
| Backend CPU | 50m/500m | 100m/300m | 500m/1 |
| Backend mem | 192Mi/512Mi | 256Mi/384Mi | 512Mi/1Gi |
| Web CPU | 50m/500m | 100m/300m | 200m/1 |
| Web mem | 128Mi/512Mi | 256Mi/384Mi | 512Mi/1Gi |
| Rolling update | maxSurge=1 maxUnavailable=0 | same | same |
| Backend PDB | maxUnavailable:1 | maxUnavailable:1 | **minAvailable:2** |
| Web PDB | maxUnavailable:1 | maxUnavailable:1 | **minAvailable:1** |
| Topology | Anti-affinity (prefer) | Zone spread (prefer) | **Zone spread (strict)** |
| Redis | emptyDir | emptyDir | **PVC 4Gi premium** |

### Security Context (all envs, both services)

| | Backend | Web |
|---|---|---|
| runAsNonRoot | ✅ (uid 1001) | ✅ (uid 1001) |
| readOnlyRootFilesystem | ✅ | ❌ (Next.js ISR cache) |
| drop ALL caps | ✅ | ✅ |
| seccomp RuntimeDefault | ✅ | ✅ |
| Workload Identity | ✅ | ✅ |

---

## 5. Networking

### VNet — `powervision-dev-vnet` (`10.2.0.0/16`)

| Subnet | CIDR | Used By |
|---|---|---|
| `aks-subnet` | `10.2.0.0/20` | AKS nodes + pods |
| `db-subnet` | `10.2.16.0/24` | PostgreSQL (VNet delegation for prod) |
| `redis-subnet` | `10.2.17.0/24` | Reserved (prod Azure Cache for Redis) |
| `keyvault-subnet` | `10.2.18.0/24` | Reserved (prod Key Vault private endpoint) |
| `appgateway-subnet` | `10.2.19.0/24` | Reserved (prod App Gateway WAF_v2) |

### NSG — `powervision-dev-aks-nsg` (attached to AKS subnet)

| Rule | Priority | Source | Port | Action |
|---|---|---|---|---|
| AllowHttpsInbound | 100 | Any | 443 | Allow |
| AllowHttpInbound | 110 | Any | 80 | Allow |
| AllowAzureLoadBalancerInbound | 120 | AzureLoadBalancer | * | Allow |
| **AllowVnetInboundTraffic** | **200** | VirtualNetwork | * | **Allow** |
| DenyAllOtherInbound | 4000 | Any | * | Deny |

> ⚠️ **Do NOT remove AllowVnetInboundTraffic (priority 200).** Without it, DenyAll at 4000 overrides the Azure default AllowVnetInBound at 65000, breaking all inter-node traffic (DNS, kubelet, konnectivity). Symptoms: `kubectl logs` returns 504, pods crash with DNS timeout, CoreDNSUnreachable.

### K8s Services (internal)

| Service | Type | Cluster IP | Port |
|---|---|---|---|
| backend | ClusterIP | 172.16.5.63 | 80 |
| web | ClusterIP | 172.16.7.18 | 80 |
| redis | ClusterIP | 172.16.125.6 | 6379 |

DNS service CIDR: `172.16.0.0/16` · DNS: `172.16.0.10`

### Ingress (Dev)

ingress-nginx community Helm chart v4.14.3 · `hostNetwork: true` · `externalTrafficPolicy: Local` · class `nginx`
- Ingress IP: `20.43.186.184`
- TLS cert: `web-dev-tls` · Let's Encrypt R12 · valid Mar 3 – Jun 1 2026 · auto-renew via cert-manager
- Hostname: `powervision-dev-ing.southeastasia.cloudapp.azure.com`

---

## 6. Key Vault Secrets

**Vault:** `powervision-dev-kv` · Naming convention: `UPPERCASE-WITH-HYPHENS`

| Secret | Used By | Notes |
|---|---|---|
| `APPINSIGHTS-CONNECTION-STRING` | Web (build-arg + configmap) | InstrumentationKey `41e214fd` |
| `AZURE-AD-CLIENT-SECRET` | Backend (Entra SSO) | Same app registration as MICROSOFT_GRAPH |
| `AZURE-COMMUNICATION-CONNECTION-STRING` | Backend (ACS/Email) | |
| `AZURE-EMAIL-SENDER` | Backend | |
| `DATABASE-PASSWORD` | Backend (`app_dev` user) | |
| `DATABASE-URL` | Backend | Full connection string |
| `ENCRYPTION-KEY` | Backend | |
| `JWT-SECRET` | Backend + Web | |
| `REDIS-PASSWORD` | Backend + Redis pod | |
| `SESSION-SECRET` | Backend + Web | |
| `azure-storage-key` | Bicep (auto-populated) | lowercase — legacy |
| `entra-client-secret` | Backend | lowercase — legacy alias of AZURE-AD-CLIENT-SECRET |
| `notification-hub-connection-string` | Bicep (auto-populated) | lowercase — legacy |
| `postgres-admin-password` | Bicep deploy + migrations | lowercase — legacy |

> **CI/CD sync:** `.github/actions/sync-keyvault-secrets/action.yml` pulls secrets from KV → creates K8s `backend-secrets` Opaque secret. Web reads `JWT_SECRET` + `SESSION_SECRET` from this secret via `secretKeyRef`.

---

## 7. Kubernetes Workloads

### Dev — Live State (2026-03-06)

| Pod | Status | CPU | Memory |
|---|---|---|---|
| `backend-9c57454b5-xwx7j` | Running · 0 restarts | 6m | 125Mi |
| `redis-7b7f978688-gxvbj` | Running · 0 restarts | 5m | 9Mi |
| `web-5689b4747b-z58j4` | Running · 0 restarts | 2m | 30Mi |

**Node utilisation:** CPU 8% (156m) · Memory 63% (1,995Mi / ~3,200Mi)

**Images:** backend `0.3.23` · web `0.2.22` · amd64 (CI builds amd64 only; Dockerfiles support multi-arch)

**HPA:** backend 22% CPU / 64% mem (1 replica) · web 2% CPU / 60% mem (1 replica) *(point-in-time; varies with load)*

### Kustomize Structure

```
k8s/
  base/                     # Shared across all envs
    deployment.yaml         # Rolling update, security context, probes, secrets
    configmap.yaml          # NODE_ENV, PORT, DB config, Azure endpoints
    service.yaml            # ClusterIP
    serviceaccount.yaml     # Workload Identity annotations
    pdb.yaml                # maxUnavailable: 1
    hpa.yaml                # CPU 70%, Memory 80%
    redis.yaml              # redis:7-alpine + ClusterIP (backend only)
    networkpolicy.yaml      # Pod-level network isolation
  overlays/
    dev/                    # ✅ Active — resource limits, configmap patch, ingress
    staging/                # ⏳ Configured but not deployed
    prod/                   # ⏳ Configured — PDB override, WAF annotations, PVC
```

---

## 8. Bicep Modules

**Root:** `infra/main.bicep` · Params: `main.dev.bicepparam` · `main.staging.bicepparam` · `main.prod.bicepparam`

| Module | Dev | Staging | Prod | Notes |
|---|---|---|---|---|
| `networking.bicep` | ✅ | ✅ | ✅ | VNet + NSG + subnets |
| `aks.bicep` | ✅ B2als_v2 ×1 | ✅ B2als_v2 ×1 | ✅ D2s_v5 ×3 | AAD profile scaffolded · `patch` upgrade channel · autoscaler all envs |
| `postgresql.bicep` | ✅ B1ms 32GB | ✅ B1ms 32GB | ✅ D2s_v3 64GB ZR | AllowAzureServices conditional (skip when VNet) |
| `keyvault.bicep` | ✅ | ✅ | ✅ | Private endpoint + DNS zone for prod |
| `storage.bicep` | ✅ LRS | ✅ LRS | ✅ ZRS | |
| `acr.bicep` | ✅ Basic | ✅ Basic | ✅ Standard | |
| `signalr.bicep` | ✅ Free | ✅ Free | ✅ Standard_S1 | disableLocalAuth all envs |
| `communication.bicep` | ✅ Free | ✅ Free | ✅ Paid | Domain linking fixed |
| `notificationhub.bicep` | ✅ Free | ✅ Free | ✅ Basic $10/mo | |
| `workload-identity.bicep` | ✅ | ✅ | ✅ | UAMI + 5 RBAC + federated credential |
| `monitoring.bicep` | ✅ 30d | ✅ 30d | ✅ 365d | |
| `budget.bicep` | ✅ $100 | ✅ $150 | ✅ $1,500 | 80%/100% actual + 90% forecast alerts |
| `appgateway.bicep` | ❌ | ❌ | ✅ WAF_v2 | Prod only |
| `defender.bicep` | ❌ Free | ❌ Free | ✅ 5 Standard plans | |
| `policy.bicep` | ✅ Audit | ✅ Enforced | ✅ Enforced | |
| `resource-locks.bicep` | ✅ | ✅ | ✅ | AKS + KV + PG + Storage |

---

## 9. CI/CD Pipeline

### Repos & Branches

| Repo | Dev | Staging | Prod |
|---|---|---|---|
| `powervision-eap/powervision-backend` | `develop` | `staging` | `main` |
| `powervision-eap/powervision-web` | `develop` | `staging` | `main` |

### Deploy Trigger

CI runs on every push. **Deploy steps are disabled** (`if: false`) — GitHub free tier does not include enough Actions minutes for Docker builds. Deploys are done manually via `docker build/push` + `kubectl set image`.

```
develop push → CI only (lint, test, security)
staging push → CI only (if: false — not yet enabled)
main push    → CI only (if: false — not yet enabled)
```

### Pipeline Steps (CI only — deploy disabled)

```
Push → Lint & Typecheck
     → Unit Tests (PG + Redis service containers)
     → E2E Tests (backend only — currently disabled, pre-existing failure)
     → Security Scan:
         • Semgrep SAST (OWASP Top 10, secrets, TypeScript — BLOCKING)
         • npm audit --audit-level=critical (BLOCKING)
     → Build check
```

Deploy steps (disabled — manual deploy instead):
```
     → Build & Push Docker image → ACR (linux/amd64)
     → Trivy image scan (CRITICAL/HIGH — BLOCKING)
     → Sync Key Vault → K8s Secret
     → kubectl apply (Kustomize overlay)
     → kubectl rollout status
```

All security scans are **blocking** — no `continue-on-error`.

### GitHub Secrets (OIDC — no stored credentials)

| Secret | Value |
|---|---|
| `AZURE_CLIENT_ID` | `powervision-github-deploy` SP (`12d4e807-4f96-45f2-8f30-5f762dace035`) |
| `AZURE_TENANT_ID` | `a5ae1bb5-3388-4ddb-a2e4-cd002451dc8a` |
| `AZURE_SUBSCRIPTION_ID` | `b121dda3-db22-439a-9471-7dc1e9b9d56d` |
| `APPINSIGHTS_CONNECTION_STRING` | Environment-level secret |

---

## 10. Deployment Guide

### Deploy to Dev (Manual — primary method)

```bash
# 1. Build & push image
cd powervision-backend   # or powervision-web
VERSION=$(node -e "console.log(require('./package.json').version)")
az acr login --name powervisiondevacr
docker build --platform linux/amd64 -t powervisiondevacr.azurecr.io/powervision-backend:${VERSION} .
docker push powervisiondevacr.azurecr.io/powervision-backend:${VERSION}

# 2. Rolling update
kubectl set image deployment/backend backend=powervisiondevacr.azurecr.io/powervision-backend:${VERSION} -n powervision
kubectl rollout status deployment/backend -n powervision
```

### Deploy to Dev (Script)

```bash
cd powervision-backend
./scripts/deploy.sh      # builds, pushes to ACR, applies kustomize, waits for rollout
```

### Verify Deployment

```bash
az aks get-credentials -g powervision-dev-rg -n powervision-dev-aks
kubectl get pods -n powervision
kubectl rollout status deployment/backend -n powervision
curl -sk https://powervision-dev-ing.southeastasia.cloudapp.azure.com/api/v1/health
```

### Run Migrations

```bash
# Migrations run via kubectl exec (pgadmin user from Key Vault)
PG_PASS=$(az keyvault secret show --vault-name powervision-dev-kv --name postgres-admin-password --query value -o tsv)
kubectl exec deployment/backend -n powervision -- \
  sh -c "DATABASE_URL='postgresql://pgadmin:${PG_PASS}@powervision-dev-postgres.postgres.database.azure.com:5432/powervision?sslmode=require' \
  node -e \"require('./dist/database/data-source').AppDataSource.initialize().then(ds => ds.runMigrations()).then(() => process.exit(0))\""
```

### Enable Staging (Future)

1. Set CI/CD staging job `if: false` → `if: needs.prepare.outputs.deploy-staging == 'true'`
2. Add DNS: `cms-staging.powervision.com` + `api-staging.powervision.com` on Cloudflare
3. Run `./infra/scripts/deploy-staging.sh` (has `postgresAdminPassword` prompt ✅)

### Enable Prod (Future)

1. Jacob creates Entra group `PowerVision AKS Admins` → objectId into `main.prod.bicepparam`
2. Build App Gateway TLS cert automation
3. Automate 6-year log archive in Bicep
4. Set CI/CD prod job to enabled
5. Add DNS: `cms.powervision.com` + `api.powervision.com` on Cloudflare
6. Run `./infra/scripts/deploy-prod.sh` (requires typing `DEPLOY-PRODUCTION`)

---

## 11. Cost Breakdown

### Dev — Actual Billing

> **Feb 2026 actual**: $41.63 (partial month — resources created Feb 16).
> **Mar 2026 MTD** (5 days): $26.49 — includes $12.95 Log Analytics spike before diagnostics were disabled on Mar 5.
> **Budget**: $100/mo (80% + 100% actual alerts, 90% forecast alert).

| Category (Azure meter) | Feb 2026 Actual | Steady-State Est. | Notes |
|---|---|---|---|
| Virtual Machines | $26.13 | **~$35.84** | B2als_v2 × 1 (includes old devpool2 in Feb partial) |
| Storage | $10.06 | **~$5.80** | Feb inflated by 128 GB disks + monitoring; now 64 GB + no OMS |
| Virtual Network (Public IPs) | $2.99 | **~$5.26** | 2 × Standard static IPs ($2.63/ea) |
| Container Registry (Basic) | $2.07 | **~$5.00** | Basic SKU |
| Load Balancer | $0.21 | **~$0.40** | ingress-nginx LB |
| Azure DNS | $0.14 | **~$0.15** | `powervision.com` zone |
| PostgreSQL (B1ms + 32 GB) | $0.00 | **$0.00** | ⚡ Azure Free Tier (B1ms 750 hrs/mo — first 12 months) |
| Log Analytics | $0.00 | **~$0.50** | All diagnostics off; ~1.6 MB/day heartbeats |
| Email (ACS) | $0.01 | **~$0.02** | OTP emails |
| Key Vault | $0.00 | **~$0.01** | 14 secrets, low operations |
| Redis Cache | $0.03 | **$0.00** | One-time image pull cost |
| SignalR (Free) | $0.00 | **$0.00** | Free_F1 |
| Notification Hubs (Free) | $0.00 | **$0.00** | Free tier |
| Misc (bandwidth) | $0.00 | **~$0.02** | Minimal egress |
| **Total** | **$41.63** | **~$53/mo** | ⚡ PG free for 12 months; full price would add ~$16 |

> **⚡ PostgreSQL Free Tier**: Subscription "Azure subscription 1" gets B1ms 750 hrs/mo free for 12 months (created Feb 2026, expires ~Feb 2027). After expiry, add ~$16/mo → **~$69/mo**.

### Staging — ~$53/mo (estimated, same stack + free tier)

### Prod — ~$990/mo (estimated)

| Component | Monthly |
|---|---|
| AKS nodes (D2s_v5 × 3) | $438 |
| PostgreSQL (D2s_v3 + HA + geo) | $185 |
| App Gateway (WAF_v2) | $125 |
| Log Analytics (full ingestion) | $80 |
| Defender (5 Standard plans) | $55 |
| SignalR (Standard_S1) | $48 |
| ACR (Standard) | $10 |
| Public IPs | $10 |
| Storage (ZRS) | $3 |
| Misc (comms, NH, KV, DNS) | $15 |
| **Total** | **~$969** |

### All Environments

| Env | Status | Monthly (now) | Monthly (after PG free) | Annual |
|---|---|---|---|---|
| Dev | ✅ Live | **$53** | $69 | $636–$828 |
| Staging | ⏳ | $53 | $69 | $636–$828 |
| Prod | ⏳ | $990 | $990 | $11,880 |
| **Total** | | **$1,096** | **$1,128** | **$13,152–$13,536** |

### Optimization History

| Date | Change | Savings |
|---|---|---|
| 2026-02-23 | Node B2s_v2 → B2ls_v2 | $39/mo |
| 2026-03-04 | devpool2 deleted (1 pool) | $39/mo |
| 2026-03-04 | kube-audit disabled | $77/mo (estimated) |
| 2026-03-05 | Monitoring addon + all diagnostics off | $36/mo |
| 2026-03-05 | OS disk 128 GB → 64 GB | $5/mo |

---

## 12. RBAC & Access Control

### Subscription Scope

| Principal | Role | Notes |
|---|---|---|
| `mikee.quimson@powervisioneap.com` | Owner | Single Owner ✅ |
| `jacob.salting@powervisioneap.com` | Contributor | Downgraded from Owner 2026-03-02 |
| `arcserve_svc@powervisioneap.com` | Backup Contributor | Backup service account |
| Sprinto SP (`4eb19e05`) | Reader + Security Reader | SOC 2 compliance scanning |
| GitHub Deploy SP (`12d4e807`) | Contributor + AcrPush + AKS Cluster Admin | `powervision-github-deploy` · OIDC federated credentials for both repos (prepared for when CI/CD deploy is re-enabled) |

### Resource Group Scope — Key Vault Secrets Officer

| Principal | Scope |
|---|---|
| `mikee.quimson@powervisioneap.com` | `powervision-dev-rg` |
| `jacob.salting@powervisioneap.com` | `powervision-dev-rg` |

### Resource Group Scope — Managed Identity (`powervision-dev-backend-mi`)

| Role | Scope |
|---|---|
| Key Vault Secrets User | `powervision-dev-rg` |
| Storage Blob Data Contributor | `powervision-dev-rg` |
| Storage Blob Delegator | `powervision-dev-rg` |
| SignalR Service Owner | `powervision-dev-rg` |
| Communication and Email Service Owner | `powervision-dev-rg` |

### Entra ID — Pending Cleanup (Blocked on Jacob)

See runbook: `docs/sessions/2026-03-02-jacob-runbook-entra-cleanup.md`

7 changes needed:
1. Remove Global Admin from `arcserve_svc`, `infosys.admin`, `erik.kantanna`, `jean@powervisioneap.com`
2. Remove User Admin from `arcserve_svc` and `infosys.admin`
3. Remove Security Admin from `erik.kantanna`
4. Add `mikee.quimson` as Privileged Role Administrator

---

## 13. Remaining Blockers

### Staging

| Blocker | Owner |
|---|---|
| CI/CD `staging` job `if: false` → enable when ready | Dev |
| DNS: `cms-staging.powervision.com` on Cloudflare | Mikee |
| Run `./infra/scripts/deploy-staging.sh` to provision Azure resources | Dev |

### Prod

| Blocker | Owner |
|---|---|
| App Gateway TLS cert automation not built | Dev |
| 6-year log archive not automated in Bicep | Dev |
| Jacob creates Entra group → objectId into `main.prod.bicepparam` | Jacob |
| DNS: `cms.powervision.com` + `api.powervision.com` on Cloudflare | Mikee |
| GitHub Team plan for branch protection | Mikee (needs Glay approval) |
| CI/CD `prod` job `if: false` → enable after staging | Dev |
| Jacob completes 7 Entra ID changes | Jacob |

---

> **Archived docs (22 files → `infra/archive/`, `*/docs/archive/`):**
>
> - `infra/archive/INFRASTRUCTURE_STATE.md`
> - `infra/archive/COST_BREAKDOWN_BY_ENVIRONMENT.md`
> - `infra/archive/COST_COMPARISON_ALL_OPTIONS.md`
> - `infra/archive/FINAL_COST_COMPARISON.md`
> - `infra/archive/DEPLOY_NOW.md`
> - `infra/archive/DEPLOYMENT_CHECKLIST.md`
> - `infra/archive/AZURE_BEST_PRACTICES_VALIDATION.md`
> - `infra/archive/ADDITIONAL_OPTIMIZATIONS.md`
> - `infra/archive/API_VERSIONS_FINAL.md`
> - `infra/archive/COST_CLARIFICATION.md`
> - `infra/archive/COST_ESTIMATION.md`
> - `infra/archive/FINAL_SECURITY_CONFIGURATION.md`
> - `infra/archive/PATH_TO_100.md`
> - `infra/archive/PRICING_TABLE.md`
> - `infra/archive/PRODUCTION_SECURITY_ENHANCEMENTS.md`
> - `infra/archive/SOC2_MINIMUM_REQUIREMENTS.md`
> - `infra/archive/SOC2_PRODUCTION_ONLY_STRATEGY.md`
> - `powervision-web/docs/archive/AZURE-INFRASTRUCTURE-REFERENCE-2026-02-10.md`
> - `powervision-web/docs/archive/AZURE-SERVICES-SOC2-REQUIRED.md`
> - `powervision-backend/docs/archive/DEPLOYMENT.md`
> - `powervision-backend/docs/archive/DEPLOYMENT-old.md`
> - `powervision-backend/docs/archive/azure-best-practices.md`
