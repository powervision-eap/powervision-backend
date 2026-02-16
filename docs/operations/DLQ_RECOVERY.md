# Dead Letter Queue (DLQ) Recovery

## Overview

PowerVision uses BullMQ for background job processing with 5 active queues:
- `email` (5 concurrent jobs)
- `notification` (10 concurrent jobs)
- `import` (1 concurrent job)
- `report` (2 concurrent jobs)
- `scheduled` (1 concurrent job)

When jobs fail after all retries are exhausted, they are sent to a Dead Letter Queue (DLQ) stored in Azure Queue Storage. This document describes how to identify, analyze, and recover failed jobs.

## DLQ Architecture

### Job Failure Flow

```
BullMQ Queue
  ↓
  [Job Processing]
  ↓
  [Retry 1] → Failed
  [Retry 2] → Failed
  [Retry 3] → Failed
  ↓
  [All Retries Exhausted]
  ↓
  DLQ (Azure Queue Storage)
  ↓
  [Manual Recovery/Analysis]
```

### DLQ Storage

Jobs are serialized to Azure Queue Storage as JSON:

```json
{
  "queueName": "email",
  "jobId": "abc-123",
  "jobName": "SendOtpEmail",
  "data": {
    "email": "user@example.com",
    "code": "123456"
  },
  "failureReason": "Failed to send email: SMTP timeout",
  "failureTimestamp": "2026-02-12T15:30:00Z",
  "retryCount": 3,
  "attempts": [
    {
      "attempt": 1,
      "error": "SMTP timeout",
      "timestamp": "2026-02-12T15:15:00Z"
    },
    {
      "attempt": 2,
      "error": "SMTP timeout",
      "timestamp": "2026-02-12T15:20:00Z"
    },
    {
      "attempt": 3,
      "error": "SMTP connection refused",
      "timestamp": "2026-02-12T15:30:00Z"
    }
  ]
}
```

## Monitoring DLQ

### Real-Time Monitoring

**Check DLQ Size**:

```bash
# Get DLQ queue depth
az storage queue metadata show \
  --account-name pvdatastorage \
  --name powervision-dlq \
  --query "properties.approximateMessageCount"

# Expected: 0 (under normal operation)
# Alert if: > 10 (indicates systemic failures)
```

**View DLQ Messages**:

```bash
# Peek at messages without removing them
az storage message peek \
  --account-name pvdatastorage \
  --queue-name powervision-dlq \
  --num-messages 5

# Shows: MessageId, InsertionTime, DequeueCount, MessageText
```

### Alerting

**Set Up Azure Monitor Alert**:

```bash
# Alert if DLQ has > 10 messages
az monitor metrics alert create \
  --resource-group powervision-rg \
  --name "DLQ Size Alert" \
  --scopes "/subscriptions/{subscription}/resourceGroups/powervision-rg/providers/Microsoft.Storage/storageAccounts/pvdatastorage" \
  --condition "avg ApproximateMessageCount > 10" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action email-action
```

**Dashboard Query** (Application Insights):

```kusto
// Show DLQ activity over time
customEvents
| where name == "job_failed" or name == "dlq_enqueue"
| summarize FailureCount = count() by bin(timestamp, 1h), tostring(customDimensions.queueName)
| order by timestamp desc
```

---

## DLQ Recovery Procedures

### Quick Reference: Common Failures

| Job Type | Common Failures | Resolution |
|----------|-----------------|-----------|
| `SendOtpEmail` | SMTP timeout, sender auth failed | Check Azure Communication Services; verify sender email |
| `SendEmailNotification` | Invalid recipient, template not found | Validate email addresses; verify template exists |
| `PushNotification` | Invalid device token, APNS/FCM error | Refresh notification tokens; check Azure Notification Hubs |
| `ImportEmployees` | File format error, row validation failed | Check import file format; fix data before retry |
| `GenerateReport` | Memory error, large dataset timeout | Split into smaller reports; increase job timeout |

---

### Recovery Workflow

**Step 1: Assess DLQ (5 minutes)**

```bash
# Get message count
QUEUE_SIZE=$(az storage message peek \
  --account-name pvdatastorage \
  --queue-name powervision-dlq \
  --num-messages 1 \
  --query "length(@)")

echo "DLQ Size: $QUEUE_SIZE messages"

if [ "$QUEUE_SIZE" -eq 0 ]; then
  echo "✓ DLQ is empty - no recovery needed"
  exit 0
fi
```

**Step 2: Classify Failures (10 minutes)**

```bash
# Export all DLQ messages to file for analysis
az storage message get \
  --account-name pvdatastorage \
  --queue-name powervision-dlq \
  --num-messages 32 \
  > /tmp/dlq_messages.json

# Parse and categorize by job type
jq -r '.[].MessageText | fromjson | .jobName' /tmp/dlq_messages.json | sort | uniq -c

# Example output:
# 3 SendOtpEmail
# 2 GenerateReport
# 1 PushNotification
```

**Step 3: Investigate Root Cause (15 minutes)**

```bash
# For each failed job, check logs
# Example: SMTP timeout in SendOtpEmail

# Check Azure Communication Services logs
az monitor diagnostic-settings list \
  --resource-group powervision-rg \
  --resource-type "Microsoft.Communication/CommunicationServices" \
  --resource-name "powervision-commsvc"

# Check application logs for stack traces
kubectl logs -n production \
  -l app=queue-processor \
  --tail=100 \
  --since=2h | grep -A 5 "SendOtpEmail"

# Check infrastructure
# - Is Azure Communication Services online?
# - Is Redis online?
# - Is application's network connectivity OK?
```

**Step 4: Fix Root Cause (varies)**

Common fixes:

- **SMTP/Email failures**: Restart Azure Communication Services; verify sender credentials
- **Invalid data**: Fix data in source system; re-enqueue with corrected data
- **Resource timeouts**: Increase timeout configuration; scale up resources
- **Authentication errors**: Rotate/refresh credentials; restart deployment

**Step 5: Classify Jobs for Recovery**

```bash
# Category A: Transient failures (retry)
# - Network timeouts
# - Resource temporarily unavailable
# → Safe to retry immediately

# Category B: Data/validation failures (manual fix)
# - Invalid email format
# - Template not found
# → Must fix data before retrying

# Category C: Configuration issues (system fix)
# - SMTP auth failed
# - API key invalid
# → System must be fixed, then retry

# Category D: Business logic failures (analyze)
# - Job no longer applicable (e.g., deleted employee)
# - User already received notification
# → May not need recovery
```

---

## Recovery Procedures by Job Type

### Procedure A: Email Job Recovery

**Scenario**: Multiple `SendOtpEmail` jobs failed due to SMTP timeout

```bash
# 1. Verify Azure Communication Services is healthy
az communication show \
  --resource-group powervision-rg \
  --name powervision-commsvc \
  --query "properties.state"

# 2. Check sender email configuration
SENDER_EMAIL=$(az storage account show \
  -g powervision-rg \
  -n pvdatastorage \
  --query "tags.sender_email" -o tsv)

echo "Sender email: $SENDER_EMAIL"

# 3. Extract failed jobs from DLQ
jq -r '.[] | select(.MessageText | contains("SendOtpEmail")) | .MessageText | fromjson' \
  /tmp/dlq_messages.json > /tmp/failed_email_jobs.json

# 4. Validate emails before resending
jq -r '.data.email' /tmp/failed_email_jobs.json | sort | uniq > /tmp/emails_to_send.txt

# Validate format (simple regex)
grep -E '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$' /tmp/emails_to_send.txt

# 5. Create recovery job script
cat > /tmp/recover_email_jobs.sh << 'EOF'
#!/bin/bash

# Reconnect to Redis and re-enqueue jobs
REDIS_HOST=$(kubectl get secret -n production redis-config -o jsonpath='{.data.host}' | base64 -d)
REDIS_PORT=$(kubectl get secret -n production redis-config -o jsonpath='{.data.port}' | base64 -d)

# Process each failed job
while IFS= read -r job_json; do
  JOB_NAME=$(echo $job_json | jq -r '.jobName')
  JOB_DATA=$(echo $job_json | jq -r '.data')

  # Re-add to email queue
  redis-cli -h $REDIS_HOST -p $REDIS_PORT \
    LPUSH email:jobs "$(echo $job_json | jq '@json')"

  echo "Re-queued: $JOB_NAME for email: $(echo $JOB_DATA | jq -r '.email')"
done < /tmp/failed_email_jobs.json
EOF

chmod +x /tmp/recover_email_jobs.sh
bash /tmp/recover_email_jobs.sh

# 6. Monitor recovery
kubectl logs -f deployment/queue-processor -n production --grep="email"
```

### Procedure B: Import Job Recovery

**Scenario**: Employee import failed due to file format issue

```bash
# 1. Identify the import job
jq '.[] | select(.MessageText | contains("ImportEmployees"))' \
  /tmp/dlq_messages.json > /tmp/import_failure.json

cat /tmp/import_failure.json

# Example output:
# {
#   "jobName": "ImportEmployees",
#   "failureReason": "Invalid header: expected 'email', got 'Email'",
#   "data": { "importJobId": "uuid123", "fileName": "employees.xlsx" }
# }

# 2. Get import job details
IMPORT_JOB_ID=$(jq -r '.data.importJobId' /tmp/import_failure.json)

# Connect to database and check import status
psql -h powervision-db-prod.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision << EOF
SELECT
  id,
  status,
  total_rows,
  processed_rows,
  errors
FROM import_jobs
WHERE id = '$IMPORT_JOB_ID';
EOF

# 3. Fix the import file
# - Correct headers
# - Fix data validation issues
# - Re-upload to Azure Blob Storage

CONTAINER="imports"
FIXED_FILE="/tmp/employees_fixed.xlsx"

az storage blob upload \
  --account-name pvdatastorage \
  --container-name $CONTAINER \
  --name "employees_fixed_$(date +%s).xlsx" \
  --file $FIXED_FILE

# 4. Create new import job with fixed file
curl -X POST https://api.powervision.local/import/employees \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "employees_fixed.xlsx",
    "sourceContainer": "imports"
  }'

# 5. Monitor new import job
# (application will process automatically)
```

### Procedure C: Notification Job Recovery

**Scenario**: Push notification failed due to invalid device token

```bash
# 1. Identify failed notification jobs
jq '.[] | select(.MessageText | contains("PushNotification"))' \
  /tmp/dlq_messages.json > /tmp/notification_failures.json

# 2. Categorize failures
cat /tmp/notification_failures.json | jq -r '.failureReason' | sort | uniq -c

# Example output:
# 2 Invalid device token
# 1 Notification Hub auth failed

# 3. For invalid tokens: refresh from database
EMPLOYEE_ID=$(jq -r '.data.employeeId' /tmp/notification_failures.json | head -1)

psql -h powervision-db-prod.postgres.database.azure.com \
  -U pgadmin@powervision-db-prod \
  -d powervision << EOF
SELECT
  employee_id,
  platform,
  token,
  is_active
FROM push_notification_tokens
WHERE employee_id = '$EMPLOYEE_ID'
ORDER BY created_at DESC
LIMIT 5;
EOF

# If tokens are stale, mobile app must re-register
# Send push notification asking user to reinstall app / re-register tokens

# 4. For auth failures: check Notification Hub config
az notification-hub show \
  --resource-group powervision-rg \
  --namespace-name powervision-ns \
  --name powervision-hub

# 5. Re-enqueue notifications (if tokens are valid)
# (Similar process as email recovery above)
```

### Procedure D: Report Job Recovery

**Scenario**: Report generation timed out due to large dataset

```bash
# 1. Check report job details
jq '.[] | select(.MessageText | contains("GenerateReport"))' \
  /tmp/dlq_messages.json

# 2. Analyze timeout cause
# - Query execution time
# - Memory usage
# - Data volume

# 3. Split report into smaller chunks
# Example: Monthly report → split into weekly

REPORT_PARAMS=$(jq -r '.data' /tmp/dlq_messages.json | head -1)
echo "Original params: $REPORT_PARAMS"

# Create 4 smaller reports instead of 1 large
for week in {1..4}; do
  START_DATE=$(date -d "$(date +%Y-%m-01) - $week week" +%Y-%m-%d)
  END_DATE=$(date -d "$START_DATE + 7 days" +%Y-%m-%d)

  curl -X POST https://api.powervision.local/reports/export \
    -H "Authorization: Bearer $JWT_TOKEN" \
    -H "Content-Type: application/json" \
    -d "{
      \"reportType\": \"utilization\",
      \"startDate\": \"$START_DATE\",
      \"endDate\": \"$END_DATE\",
      \"format\": \"xlsx\"
    }"
done

# 4. Monitor report jobs
kubectl logs -f deployment/queue-processor -n production | grep "report"
```

---

## Automated DLQ Recovery

### Scheduled Recovery Script

Create an automated script to recover common failures:

**Script**: `scripts/recovery/dlq-recovery.sh`

```bash
#!/bin/bash

set -e

echo "Starting DLQ Recovery..."
START_TIME=$(date +%s)

# Configuration
DLQ_QUEUE="powervision-dlq"
STORAGE_ACCOUNT="pvdatastorage"
REDIS_HOST=${REDIS_HOST:-"powervision-cache.redis.cache.azure.com"}
REDIS_PORT=${REDIS_PORT:-"6379"}

# Get DLQ message count
QUEUE_SIZE=$(az storage message peek \
  --account-name $STORAGE_ACCOUNT \
  --queue-name $DLQ_QUEUE \
  --num-messages 1 \
  --query "length(@)" 2>/dev/null || echo "0")

echo "DLQ Size: $QUEUE_SIZE messages"

if [ "$QUEUE_SIZE" -eq 0 ]; then
  echo "✓ DLQ is empty - no recovery needed"
  exit 0
fi

# Export all messages
az storage message get \
  --account-name $STORAGE_ACCOUNT \
  --queue-name $DLQ_QUEUE \
  --num-messages 32 \
  > /tmp/dlq_messages.json

# Classify failures
TRANSIENT_FAILURES=$(jq -r '.[] | select(.MessageText | contains("timeout") or contains("temporarily")) | .MessageId' /tmp/dlq_messages.json | wc -l)
CONFIG_FAILURES=$(jq -r '.[] | select(.MessageText | contains("auth") or contains("credentials")) | .MessageId' /tmp/dlq_messages.json | wc -l)
DATA_FAILURES=$(jq -r '.[] | select(.MessageText | contains("invalid") or contains("format")) | .MessageId' /tmp/dlq_messages.json | wc -l)

echo "Failure Classification:"
echo "  - Transient (can retry): $TRANSIENT_FAILURES"
echo "  - Configuration: $CONFIG_FAILURES"
echo "  - Data validation: $DATA_FAILURES"

# Retry transient failures
if [ "$TRANSIENT_FAILURES" -gt 0 ]; then
  echo "Retrying transient failures..."

  jq -r '.[] | select(.MessageText | contains("timeout") or contains("temporarily")) | .MessageText | fromjson' \
    /tmp/dlq_messages.json | while read -r job_json; do

    QUEUE_NAME=$(echo "$job_json" | jq -r '.queueName')
    JOB_NAME=$(echo "$job_json" | jq -r '.jobName')

    # Re-enqueue in Redis
    redis-cli -h $REDIS_HOST -p $REDIS_PORT -a $REDIS_PASSWORD \
      LPUSH "${QUEUE_NAME}:jobs" "$(echo "$job_json" | jq '@json')"

    echo "  ✓ Re-queued: $JOB_NAME"
  done

  echo "Transient recovery complete"
fi

# Alert on configuration failures
if [ "$CONFIG_FAILURES" -gt 0 ]; then
  echo "⚠️ ALERT: $CONFIG_FAILURES configuration failures detected"
  echo "Manual intervention required - check system credentials"
  # Send alert to ops team
fi

# Alert on data failures
if [ "$DATA_FAILURES" -gt 0 ]; then
  echo "⚠️ ALERT: $DATA_FAILURES data validation failures detected"
  echo "Manual intervention required - check source data"
  # Send alert to ops team
fi

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo "DLQ Recovery completed in ${DURATION}s"
```

### Deploy Automated Recovery

Schedule the recovery script to run daily:

```bash
# Create Kubernetes CronJob
cat > /tmp/dlq-recovery-cronjob.yaml << 'EOF'
apiVersion: batch/v1
kind: CronJob
metadata:
  name: dlq-recovery
  namespace: production
spec:
  schedule: "0 2 * * *"  # Daily at 2 AM UTC
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: dlq-recovery
            image: powervisionacr.azurecr.io/dlq-recovery:latest
            env:
            - name: REDIS_HOST
              value: "powervision-cache.redis.cache.azure.com"
            - name: REDIS_PORT
              value: "6379"
            - name: AZURE_STORAGE_ACCOUNT
              value: "pvdatastorage"
          restartPolicy: OnFailure
EOF

kubectl apply -f /tmp/dlq-recovery-cronjob.yaml

# Monitor CronJob
kubectl get cronjob -n production
kubectl get jobs -n production | grep dlq-recovery
```

---

## Monitoring & Alerting

### Key Metrics to Track

```kusto
// DLQ size trends (Application Insights)
customEvents
| where name == "dlq_enqueue" or name == "dlq_recover"
| summarize
    TotalEnqueued = count() by tostring(customDimensions.queueName), bin(timestamp, 1h)
| order by timestamp desc

// Job failure rate by queue
customEvents
| where name == "job_failed"
| summarize
    FailureCount = count(),
    AvgRetries = avg(toreal(customDimensions.retryCount))
    by tostring(customDimensions.queueName)
| order by FailureCount desc
```

### Alert Thresholds

| Metric | Threshold | Action |
|--------|-----------|--------|
| DLQ size | > 10 messages | Page on-call |
| DLQ size | > 100 messages | Critical incident |
| Job failure rate | > 5% | Investigate cause |
| Recovery success rate | < 80% | Manual review required |

---

## Recovery Testing

Test DLQ recovery quarterly:

```bash
# 1. Simulate job failure
# Temporarily disable queue processing:
kubectl set env deployment/queue-processor \
  -n production \
  PROCESS_QUEUE="false"

# 2. Trigger jobs (they will fail and go to DLQ)
# Or manually enqueue test job

# 3. Verify DLQ received jobs
az storage message peek \
  --account-name pvdatastorage \
  --queue-name powervision-dlq

# 4. Re-enable queue processing
kubectl set env deployment/queue-processor \
  -n production \
  PROCESS_QUEUE="true"

# 5. Run recovery script
bash scripts/recovery/dlq-recovery.sh

# 6. Verify jobs were recovered
kubectl logs -f deployment/queue-processor -n production
```

---

## Related Documentation

- [Disaster Recovery Runbook](./DISASTER_RECOVERY.md)
- [Backup & Recovery Strategy](./BACKUP_RECOVERY.md)
- [Architecture Guide](../CODEMAPS/INDEX.md)
