# Deployment Guide

## Overview

The backend deploys to Azure Kubernetes Service (AKS) via GitHub Actions. The CD pipeline
auto-deploys to **dev** when a version bump is pushed on a `release/*` branch.

```
develop (feature work, CI only)
    |
    | create release/x.y.z, bump package.json version
    v
release/x.y.z (version change triggers CD)
    |
    v              v              v
  [dev]    ->   [staging]   ->   [prod]
  (auto)       (future)        (future)
    |
    | merge to main
    v
main (git tag vx.y.z)
```

## Deploying to Dev

1. Create a release branch and bump the version:

   ```bash
   git checkout develop
   git pull
   git checkout -b release/0.3.0
   npm version 0.3.0 --no-git-tag-version
   git add package.json package-lock.json
   git commit -m "chore: release 0.3.0"
   git push -u origin release/0.3.0
   ```

2. The **CD Backend** workflow triggers automatically:
   - Checks that `package.json` version changed
   - Waits for CI to pass on the same commit
   - Builds Docker image, pushes to `pvisionacr.azurecr.io`
   - Deploys to dev AKS via Kustomize
   - Runs health check

3. Verify on AKS:

   ```bash
   az aks get-credentials --resource-group powervision-dev-rg --name powervision-dev-aks
   kubectl get pods -n powervision
   kubectl describe deployment backend -n powervision | grep Image
   curl http://20.43.157.128/api/health
   ```

## Manual Re-deploy

Trigger the CD workflow manually from GitHub Actions > CD Backend > Run workflow.
This skips the version change check and deploys the current `package.json` version.

## Kustomize Structure

```
k8s/
  base/                     # Shared across all environments
    kustomization.yaml
    deployment.yaml         # Container spec, probes, secret refs
    service.yaml            # ClusterIP
    hpa.yaml                # HPA (maxReplicas: 3 default)
  overlays/
    dev/                    # Active
    staging/                # Placeholder
    prod/                   # Placeholder
```

Dry-run any overlay:

```bash
kustomize build k8s/overlays/dev
```

## Resource Allocation

| Config | Dev & Staging | Prod |
|--------|--------------|------|
| Replicas | 1 | 3 |
| CPU request/limit | 100m / 300m | 500m / 1000m |
| Memory request/limit | 128Mi / 256Mi | 512Mi / 1Gi |
| HPA max | 3 | 10 |

## Required GitHub Secrets

| Secret | Description |
|--------|-------------|
| `AZURE_CLIENT_ID` | Service principal / federated credential client ID |
| `AZURE_TENANT_ID` | Azure AD tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID |

The service principal needs:
- `AcrPush` on `pvisionacr`
- `Azure Kubernetes Service Cluster User Role` on the AKS cluster
- `Key Vault Secrets User` on the Key Vault

## Required GitHub Environment

Create a **dev** environment in GitHub repo Settings > Environments.
No approval rules needed for dev.

## CI Prerequisite

The CD pipeline gates on CI passing. Ensure the CI workflow triggers on release branches
by adding `release/**` to the CI push trigger:

```yaml
# .github/workflows/ci.yml
on:
  push:
    branches: [main, "release/**"]
  pull_request:
    branches: [main, develop]
```

---

## Enabling Staging (Future)

### 1. Create Azure Resources

Provision the same resources as dev with staging naming:

- AKS cluster: `powervision-staging-aks` in `powervision-staging-rg`
- PostgreSQL: `powervision-staging-postgres`
- Key Vault: `powervision-staging-kv` (same secrets as dev)
- Assign the GitHub service principal the same roles on staging resources

### 2. Create GitHub Environment

Go to repo Settings > Environments > New environment: **staging**.
Optionally add protection rules (e.g., required reviewers).

### 3. Update Kustomize Overlay

Edit `k8s/overlays/staging/deployment-patch.yaml` with the correct:
- `DB_HOST` (staging PostgreSQL FQDN)
- `AZURE_KEY_VAULT_URL` (staging Key Vault URL)

### 4. Uncomment Staging Job

In `.github/workflows/cd-backend.yml`, uncomment the `deploy-staging` job at the bottom.
It chains after `deploy-dev` so staging only deploys after dev succeeds.

---

## Enabling Production (Future)

### 1. Create Azure Resources

Provision production-grade resources:

- AKS cluster: `powervision-prod-aks` in `powervision-prod-rg` (Standard_D4s_v5 nodes)
- PostgreSQL: `powervision-prod-postgres` (higher SKU, geo-redundant backup)
- Key Vault: `powervision-prod-kv`
- Azure Cache for Redis (production uses Redis, not in-memory fallback)

### 2. Create GitHub Environment

Go to repo Settings > Environments > New environment: **production**.
Add required reviewers for manual approval before prod deploys.

### 3. Create Production CD Workflow

Create `.github/workflows/cd-backend-prod.yml` with:
- Trigger: merge to `main` or manual dispatch
- Same structure as `cd-backend.yml` but targeting prod overlay and resources
- Uses `k8s/overlays/prod` (3 replicas, higher resources, HPA max 10)

### 4. Git Tagging

After merging a release branch to `main`, create a version tag:

```bash
git checkout main
git pull
VERSION=$(jq -r .version package.json)
git tag -a "v$VERSION" -m "Release $VERSION"
git push origin "v$VERSION"
```

---

## Branch Protection (Recommended)

| Branch | Rules |
|--------|-------|
| `main` | Require PR, require CI pass, require 1 reviewer, no force push |
| `develop` | Require PR, require CI pass |
| `release/**` | Require CI pass |
