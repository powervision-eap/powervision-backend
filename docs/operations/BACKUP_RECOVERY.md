# Backup and Recovery Strategy

## Overview

This document outlines the backup and disaster recovery strategy for PowerVision EAP Case Management System. The backup strategy ensures data protection across all environments and enables point-in-time recovery (PITR) for regulatory compliance and incident response.

## Backup Architecture

### Components Requiring Backup

1. **PostgreSQL Database** - Primary data store (critical)
2. **Redis Cache** - Session store, BullMQ queues (recoverable from DB)
3. **Azure Blob Storage** - User avatars, documents, imports/exports (critical)
4. **Configuration & Secrets** - Azure Key Vault (managed by Azure)

### Backup Strategy by Component

#### 1. PostgreSQL Database

**Backup Method**: Azure Database for PostgreSQL automated backup

**Retention Policy**:
- **Production**: 30 days (full backup every 24h + hourly transaction logs)
- **UAT**: 7 days (daily full backups + 4-hourly transaction logs)
- **Development**: 3 days (daily full backups, no transaction logs)

**Configuration**:

```bash
# Enable automated backups for production database
az postgres flexible-server parameter set \
  --resource-group powervision-rg \
  --server-name powervision-db-prod \
  --name "backup_retention_days" \
  --value 30

# Verify backup configuration
az postgres flexible-server show \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --query "backup"
```

**Backup Schedule**:
- Full backup: Daily at 22:00 UTC (off-peak window)
- Transaction logs: Every hour, retained for point-in-time recovery
- Backup verification: Automated daily check at 23:30 UTC

#### 2. Redis Cache/BullMQ

**Backup Method**: Redis persistence via RDB snapshots

**Policy**: Redis serves as ephemeral queue/cache layer. Data is not persisted long-term—focus is on fast recovery.

**Configuration** (if using Azure Cache for Redis):

```bash
# Enable persistence for Redis
az redis update \
  --resource-group powervision-rg \
  --name powervision-cache \
  --enable-rdb-persistence true

# Set RDB backup frequency (every 6 hours)
az redis update \
  --resource-group powervision-rg \
  --name powervision-cache \
  --rdb-backup-frequency "6h"

# Verify Redis backup status
az redis show \
  --resource-group powervision-rg \
  --name powervision-cache \
  --query "rdb_backup_status"
```

**Queue Recovery**: BullMQ jobs can be re-processed from dead letter queue (DLQ) stored in Azure Queue Storage if needed.

#### 3. Azure Blob Storage

**Backup Method**: Geo-redundant storage (GRS) + versioning

**Configuration**:

```bash
# Enable blob versioning
az storage blob service-properties update \
  --account-name pvdatastorage \
  --enable-versioning true

# Enable soft delete (retains deleted blobs for 7 days)
az storage blob service-properties delete-policy update \
  --account-name pvdatastorage \
  --enable true \
  --days 7

# Enable change feed for audit trail
az storage account blob-service-properties update \
  --resource-group powervision-rg \
  --account-name pvdatastorage \
  --enable-change-feed true
```

**Geo-Replication**:
- Storage account replicated to secondary region (paired Azure region)
- Failover capability to secondary region in disaster scenario
- Restore deleted objects within 7-day soft delete window

#### 4. Azure Key Vault

**Backup Method**: Azure managed (no action required)

- All secrets automatically replicated across availability zones
- 90-day retention for soft-deleted secrets
- Recovery via soft delete restore if needed

```bash
# List recently deleted secrets (if recovery needed)
az keyvault secret list-deleted \
  --vault-name powervision-kv
```

## Backup Execution and Verification

### Automated Backup Verification

Create an Azure Automation runbook to verify backups daily:

```powershell
# Backup verification script (PowerShell)
$databaseName = "powervision-db-prod"
$resourceGroup = "powervision-rg"

# Get latest backup
$latestBackup = az postgres flexible-server backup list \
  --resource-group $resourceGroup \
  --server-name $databaseName \
  --query "max_by([], &backup_time)"

# Verify backup exists and is recent
$backupTime = $latestBackup.backup_time
$timeSinceBackup = (Get-Date) - (Get-Date $backupTime)

if ($timeSinceBackup.TotalHours -gt 25) {
  # Alert: No recent backup
  Write-Error "No backup in the last 25 hours"
  # Send alert to ops team
}
```

### Manual Backup Verification

```bash
# List all available backups for production database
az postgres flexible-server backup list \
  --resource-group powervision-rg \
  --server-name powervision-db-prod \
  --output table

# Get detailed backup information
az postgres flexible-server show-backup-details \
  --resource-group powervision-rg \
  --server-name powervision-db-prod \
  --query "backup" \
  --output json
```

## Backup Retention and Cleanup

### Automated Retention Policy

Backups are automatically deleted according to the retention policy:

```bash
# View current retention policy
az postgres flexible-server show \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --query "backup.backup_retention_days"

# Update retention policy (if needed)
az postgres flexible-server update \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --backup-retention 30
```

### Cost Estimation

**PostgreSQL Backups**:
- Storage cost: ~$0.10/GB/month (long-term storage)
- Transaction log storage: ~$0.05/GB/month
- Estimated monthly cost (100GB DB): $10-15

**Blob Storage Backup**:
- GRS replication: +100% storage cost
- Versioning: +~20% per changed object
- Soft delete: Minimal overhead
- Estimated monthly cost (500GB blobs): $25-30

**Redis Backup**:
- RDB snapshots: Minimal overhead (~$2-5/month)

**Total Estimated Monthly Backup Cost**: $40-50

## Disaster Recovery Procedures

### Point-in-Time Recovery (PITR)

PITR allows database recovery to any point within the retention window (last 30 days).

**To restore to a specific point in time**:

```bash
# 1. Create a point-in-time restore
RESTORE_TIME="2026-02-12T14:30:00Z"  # Specify recovery time
RESTORE_SERVER_NAME="powervision-db-restored"

az postgres flexible-server restore \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER_NAME \
  --source-server powervision-db-prod \
  --restore-time $RESTORE_TIME

# 2. Verify restored database is online
az postgres flexible-server show \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER_NAME \
  --query "state"

# 3. Validate data integrity (run consistency checks)
# Connect to restored DB and validate record counts
psql -h $RESTORE_SERVER_NAME.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision \
  -c "SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM cases;"

# 4. If validation succeeds, rename/swap with production
# 5. If validation fails, delete restored server and retry
az postgres flexible-server delete \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER_NAME
```

### Geo-Restore (Regional Disaster)

Restore database to a different Azure region in case of regional outage:

```bash
# Geo-restore to secondary region (paired region)
SECONDARY_REGION="southeastasia"  # Paired region for Southeast Asia
RESTORE_SERVER_NAME="powervision-db-restored-geo"

az postgres flexible-server geo-restore \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER_NAME \
  --source-server "/subscriptions/{subscription}/resourceGroups/powervision-rg/providers/Microsoft.DBforPostgreSQL/flexibleServers/powervision-db-prod" \
  --location $SECONDARY_REGION
```

## Backup Monitoring

### Azure Monitor Alerts

Set up alerts for backup failures:

```bash
# Create alert for failed backup
az monitor metrics alert create \
  --resource-group powervision-rg \
  --name "PostgreSQL Backup Failed" \
  --scopes "/subscriptions/{subscription}/resourceGroups/powervision-rg/providers/Microsoft.DBforPostgreSQL/flexibleServers/powervision-db-prod" \
  --condition "avg backup_failed_count > 0" \
  --window-size 1h \
  --evaluation-frequency 5m \
  --action email-action \
  --description "Alert when PostgreSQL backup fails"
```

### Backup Status Dashboard

Create a monitoring dashboard in Azure Portal:

1. Go to Azure Monitor > Workbooks
2. Create new workbook
3. Add queries to track:
   - Last backup time
   - Backup duration trends
   - Backup size trends
   - Failed backup count
   - Storage used by backups

```kusto
// Query for backup monitoring
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL"
| where OperationName == "BackupCompleted" or OperationName == "BackupFailed"
| summarize
    SuccessCount = countif(OperationName == "BackupCompleted"),
    FailureCount = countif(OperationName == "BackupFailed")
    by tostring(TimeGenerated)
| order by TimeGenerated desc
```

## Backup Testing

### Quarterly Backup Test Schedule

Every 3 months (Feb 15, May 15, Aug 15, Nov 15):

1. **Backup Restoration Test**
   - Restore to temporary database
   - Validate data integrity
   - Run consistency checks
   - Verify application connectivity
   - Document results

2. **Failover Test**
   - If using failover groups, test automatic failover
   - Verify application reconnection
   - Measure RTO (should be < 5 minutes)

3. **Compliance Validation**
   - Verify all required data is backed up
   - Verify retention policies are enforced
   - Document for audit trail

### Backup Test Runbook

```bash
#!/bin/bash
# Backup restoration test script

set -e

TEST_DATE=$(date +%Y-%m-%d)
RESTORE_SERVER="powervision-db-test-$TEST_DATE"
RESTORE_TIME="$(date -u -d '5 hours ago' +%Y-%m-%dT%H:%M:%SZ)"

echo "Starting backup restoration test for $TEST_DATE"
echo "Restore time: $RESTORE_TIME"

# 1. Create restore
echo "Creating point-in-time restore..."
az postgres flexible-server restore \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER \
  --source-server powervision-db-prod \
  --restore-time $RESTORE_TIME

# 2. Wait for restore to complete
echo "Waiting for restore to complete..."
READY=false
TIMEOUT=600
ELAPSED=0
while [ "$READY" = "false" ] && [ $ELAPSED -lt $TIMEOUT ]; do
  STATE=$(az postgres flexible-server show \
    --resource-group powervision-rg \
    --name $RESTORE_SERVER \
    --query "state" -o tsv)
  if [ "$STATE" = "Ready" ]; then
    READY=true
  else
    sleep 10
    ELAPSED=$((ELAPSED + 10))
  fi
done

# 3. Validate data integrity
echo "Validating data integrity..."
PGPASSWORD=$DB_PASSWORD psql \
  -h $RESTORE_SERVER.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision \
  -c "
    SELECT
      'users' as table_name, COUNT(*) as record_count FROM users
    UNION ALL
    SELECT 'cases', COUNT(*) FROM cases
    UNION ALL
    SELECT 'sessions', COUNT(*) FROM sessions
    UNION ALL
    SELECT 'audit_logs', COUNT(*) FROM audit_logs;
  " > /tmp/validation_results_$TEST_DATE.txt

echo "Validation results:"
cat /tmp/validation_results_$TEST_DATE.txt

# 4. Cleanup
echo "Cleaning up test restore..."
az postgres flexible-server delete \
  --resource-group powervision-rg \
  --name $RESTORE_SERVER \
  --yes

echo "Backup restoration test completed successfully on $TEST_DATE"
```

## Troubleshooting

### Backup Failed

**Symptoms**: Backup task fails or no backup created

**Diagnosis**:
```bash
# Check backup logs
az postgres flexible-server show \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --query "backup"

# Check database state
az postgres flexible-server show \
  --resource-group powervision-rg \
  --name powervision-db-prod \
  --query "state"
```

**Resolution**:
- If database state is "Restarting", wait for restart to complete
- Check available storage: `az storage account show --name pvdatastorage --resource-group powervision-rg --query "properties.primaryEndpoints"`
- Verify backup retention hasn't exceeded storage limits
- Contact Azure support if persistent

### Slow Backup

**Symptoms**: Backup takes longer than expected (>2 hours)

**Resolution**:
- Check database transaction log size
- Verify network throughput to backup storage
- Consider running backups during lower-traffic periods
- Scale up backup storage if needed

### Restore Fails

**Symptoms**: Point-in-time restore fails or incomplete

**Diagnosis**:
```bash
# Check available restore points
az postgres flexible-server backup list \
  --resource-group powervision-rg \
  --server-name powervision-db-prod
```

**Resolution**:
- Ensure restore time is within retention window
- Check resource quotas in target region (vCore limits)
- Verify network connectivity
- Try restoring to different region

## Related Documentation

- [Disaster Recovery Runbook](./DISASTER_RECOVERY.md)
- [Dead Letter Queue Recovery](./DLQ_RECOVERY.md)
- [Architecture Guide](../CODEMAPS/INDEX.md)
