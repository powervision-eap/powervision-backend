#!/usr/bin/env bash
# =============================================================================
# PowerVision Backend — Local Deploy Script
# Replicates the GitHub Actions CI/CD pipeline locally.
# Run this when GitHub Actions minutes are exhausted or unavailable.
#
# Usage:
#   ./scripts/deploy.sh [OPTIONS]
#
# Options:
#   --skip-ci        Skip lint, typecheck, format check, unit tests, and e2e
#   --skip-e2e       Skip e2e tests only (unit tests still run)
#   --skip-trivy     Skip Trivy container scan (faster, less safe)
#   --env ENV        Target environment: dev (default) | staging | prod
#   --help           Show this help message
#
# Prerequisites (must be installed):
#   - Azure CLI (az)       → brew install azure-cli
#   - Docker               → brew install --cask docker
#   - kubectl              → brew install kubectl
#   - kustomize            → brew install kustomize
#   - jq                   → brew install jq
#   - trivy (optional)     → brew install trivy
#   - semgrep (optional)   → pipx install semgrep
#
# For e2e tests, Docker is used to spin up Postgres + Redis automatically.
# Make sure Docker Desktop is running before using this script.
#
# Azure auth:
#   Run `az login` once before using this script.
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
ACR_NAME="powervisiondevacr"
ACR_REGISTRY="powervisiondevacr.azurecr.io"
IMAGE_NAME="powervision-backend"
NAMESPACE="powervision"
SUBSCRIPTION_ID="b121dda3"

DEV_AKS_CLUSTER="powervision-dev-aks"
DEV_AKS_RG="powervision-dev-rg"
DEV_KEY_VAULT="powervision-dev-kv"

STAGING_AKS_CLUSTER="powervision-staging-aks"
STAGING_AKS_RG="powervision-staging-rg"
STAGING_KEY_VAULT="powervision-staging-kv"

# ---------------------------------------------------------------------------
# Parse args
# ---------------------------------------------------------------------------
SKIP_CI=false
SKIP_E2E=false
SKIP_TRIVY=false
TARGET_ENV="dev"

for arg in "$@"; do
  case $arg in
    --skip-ci)     SKIP_CI=true ;;
    --skip-e2e)    SKIP_E2E=true ;;
    --skip-trivy)  SKIP_TRIVY=true ;;
    --env=*)       TARGET_ENV="${arg#*=}" ;;
    --help)
      head -40 "$0" | grep "^#" | sed 's/^# \?//'
      exit 0
      ;;
  esac
done

if [[ "$TARGET_ENV" != "dev" && "$TARGET_ENV" != "staging" && "$TARGET_ENV" != "prod" ]]; then
  echo "❌ Invalid --env: $TARGET_ENV (must be dev, staging, or prod)"
  exit 1
fi

# ---------------------------------------------------------------------------
# Colors
# ---------------------------------------------------------------------------
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

step() { echo -e "\n${BLUE}${BOLD}▶ $1${NC}"; }
ok()   { echo -e "${GREEN}✅ $1${NC}"; }
info() { echo -e "${BLUE}ℹ️  $1${NC}"; }
warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
err()  { echo -e "${RED}❌ $1${NC}"; }
fail() { echo -e "${RED}❌ $1${NC}"; exit 1; }

# ---------------------------------------------------------------------------
# Check prerequisites
# ---------------------------------------------------------------------------
step "Checking prerequisites"

check_cmd() {
  if ! command -v "$1" &>/dev/null; then
    fail "$1 is not installed. Install it with: $2"
  fi
  ok "$1 found"
}

check_cmd az        "brew install azure-cli"
check_cmd docker    "brew install --cask docker"
check_cmd kubectl   "brew install kubectl"
check_cmd kustomize "brew install kustomize"
check_cmd jq        "brew install jq"

if [[ "$SKIP_TRIVY" == "false" ]] && ! command -v trivy &>/dev/null; then
  warn "trivy not installed — skipping container scan. Install with: brew install trivy"
  SKIP_TRIVY=true
fi

# ---------------------------------------------------------------------------
# Verify Azure login
# ---------------------------------------------------------------------------
step "Verifying Azure login"

if ! az account show &>/dev/null; then
  echo "Not logged in to Azure. Running az login..."
  az login
fi

CURRENT_ACCOUNT=$(az account show --query name -o tsv)
ok "Logged in as: $CURRENT_ACCOUNT"

az account set --subscription "$SUBSCRIPTION_ID" 2>/dev/null || \
  warn "Could not set subscription $SUBSCRIPTION_ID — using current active subscription"

# ---------------------------------------------------------------------------
# Get version and commit info
# ---------------------------------------------------------------------------
step "Reading release metadata"

VERSION=$(jq -r .version package.json)
SHORT_SHA=$(git rev-parse --short HEAD)
BRANCH=$(git rev-parse --abbrev-ref HEAD)

echo "  Version:  $VERSION"
echo "  Commit:   $SHORT_SHA"
echo "  Branch:   $BRANCH"
echo "  Target:   $TARGET_ENV"

IMAGE_TAG="${ACR_REGISTRY}/${IMAGE_NAME}:${VERSION}"
IMAGE_SHA_TAG="${ACR_REGISTRY}/${IMAGE_NAME}:sha-${SHORT_SHA}"

# ---------------------------------------------------------------------------
# CI — Lint, typecheck, format, tests
# ---------------------------------------------------------------------------
E2E_PG_CONTAINER=""
E2E_REDIS_CONTAINER=""

cleanup_e2e() {
  if [[ -n "$E2E_PG_CONTAINER" ]]; then
    echo "Stopping test Postgres..."
    docker rm -f "$E2E_PG_CONTAINER" &>/dev/null || true
  fi
  if [[ -n "$E2E_REDIS_CONTAINER" ]]; then
    echo "Stopping test Redis..."
    docker rm -f "$E2E_REDIS_CONTAINER" &>/dev/null || true
  fi
}
trap cleanup_e2e EXIT

if [[ "$SKIP_CI" == "false" ]]; then
  step "CI — Lint & Typecheck"
  npm run lint:check
  npm run typecheck
  npm run format:check
  ok "Lint & typecheck passed"

  step "CI — Unit Tests"
  npm run test:cov
  ok "Unit tests passed"

  if [[ "$SKIP_E2E" == "false" ]]; then
    step "CI — E2E Tests (starting Postgres + Redis in Docker)"

    # Start Postgres
    E2E_PG_CONTAINER=$(docker run -d \
      --name "pv-e2e-postgres-$$" \
      -e POSTGRES_DB=powervision_test \
      -e POSTGRES_USER=postgres \
      -e POSTGRES_PASSWORD=testpass \
      -p 5433:5432 \
      postgres:16-alpine)

    # Start Redis
    E2E_REDIS_CONTAINER=$(docker run -d \
      --name "pv-e2e-redis-$$" \
      -p 6380:6379 \
      redis:7-alpine)

    # Wait for Postgres to be ready
    echo "Waiting for Postgres..."
    for i in {1..30}; do
      if docker exec "$E2E_PG_CONTAINER" pg_isready -U postgres &>/dev/null; then
        ok "Postgres ready"
        break
      fi
      sleep 1
      [[ $i -eq 30 ]] && fail "Postgres did not start in time"
    done

    # Wait for Redis to be ready
    echo "Waiting for Redis..."
    for i in {1..15}; do
      if docker exec "$E2E_REDIS_CONTAINER" redis-cli ping &>/dev/null; then
        ok "Redis ready"
        break
      fi
      sleep 1
      [[ $i -eq 15 ]] && fail "Redis did not start in time"
    done

    # Run e2e tests
    # DB_SSL=false: local Docker Postgres has no SSL.
    # The .env file (gitignored, not in CI) sets DB_SSL=true for Azure Postgres.
    # Explicitly setting DB_SSL=false here overrides the .env value,
    # matching GitHub Actions behavior (no .env file = DB_SSL unset = false).
    NODE_ENV=test \
    DB_HOST=localhost \
    DB_PORT=5433 \
    DB_NAME=powervision_test \
    DB_USER=postgres \
    DB_PASSWORD=testpass \
    DB_SSL=false \
    REDIS_HOST=localhost \
    REDIS_PORT=6380 \
    JWT_SECRET=test-jwt-secret-local \
    TYPEORM_SYNCHRONIZE=true \
      npm run test:e2e -- --passWithNoTests

    ok "E2E tests passed"
  else
    warn "Skipping E2E tests (--skip-e2e)"
  fi

  step "CI — Security scan (Semgrep)"
  if command -v semgrep &>/dev/null; then
    semgrep scan \
      --config p/default \
      --config p/typescript \
      --config p/nodejs \
      --config p/security-audit \
      --config p/secrets \
      --config p/owasp-top-ten \
      --exclude='database' \
      --error
    ok "Semgrep passed"
  else
    warn "semgrep not installed — skipping SAST. Install with: pipx install semgrep"
  fi

  step "CI — Dependency audit"
  npm audit --audit-level=critical --omit=dev
  ok "Dependency audit passed"
else
  warn "Skipping CI (--skip-ci)"
fi

# ---------------------------------------------------------------------------
# Set environment-specific config
# ---------------------------------------------------------------------------
case "$TARGET_ENV" in
  dev)
    AKS_CLUSTER="$DEV_AKS_CLUSTER"
    AKS_RG="$DEV_AKS_RG"
    KEY_VAULT="$DEV_KEY_VAULT"
    K8S_OVERLAY="dev"
    ;;
  staging)
    AKS_CLUSTER="$STAGING_AKS_CLUSTER"
    AKS_RG="$STAGING_AKS_RG"
    KEY_VAULT="$STAGING_KEY_VAULT"
    K8S_OVERLAY="staging"
    ;;
  prod)
    fail "Production deployment not yet configured. Enable deploy-prod in the pipeline first."
    ;;
esac

# ---------------------------------------------------------------------------
# Docker build & push
# ---------------------------------------------------------------------------
step "Logging in to ACR"
az acr login --name "$ACR_NAME"
ok "ACR login successful"

step "Building Docker image"
# --platform linux/amd64: AKS nodes run linux/amd64.
# Mac (Apple Silicon) defaults to arm64; must explicitly target amd64.
# GitHub Actions uses ubuntu-latest (amd64) so it builds the right platform automatically.
docker build \
  --platform linux/amd64 \
  -t "$IMAGE_TAG" \
  -t "$IMAGE_SHA_TAG" \
  .
ok "Docker image built: $IMAGE_TAG"

if [[ "$SKIP_TRIVY" == "false" ]]; then
  step "Container scan (Trivy)"
  TRIVYIGNORE_ARG=""
  [[ -f ".trivyignore" ]] && TRIVYIGNORE_ARG="--ignorefile .trivyignore"
  # shellcheck disable=SC2086
  trivy image \
    --exit-code 1 \
    --severity CRITICAL,HIGH \
    --ignore-unfixed \
    $TRIVYIGNORE_ARG \
    "$IMAGE_TAG"
  ok "Trivy scan passed"
fi

step "Pushing image to ACR"
docker push "$IMAGE_TAG"
docker push "$IMAGE_SHA_TAG"
ok "Image pushed: $IMAGE_TAG"

# ---------------------------------------------------------------------------
# Deploy to AKS
# ---------------------------------------------------------------------------
step "Getting AKS credentials"
az aks get-credentials \
  --resource-group "$AKS_RG" \
  --name "$AKS_CLUSTER" \
  --overwrite-existing
ok "kubectl configured for $AKS_CLUSTER"

step "Creating namespace (if needed)"
kubectl create namespace "$NAMESPACE" \
  --dry-run=client -o yaml | kubectl apply -f -

step "Migrating legacy deployment (if any)"
CURRENT_SELECTORS=$(kubectl get deployment backend -n "$NAMESPACE" \
  -o jsonpath='{.spec.selector.matchLabels}' 2>/dev/null || echo "")
if echo "$CURRENT_SELECTORS" | grep -q '"app":"backend"' && \
   ! echo "$CURRENT_SELECTORS" | grep -q '"component"'; then
  warn "Legacy deployment detected — deleting for migration"
  kubectl delete deployment backend -n "$NAMESPACE" --wait=true
else
  ok "No migration needed"
fi

step "Syncing Azure AD / Graph client secret into backend-secrets"
# AZURE-AD-CLIENT-SECRET (Key Vault) → AZURE_AD_CLIENT_SECRET (K8s secret key).
# Both AZURE_AD_CLIENT_SECRET and MICROSOFT_GRAPH_CLIENT_SECRET env vars reference
# this same K8s key (see k8s/base/deployment.yaml). Without it, Outlook Calendar
# integration runs in no-op mode and returns 0 events — silently, because both
# secretKeyRefs are optional:true.
# This step is idempotent: patch add is a no-op if the key already has the right value.
GRAPH_SECRET=$(az keyvault secret show \
  --vault-name "$KEY_VAULT" \
  --name "AZURE-AD-CLIENT-SECRET" \
  --query value -o tsv 2>/dev/null || true)
if [ -n "$GRAPH_SECRET" ]; then
  GRAPH_SECRET_B64=$(echo -n "$GRAPH_SECRET" | base64)
  kubectl patch secret backend-secrets -n "$NAMESPACE" --type='json' \
    -p="[{\"op\":\"add\",\"path\":\"/data/AZURE_AD_CLIENT_SECRET\",\"value\":\"$GRAPH_SECRET_B64\"}]" \
    2>/dev/null || \
  kubectl patch secret backend-secrets -n "$NAMESPACE" --type='json' \
    -p="[{\"op\":\"replace\",\"path\":\"/data/AZURE_AD_CLIENT_SECRET\",\"value\":\"$GRAPH_SECRET_B64\"}]"
  ok "AZURE_AD_CLIENT_SECRET synced into backend-secrets"
else
  warn "AZURE-AD-CLIENT-SECRET not found in Key Vault — Outlook Calendar will run in no-op mode"
fi

step "Deploying with Kustomize ($TARGET_ENV)"
cd "k8s/overlays/$K8S_OVERLAY"
kustomize edit set image \
  "powervisiondevacr.azurecr.io/powervision-backend=${IMAGE_TAG}"
kustomize build . | kubectl apply -f -
cd ../../..

# Force rollout restart so pods always pull the latest image from ACR.
# Needed when the version tag is unchanged (same tag, new image pushed —
# e.g., re-deploy without a version bump). Safe: triggers rolling restart.
step "Restarting pods"
kubectl rollout restart deployment/backend --namespace="$NAMESPACE"

step "Waiting for rollout"
kubectl rollout status deployment/backend \
  --namespace="$NAMESPACE" \
  --timeout=300s

step "Health check"
# Wait only for pods that are NOT terminating (i.e. not in DeletionTimestamp state).
# `kubectl wait --for=condition=ready` with a label selector includes terminating pods,
# which always time out — causing false-negative failures after every rolling update.
# Instead, wait for the deployment's ready replica count to reach the desired count.
kubectl wait deployment/backend \
  --for=jsonpath='{.status.readyReplicas}'=1 \
  --namespace="$NAMESPACE" \
  --timeout=120s

POD=$(kubectl get pod \
  -l app=powervision,component=backend \
  --namespace="$NAMESPACE" \
  -o jsonpath='{.items[0].metadata.name}')

kubectl exec "$POD" --namespace="$NAMESPACE" -- \
  node -e "
    require('http').get('http://localhost:3000/health', (r) => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => {
        console.log('Health:', r.statusCode, d);
        process.exit(r.statusCode === 200 ? 0 : 1);
      });
    }).on('error', e => { console.error(e); process.exit(1); });
  "

ok "Health check passed"

# ---------------------------------------------------------------------------
# Database migrations
# ---------------------------------------------------------------------------
# Migrations run as the DB admin user so they can ALTER tables regardless of
# ownership. The admin password is fetched from Key Vault at deploy time and
# is never stored in the image or ConfigMap.
# Uses npm run migration:run:prod which points to dist/database/data-source.js
# (auto-detected compiled path — works correctly in the Docker container).
step "Running database migrations"

if [ "$TARGET_ENV" = "dev" ]; then
  KV_NAME="$DEV_KEY_VAULT"
elif [ "$TARGET_ENV" = "staging" ]; then
  KV_NAME="$STAGING_KEY_VAULT"
else
  KV_NAME="powervision-prod-kv"
fi

# Retrieve the ADMIN DB password (pgadmin user) for DDL migrations.
# app_dev only has SELECT/INSERT/UPDATE/DELETE — it CANNOT ALTER TABLE.
# All tables are owned by pgadmin, so migrations must run as pgadmin.
# Secret: POSTGRES-ADMIN-PASSWORD holds the pgadmin password.
# Fallback: try DATABASE-PASSWORD (app_dev) for non-DDL migrations only.
DB_ADMIN_PASS=$(az keyvault secret show \
  --vault-name "$KV_NAME" \
  --name "POSTGRES-ADMIN-PASSWORD" \
  --query value -o tsv 2>/dev/null || true)

if [ -n "$DB_ADMIN_PASS" ]; then
  # Run migrations as pgadmin (can ALTER TABLE, CREATE INDEX, etc.)
  info "Running migrations as pgadmin (DDL-capable)"
  MIGRATION_OUTPUT=$(kubectl exec "$POD" --namespace="$NAMESPACE" -- \
    sh -c "DB_USER=pgadmin DB_PASSWORD='$DB_ADMIN_PASS' node_modules/.bin/typeorm migration:run -d dist/database/data-source.js 2>&1")
  MIGRATION_EXIT=$?
  echo "$MIGRATION_OUTPUT"

  if [ $MIGRATION_EXIT -ne 0 ]; then
    err "❌ Migration FAILED (exit code $MIGRATION_EXIT). Deployment is NOT safe."
    err "The pod is running but database schema may be out of sync."
    err "Fix the migration and re-run: kubectl exec <pod> -n $NAMESPACE -- sh -c \"DB_USER=pgadmin DB_PASSWORD='...' node_modules/.bin/typeorm migration:run -d dist/database/data-source.js\""
    exit 1
  fi
  ok "Migrations complete"
else
  # Fallback: try app_dev password (will fail on DDL migrations)
  warn "Could not retrieve pgadmin password from Key Vault"
  DB_APP_PASS=$(az keyvault secret show \
    --vault-name "$KV_NAME" \
    --name "DATABASE-PASSWORD" \
    --query value -o tsv 2>/dev/null || true)

  if [ -z "$DB_APP_PASS" ]; then
    err "❌ Could not retrieve ANY DB password from Key Vault — cannot run migrations"
    err "Run manually: kubectl exec <pod> -n $NAMESPACE -- sh -c \"DB_USER=pgadmin DB_PASSWORD='...' node_modules/.bin/typeorm migration:run -d dist/database/data-source.js\""
    exit 1
  fi

  warn "Falling back to app_dev user — DDL migrations (ALTER TABLE) will fail"
  MIGRATION_OUTPUT=$(kubectl exec "$POD" --namespace="$NAMESPACE" -- \
    sh -c "DB_PASSWORD='$DB_APP_PASS' node_modules/.bin/typeorm migration:run -d dist/database/data-source.js 2>&1")
  MIGRATION_EXIT=$?
  echo "$MIGRATION_OUTPUT"

  if [ $MIGRATION_EXIT -ne 0 ]; then
    err "❌ Migration FAILED with app_dev user. Likely a DDL migration that requires pgadmin."
    err "Fix: ensure POSTGRES-ADMIN-PASSWORD is set in $KV_NAME and re-deploy."
    exit 1
  fi
  ok "Migrations complete (app_dev — no DDL)"
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo ""
echo -e "${GREEN}${BOLD}=================================================${NC}"
echo -e "${GREEN}${BOLD}  ✅ Deployment complete!${NC}"
echo -e "${GREEN}${BOLD}=================================================${NC}"
echo ""
echo -e "  ${BOLD}Version:${NC}     $VERSION"
echo -e "  ${BOLD}Commit:${NC}      $SHORT_SHA"
echo -e "  ${BOLD}Image:${NC}       $IMAGE_TAG"
echo -e "  ${BOLD}Environment:${NC} $TARGET_ENV"
echo -e "  ${BOLD}Cluster:${NC}     $AKS_CLUSTER"
echo ""

# ---------------------------------------------------------------------------
# Auto-commit kustomization + lock file so git stays in sync with AKS
# ---------------------------------------------------------------------------
step "Committing kustomization image tag to git"
git add k8s/overlays/"$TARGET_ENV"/kustomization.yaml package-lock.json 2>/dev/null || true
if git diff --cached --quiet; then
  echo "  Nothing new to commit (kustomization already up to date)"
else
  git commit -m "chore(k8s): update ${TARGET_ENV} kustomization image tag to ${VERSION}" \
    && git push origin "$(git rev-parse --abbrev-ref HEAD)" \
    && ok "Kustomization committed and pushed" \
    || warn "Auto-commit failed — commit k8s/overlays/${TARGET_ENV}/kustomization.yaml manually"
fi

# ---------------------------------------------------------------------------
# Post-deploy reminder
# ---------------------------------------------------------------------------
echo ""
echo -e "${BOLD}💡 Post-deploy verification:${NC}"
echo -e "   Run ${GREEN}pi \"verify deploy\"${NC} to check Azure resources, costs, and pod health"
echo ""
