# Git Workflow Rules

## Branch Protection — NEVER push directly to main or staging

- **NEVER** `git push origin main` — main is updated via PR from staging only
- **NEVER** `git push origin staging` — staging is updated via PR from develop only
- **ALWAYS** push to `develop` branch for all changes

## Branching Strategy

```
develop   → staging (via PR)  → main (via PR)
develop   → release/x.x.x (for prod deployment)
```

| Branch | Purpose | How to update |
|---|---|---|
| `develop` | Active development | Push directly |
| `staging` | Pre-release validation | PR from `develop` → `staging` |
| `main` | Stable/blessed code | PR from `staging` → `main` |
| `release/x.x.x` | Production release | Created from `staging` |

## Deployment Mapping

| Branch | Deploys to |
|---|---|
| `develop` | Dev environment |
| `staging` | Staging environment |
| `release/x.x.x` | Production environment |
| `main` | Nowhere (CI only) |

## Workflow

1. Make changes and push to `develop` → auto-deploys to Dev
2. Ready for staging? Create PR: `develop` → `staging` → auto-deploys to Staging
3. Ready for prod? Create `release/x.x.x` from `staging` → deploys to Prod
4. After release, create PR: `staging` → `main` to keep main up to date
