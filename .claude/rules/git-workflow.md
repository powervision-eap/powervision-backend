# Git Workflow Rules

## Branch Protection — NEVER push directly to main

- **NEVER** `git push origin main` — main is updated via PR from staging only
- **ALWAYS** push to `develop` branch for all changes
- **OK** to merge develop into staging directly (`git checkout staging && git merge develop && git push origin staging`)

## Branching Strategy

```
develop (push directly) → staging (merge from develop) → main (PR only)
```

| Branch | Purpose | How to update | Deploys to |
|---|---|---|---|
| `develop` | Active development | Push directly | Dev |
| `staging` | Pre-release validation | Merge from `develop` | Staging |
| `main` | Production / stable | PR from `staging` only | Production |

## Deployment Triggers

- Deployment only triggers when `package.json` version changes
- `workflow_dispatch` bypasses version check (for manual re-deploys to dev)

## Workflow

1. Make changes and push to `develop` → auto-deploys to Dev (if version bumped)
2. Ready for staging? Merge develop into staging → auto-deploys to Staging (if version bumped)
3. Ready for prod? Create PR: `staging` → `main` → auto-deploys to Production (if version bumped)
