# Disaster Recovery Runbook

## Executive Summary

PowerVision has defined Recovery Time Objective (RTO) and Recovery Point Objective (RPO) targets to ensure business continuity:

| Metric | Target | Justification |
|--------|--------|--------------|
| **RTO** (Recovery Time) | < 1 hour | Critical system for EAP services; must restore quickly |
| **RPO** (Recovery Point) | < 15 minutes | Transactions every ~10-15 min average; acceptable data loss |

This runbook provides step-by-step procedures for recovering from various disaster scenarios.

## Prerequisites

- Azure CLI installed and authenticated
- PostgreSQL client tools (`psql`)
- Kubectl access to AKS cluster
- Access to Azure Key Vault
- Ops team contact list (see Escalation section)
- Documentation of current database size and growth rate

## Disaster Scenarios

### Scenario 1: Database Corruption

**Detection**: Application logs show constraint violations or query errors; data validation fails

**RTO**: 30-45 minutes | **RPO**: 15 minutes

#### Recovery Steps

**1. Assess Damage (5 minutes)**

```bash
# Connect to production database
psql -h powervision-db-prod.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision

# Run integrity checks
SELECT * FROM users LIMIT 1;  -- Does query run?
PRAGMA integrity_check;  -- Check overall DB integrity
```

**2. Stop Application Traffic (2 minutes)**

```bash
# Scale down application to prevent further writes
kubectl scale deployment powervision-api \
  --replicas=0 \
  -n production

# Verify replicas are 0
kubectl get deployment powervision-api -n production
```

**3. Identify Last Good Backup (3 minutes)**

```bash
# List available backups
LAST_BACKUP_TIME=$(az postgres flexible-server backup list \
  --resource-group powervision-rg \
  --server-name powervision-db-prod \
  --query "max_by([], &backup_time).backup_time" \
  -o tsv)

echo "Last backup: $LAST_BACKUP_TIME"

# Find backup point before corruption (usually 15-30 min ago)
RESTORE_TIME="2026-02-12T15:00:00Z"  # Adjust to pre-corruption time
echo "Will restore to: $RESTORE_TIME"
```

**4. Create Point-in-Time Restore (15 minutes)**

```bash
# Create restored database
RESTORE_SERVER="powervision-db-restored"

az postgres flexible-server restore \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER \
  --source-server powervision-db-prod \
  --restore-time $RESTORE_TIME

# Wait for restore to complete (monitor in portal or use loop)
echo "Waiting for restore... (typically 10-15 minutes)"
```

**5. Validate Restored Data (5 minutes)**

```bash
# Connect to restored database
psql -h $RESTORE_SERVER.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision

# Run validation queries
SELECT COUNT(*) as user_count FROM users WHERE deleted_at IS NULL;
SELECT COUNT(*) as case_count FROM cases WHERE deleted_at IS NULL;
SELECT COUNT(*) as session_count FROM sessions WHERE deleted_at IS NULL;

-- Check for any obvious data issues
SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 5;

-- Exit psql
\quit
```

**6. Switch to Restored Database (10 minutes)**

```bash
# Option A: Rename restored server to production (recommended)
# Note: Requires manual steps in Azure Portal due to FQDN constraints

# Step 1: Backup connection info
OLD_DB_HOST="powervision-db-prod.postgres.database.azure.com"
NEW_DB_HOST="$RESTORE_SERVER.postgres.database.azure.com"

# Step 2: Update application environment variables
kubectl set env deployment/powervision-api \
  -n production \
  DB_HOST=$NEW_DB_HOST

# Step 3: Restart pods to pick up new connection string
kubectl rollout restart deployment/powervision-api -n production

# Step 4: Monitor application logs for connection errors
kubectl logs -f deployment/powervision-api -n production --tail=50
```

**7. Restore Application Traffic (5 minutes)**

```bash
# Scale application back up
kubectl scale deployment powervision-api \
  --replicas=3 \
  -n production

# Monitor application health
kubectl get pods -n production
kubectl logs -f deployment/powervision-api -n production

# Verify API is responding
curl https://api.powervision.local/health
```

**8. Post-Recovery Cleanup (offline task)**

```bash
# Keep corrupted database for 24 hours for forensics
# After 24 hours, delete corrupted database
az postgres flexible-server delete \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --yes

# Rename restored server back to production
# (Manual step in portal: rename $RESTORE_SERVER to powervision-db-prod)
```

---

### Scenario 2: Regional Outage (Azure Region Down)

**Detection**: All API calls fail; Azure status page shows region outage

**RTO**: 45 minutes | **RPO**: 15 minutes

#### Recovery Steps

**1. Declare Regional Disaster (1 minute)**

```bash
# Ops team declares regional outage
# Activate disaster recovery protocol
# Notify stakeholders
```

**2. Initiate Geo-Restore (10 minutes)**

```bash
# Perform geo-restore to paired region
SECONDARY_REGION="southeastasia"
RESTORE_SERVER="powervision-db-dr"

az postgres flexible-server geo-restore \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER \
  --source-server powervision-db-prod \
  --location $SECONDARY_REGION

echo "Geo-restore initiated to region: $SECONDARY_REGION"
```

**3. Wait for Restore to Complete (15 minutes)**

```bash
# Monitor restore progress
while true; do
  STATE=$(az postgres flexible-server show \
    --resource-group powervision-rg \
    --name $RESTORE_SERVER \
    --query "state" -o tsv)

  if [ "$STATE" = "Ready" ]; then
    echo "Database ready in secondary region!"
    break
  else
    echo "Current state: $STATE - waiting..."
    sleep 10
  fi
done
```

**4. Validate Restored Database (5 minutes)**

```bash
# Connect and validate
psql -h $RESTORE_SERVER.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision

SELECT COUNT(*) FROM users WHERE deleted_at IS NULL;
SELECT COUNT(*) FROM cases WHERE deleted_at IS NULL;

\quit
```

**5. Deploy Application to Secondary Region (15 minutes)**

```bash
# Option A: If using multi-region AKS failover
# Kubernetes automatically routes to secondary region

# Option B: Manual deployment to secondary region
SECONDARY_REGION_CLUSTER="powervision-aks-dr"

# Get credentials for DR cluster
az aks get-credentials \
  --resource-group powervision-rg \
  --name $SECONDARY_REGION_CLUSTER

# Deploy application to DR cluster
helm upgrade --install powervision ./helm/charts/powervision \
  --namespace production \
  --values ./helm/values-dr.yaml \
  --set database.host=$RESTORE_SERVER.postgres.database.azure.com

# Monitor deployment
kubectl rollout status deployment/powervision-api -n production
```

**6. Update DNS/Load Balancer (2 minutes)**

```bash
# Update Azure Front Door or Application Gateway to point to secondary region
# (Or automatic failover if configured)

az network front-door update \
  --name powervision-front-door \
  --resource-group powervision-rg \
  --backend-pool-name secondary-pool \
  --enable-session-affinity "Enabled"
```

**7. Monitor Secondary Region (10 minutes)**

```bash
# Verify API health
curl https://api-dr.powervision.local/health

# Check application logs
kubectl logs -f deployment/powervision-api -n production

# Monitor database connections
psql -h $RESTORE_SERVER.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision \
  -c "SELECT datname, count(*) FROM pg_stat_activity GROUP BY datname;"
```

**8. Failback to Primary Region (post-outage)**

```bash
# Once primary region recovers:

# 1. Verify primary region is healthy
az postgres flexible-server show \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --query "state"

# 2. Switch DNS back to primary
az network front-door update \
  --name powervision-front-door \
  --resource-group powervision-rg \
  --backend-pool-name primary-pool

# 3. Monitor primary region traffic
# 4. Once stable, decommission secondary region resources
```

---

### Scenario 3: Data Loss / Accidental Delete

**Detection**: Users report missing data; audit logs show delete operations

**RTO**: 1-2 hours | **RPO**: 15 minutes

#### Recovery Steps

**1. Identify What Was Deleted (10 minutes)**

```bash
# Query audit logs to find delete operations
psql -h powervision-db-prod.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision

SELECT
  action,
  entity_type,
  entity_id,
  created_at,
  actor_id,
  old_value
FROM audit_logs
WHERE action = 'DELETE'
  AND created_at > NOW() - INTERVAL '2 hours'
ORDER BY created_at DESC;

\quit
```

**2. Determine Recovery Time**

```bash
# Identify deletion timestamp (e.g., 14:30 UTC)
# Recovery will restore to 14:15 UTC (pre-deletion)
RESTORE_TIME="2026-02-12T14:15:00Z"

echo "Will restore to: $RESTORE_TIME (before deletion at 14:30)"
```

**3. Stop Application (2 minutes)**

```bash
# Prevent new writes
kubectl scale deployment powervision-api --replicas=0 -n production
```

**4. Create Restore (15 minutes)**

```bash
RESTORE_SERVER="powervision-db-recovery"

az postgres flexible-server restore \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER \
  --source-server powervision-db-prod \
  --restore-time $RESTORE_TIME
```

**5. Selective Recovery (20 minutes)**

```bash
# Instead of full restore, copy only deleted data back

# Connect to restored database and export deleted data
psql -h $RESTORE_SERVER.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision

-- Export deleted cases (example)
\copy (
  SELECT * FROM cases
  WHERE deleted_at IS NULL
    AND id IN ('uuid1', 'uuid2', 'uuid3')
) TO '/tmp/recovered_cases.csv' WITH (FORMAT csv, HEADER);

\quit

# Import recovered data into production
psql -h powervision-db-prod.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision

\copy cases (id, employee_id, provider_id, case_number, ...)
  FROM '/tmp/recovered_cases.csv' WITH (FORMAT csv, HEADER);

\quit
```

**6. Restart Application (5 minutes)**

```bash
kubectl scale deployment powervision-api --replicas=3 -n production
kubectl rollout status deployment/powervision-api -n production
```

**7. Validation (5 minutes)**

```bash
# Verify recovered data
curl https://api.powervision.local/cases/uuid1

# Check audit log was created for recovery
psql -h powervision-db-prod.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision \
  -c "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 1;"
```

---

### Scenario 4: Redis / BullMQ Queue Failure

**Detection**: Background jobs fail; queue processing stops

**RTO**: 15 minutes | **RPO**: Job queue restart

#### Recovery Steps

**1. Check Redis Status**

```bash
# Verify Redis connectivity
redis-cli -h powervision-cache.redis.cache.azure.com \
  -a $REDIS_PASSWORD \
  ping

# If timeout or error, Redis is down
```

**2. If Redis Pod Restart Needed (Kubernetes)**

```bash
# Delete Redis pod (will auto-restart)
kubectl delete pod -l app=redis -n infrastructure

# Wait for restart
kubectl get pods -n infrastructure -w

# Verify connectivity
kubectl exec -it $(kubectl get pod -l app=redis -n infrastructure -o jsonpath='{.items[0].metadata.name}') \
  -n infrastructure \
  -- redis-cli ping
```

**3. If Azure Cache for Redis Issues**

```bash
# Check service status
az redis show \
  --resource-group powervision-rg \
  --name powervision-cache \
  --query "hostName, port, state"

# Restart Redis (if needed - 5-10 minute downtime)
az redis restart \
  --resource-group powervision-rg \
  --name powervision-cache

# Wait for restart (monitor in portal)
```

**4. Reprocess Dead Letter Queue (post-recovery)**

```bash
# See DLQ_RECOVERY.md for detailed procedures
bash scripts/recovery/dlq-recovery.sh

# Monitor reprocessed jobs
kubectl logs -f deployment/queue-processor -n production
```

**5. Verify Queue Health**

```bash
# Check queue depths
kubectl exec -it $(kubectl get pod -l app=redis -n infrastructure -o jsonpath='{.items[0].metadata.name}') \
  -n infrastructure \
  -- redis-cli INFO stats

# Should show: connected_clients, total_commands_processed
```

---

### Scenario 5: Application Pod Crash

**Detection**: API responses are 503; pods are in CrashLoopBackOff

**RTO**: 5 minutes | **RPO**: N/A (stateless)

#### Recovery Steps

**1. Check Pod Status**

```bash
# Identify crashed pods
kubectl get pods -n production
kubectl describe pod <pod-name> -n production
kubectl logs <pod-name> -n production --previous
```

**2. Restart Deployment**

```bash
# Force restart all pods
kubectl rollout restart deployment/powervision-api -n production

# Monitor restart progress
kubectl rollout status deployment/powervision-api -n production
```

**3. If Restart Fails**

```bash
# Check image availability
kubectl describe nodes

# If image pull error:
# - Verify ACR credentials
# - Verify image exists in ACR
az acr repository show -n powervisionacr -r powervision-api:latest

# If startup probe failing:
# - Check database connectivity from pod
# - Check Redis connectivity
# - Check environment variables
```

**4. Rollback to Previous Version**

```bash
# If current version has bug
kubectl rollout undo deployment/powervision-api -n production

# Monitor
kubectl rollout status deployment/powervision-api -n production
```

---

## Escalation Procedures

### Incident Classification

| Severity | RTO | Impact | Action |
|----------|-----|--------|--------|
| **Critical** | <15 min | All users affected | Page on-call immediately |
| **High** | <1 hour | Multiple accounts affected | Alert team lead |
| **Medium** | <4 hours | Single account affected | Create ticket, assign priority |
| **Low** | <1 day | Non-blocking degradation | Schedule for next sprint |

### On-Call Escalation

**Level 1: Operations Team Lead**
- Phone: [Configure]
- Email: ops-lead@powervisioneap.com
- Responsibilities: Assess severity, initiate recovery, communicate with stakeholders

**Level 2: Infrastructure Engineering Lead**
- Phone: [Configure]
- Email: infra-lead@powervisioneap.com
- Responsibilities: Complex infrastructure issues, Azure support ticket

**Level 3: VP Engineering**
- Phone: [Configure]
- Email: vp-eng@powervisioneap.com
- Responsibilities: Executive escalation, customer communication

### Communication Template

```plaintext
Subject: [INCIDENT] PowerVision - [Service] - [Severity]

Incident Details:
- Service: [Database/API/Cache/etc]
- Detection Time: [Timestamp]
- Severity: [Critical/High/Medium/Low]
- Current Status: [Investigating/Recovering/Resolved]
- ETA Resolution: [Time estimate]

Impact:
- [Describe user impact]

Actions Taken:
- [List recovery steps started]

Next Steps:
- [What's being done next]

Updates Every: [15/30/60 minutes]
```

---

## Recovery Testing Schedule

### Quarterly Disaster Recovery Drill

**Frequency**: Q1 (Feb 15), Q2 (May 15), Q3 (Aug 15), Q4 (Nov 15)

**Duration**: 2 hours (morning, off-peak)

**Scenarios**: Rotate through all scenarios above

**Test Procedure**:

1. **Announcement** (10 min)
   - Notify team of scheduled DR test
   - Share runbook with participants
   - Identify person to execute recovery, person to observe

2. **Execution** (75 min)
   - Execute recovery procedure
   - Document actual times vs. RTO targets
   - Identify any blockers or missing steps

3. **Validation** (20 min)
   - Verify application health
   - Run health checks
   - Confirm no data loss/corruption

4. **Debrief** (15 min)
   - Document lessons learned
   - Update runbook if needed
   - Track metrics vs. RTO/RPO

### Test Metrics to Track

- **RTO Actual**: Time from incident declared to service fully operational
- **RPO Actual**: Data loss (# transactions/jobs lost)
- **Detection Time**: How long to identify problem
- **Escalation Time**: How long to page on-call
- **Recovery Time**: Specific duration of each recovery phase

### Test Report Template

```markdown
# Disaster Recovery Test Report

**Date**: 2026-02-15
**Scenario**: Database Corruption
**Participants**: [Team members]

## Results

| Phase | Planned (min) | Actual (min) | Status |
|-------|--------------|-------------|--------|
| Detection | 5 | 3 | ✓ Pass |
| Assessment | 5 | 8 | ⚠ Slow |
| Restore | 15 | 16 | ✓ Pass |
| Validation | 5 | 4 | ✓ Pass |
| **Total RTO** | **30** | **31** | ✓ Pass |

## Findings

- [What went well]
- [What needs improvement]
- [Action items for next quarter]

## Updated Procedures

- [Changes to runbook]
```

---

## Post-Recovery Checklist

After any disaster recovery event, follow this checklist:

### Immediate (within 1 hour)

- [ ] Verify all services are operational
- [ ] Confirm no data loss or corruption
- [ ] Update status page with all-clear
- [ ] Notify stakeholders of resolution
- [ ] Collect incident timeline and logs

### Short-term (within 24 hours)

- [ ] Conduct incident post-mortem
- [ ] Identify root cause
- [ ] Document lessons learned
- [ ] Update runbook with improvements
- [ ] Schedule follow-up actions

### Medium-term (within 1 week)

- [ ] Implement preventive measures
- [ ] Update monitoring/alerting
- [ ] Schedule next DR drill
- [ ] Train team on new procedures
- [ ] Update documentation

### Long-term (within 30 days)

- [ ] Implement infrastructure improvements
- [ ] Update RTO/RPO if needed
- [ ] Conduct full retrospective with leadership
- [ ] Plan architectural changes if needed

---

## Related Documentation

- [Backup & Recovery Strategy](./BACKUP_RECOVERY.md)
- [Dead Letter Queue Recovery](./DLQ_RECOVERY.md)
- [Architecture Guide](../CODEMAPS/INDEX.md)
- [Operations Guide](../GUIDES/setup.md)
