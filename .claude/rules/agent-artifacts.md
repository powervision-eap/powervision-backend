# Agent Artifact Rules

## NEVER commit temporary agent files to any repo

Agent sessions often produce work-log files as side effects. These must NEVER be committed:

### Files to NEVER commit

| Pattern | Examples |
|---|---|
| Audit/review reports | `SPRINT_1_AUDIT_REPORT.md`, `REVIEW_FEEDBACK_APPLIED.md` |
| Verification artifacts | `VERIFICATION_CHECKLIST.md`, `verify-fixes.sh` |
| Change summaries | `FILES_CHANGED_SUMMARY.md`, `REVIEW_FEEDBACK_APPLIED_SUMMARY.md` |
| Migration guides | `MIGRATION_GUIDE.md` |
| Best-practice notes | `AZURE_MCP_BEST_PRACTICES_APPLIED.md` |
| One-off shell scripts | `verify-*.sh`, `test-*.sh`, `check-*.sh` |
| Duplicate k8s manifests | Agent-created flat manifests that duplicate Kustomize-managed ones |

### How to identify agent artifacts

Ask: "Would a developer on the team need this file to understand or run the project?"
- **YES** → it's a real doc, put it in the right place (see below)
- **NO** → it's an agent work log, delete it before committing

### Where to put documentation that SHOULD be kept

| Content type | Where it goes |
|---|---|
| Session summary / what changed and why | `docs/sessions/YYYY-MM-DD-description.md` |
| Architecture decisions | `docs/decisions/YYYY-MM-DD-adr-title.md` |
| Sprint audit findings | `docs/sessions/YYYY-MM-DD-sprint-N-audit.md` |
| Infrastructure notes | `infra/README.md` or `infra/docs/` |
| API documentation | `powervision-backend/docs/` |

### Cleanup before committing

Always run `git status` before committing. If you see unexpected `.md` files or `.sh` scripts
at the repo root that aren't `README.md` or listed in the project structure, delete them.

```bash
# Quick check for agent artifacts
git status --short | grep "??" | grep -E "\.(md|sh)$"
```

### The right way to document agent work

INSTEAD of creating a file → write a meaningful commit message:

```
feat(auth): replace jwtDecode with jose jwtVerify in middleware

- Cryptographic signature verification (HS256, algorithm pinned)
- Fail-closed: missing JWT_SECRET denies admin access
- DEV_MODE bypass preserved for local development
- Add assertAdminRole() server component utility for admin layouts
- Wire JWT_SECRET from backend-secrets K8s Secret into web deployment
- Standardise BACKEND_API_URL across all BFF route files

Closes #PV-123
```

For longer context, use the PR description — not a committed file.
