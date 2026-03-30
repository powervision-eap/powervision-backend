# PowerVision — Azure Cost Plan

> Last updated: 2026-02-20
> Subscription: `b121dda3-db22-439a-9471-7dc1e9b9d56d`
> Region: Southeast Asia (dev/staging) · Southeast Asia (prod)

---

## Environment Summary

| Environment | Strategy | Est. Monthly |
|-------------|----------|-------------|
| Dev | Auto-stop nights + weekends (~24% uptime) | **~$42** |
| Staging | Auto-stop nights + weekends (~24% uptime) | **~$42** |
| Production | Always-on, SOC 2 hardened | **~$515** |
| **Total** | | **~$599/month** |

---

## Dev Environment (`powervision-dev-rg`)

Auto-stop schedule: **Mon–Fri 7AM–7PM PHT** (23:00–11:00 UTC)

| Resource | SKU | Full Price | With Auto-stop (~24%) |
|----------|-----|-----------|----------------------|
| AKS Node Pool (1× B2s_v2) | Standard_B2s_v2 | ~$56/mo | ~$14/mo |
| PostgreSQL Flexible Server | Burstable B1ms | ~$14/mo | ~$3/mo |
| ACR Basic | Basic | ~$5/mo | ~$5/mo (storage billed 24/7) |
| Storage Account (blobs) | LRS Standard | ~$5/mo | ~$5/mo |
| Key Vault | Standard | ~$1/mo | ~$1/mo |
| Bandwidth / misc | — | ~$5/mo | ~$5/mo |
| **Subtotal** | | **~$86/mo** | **~$33–42/mo** |

> Log Analytics + App Insights removed (2026-02-20) — saves ~$52/mo.
> Remaining observability: AKS audit logs to Storage + app-level AuditService.

---

## Staging Environment (`powervision-staging-rg`)

Identical SKUs to dev. Auto-stop same schedule.

| Resource | SKU | Full Price | With Auto-stop (~24%) |
|----------|-----|-----------|----------------------|
| AKS Node Pool (1× B2s_v2) | Standard_B2s_v2 | ~$56/mo | ~$14/mo |
| PostgreSQL Flexible Server | Burstable B1ms | ~$14/mo | ~$3/mo |
| ACR Basic | Basic | ~$5/mo | ~$5/mo |
| Storage Account (blobs) | LRS Standard | ~$5/mo | ~$5/mo |
| Key Vault | Standard | ~$1/mo | ~$1/mo |
| Bandwidth / misc | — | ~$5/mo | ~$5/mo |
| **Subtotal** | | **~$86/mo** | **~$33–42/mo** |

---

## Production Environment (`powervision-prod-rg`)

Always-on. SOC 2 Type II hardened.

| Resource | SKU | Monthly |
|----------|-----|---------|
| AKS Node Pool (2× D2s_v3) | Standard_D2s_v3 | ~$140/mo |
| AKS System Pool (1× B2s_v2) | Standard_B2s_v2 | ~$56/mo |
| PostgreSQL Flexible Server | General Purpose D2s_v3 | ~$75/mo |
| Azure Application Gateway WAF_v2 | WAF_v2 | ~$250/mo |
| ACR Standard | Standard (geo-replication off) | ~$20/mo |
| Storage Account (blobs, ZRS) | ZRS Standard | ~$10/mo |
| Key Vault | Premium | ~$5/mo |
| Bandwidth / misc | — | ~$15/mo |
| **Subtotal** | | **~$571/mo** |

> App Gateway WAF_v2 dominates prod cost (~$250/mo). Alternative: Azure Front Door Standard
> (~$35/mo) — evaluate before prod launch.

---

## Auto-Stop Implementation

Dev and staging use a scheduled GitHub Actions workflow (`.github/workflows/auto-stop.yml`):

| Action | Time (PHT) | Time (UTC) | Cron |
|--------|-----------|-----------|------|
| Start (Mon–Fri) | 7:00 AM | 11:00 PM prior day | `0 23 * * 0-4` |
| Stop (Mon–Fri) | 7:00 PM | 11:00 AM same day | `0 11 * * 1-5` |
| Weekend | — | All day Sat–Sun | Remains stopped |

Resources stopped/started:
- AKS cluster: `powervision-dev-aks` / `powervision-staging-aks`
- PostgreSQL Flexible Server: `powervision-dev-postgres` / `powervision-staging-postgres`

---

## Cost Reduction History

| Date | Change | Monthly Saving |
|------|--------|---------------|
| 2026-02-20 | Removed Log Analytics (`powervision-dev-logs`) | ~$25/mo |
| 2026-02-20 | Removed Application Insights (`powervision-dev-appinsights`) | ~$27/mo |
| 2026-02-20 | Added auto-stop schedule for dev AKS + PostgreSQL | ~$50/mo |
| **Total savings** | | **~$102/mo** |

---

## SOC 2 Compliance Notes

| Control | Dev/Staging | Production |
|---------|------------|------------|
| Audit logging | App-level AuditService → DB | App-level AuditService → DB |
| Infrastructure logs | AKS audit logs → Storage | AKS audit logs → Storage |
| Network monitoring | NSG flow logs | NSG flow logs + WAF logs |
| Secrets management | Key Vault | Key Vault Premium |
| Encryption at rest | Default ADE | Default ADE + CMK optional |
| Encryption in transit | TLS 1.2+ (cert-manager) | TLS 1.2+ (App Gateway) |
| Monitoring | App-level only | App-level + WAF alerts |

> Log Analytics was removed. If a future SOC 2 audit requires centralized log aggregation,
> re-enable `powervision-prod-logs` for production only (~$25–30/mo).
