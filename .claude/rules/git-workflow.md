# Git Workflow Rules

## Branch Protection — NEVER push directly to main

- **NEVER** `git push origin main` — main is updated via PR from staging only
- **ALWAYS** push to `develop` branch for all changes
- **OK** to merge develop into staging directly (`git checkout staging && git merge develop && git push origin staging`)

## Branching Strategy

```
develop (push directly) → staging (merge from develop) → main (PR only)
develop → release/x.x.x (for prod deployment)
```

| Branch | Purpose | How to update |
|---|---|---|
| `develop` | Active development | Push directly |
| `staging` | Pre-release validation | Merge from `develop` |
| `main` | Stable/blessed code | PR from `staging` → `main` only |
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
2. Ready for staging? Merge develop into staging → auto-deploys to Staging
3. Ready for prod? Create `release/x.x.x` from `staging` → deploys to Prod
4. After release, create PR: `staging` → `main` to keep main up to date
