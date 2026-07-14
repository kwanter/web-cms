# PN Tanah Grogot Web CMS — v1.3.2

[![Backend CI](https://github.com/kwanter/web-cms/actions/workflows/backend.yml/badge.svg)](https://github.com/kwanter/web-cms/actions/workflows/backend.yml)
[![Frontend CI](https://github.com/kwanter/web-cms/actions/workflows/frontend.yml/badge.svg)](https://github.com/kwanter/web-cms/actions/workflows/frontend.yml)

This repository contains the production web stack for the PN Tanah Grogot CMS:

- `backend/` is the Laravel 12 API + Filament admin application.
- `frontend/` is the Next.js 16 public site.
- `ops/` contains production deployment templates, runbooks, and cutover checklists.

## Local Development

- Backend: `cd backend && composer install && php artisan migrate --seed && php artisan serve`
- Frontend: `cd frontend && bun install && bun run dev`

The frontend defaults to `http://localhost:8000/api/v1/public` unless `BACKEND_API_BASE_URL` is set.

### Optional: git pre-commit hook

Catch `frontend/package.json` edits without a regenerated `frontend/bun.lock` before pushing (CI also enforces this via `bun install --frozen-lockfile`):

```bash
git config core.hooksPath .githooks
```

## Audit

The most recent codebase audit is at [`docs/audit-2026-07-14-post-update/REPORT.md`](docs/audit-2026-07-14-post-update/REPORT.md).
All 16 confirmed findings were fixed in v1.3.2. The remediation plan is at
[`docs/plans/post-audit-remediation-plan.md`](docs/plans/post-audit-remediation-plan.md).

## Production Ops

Start with these docs:

- [Deployment runbook](ops/DEPLOYMENT.md)
- [Environment matrix](ops/ENVIRONMENT.md)
- [Backup and restore](ops/BACKUP-RESTORE.md)
- [cPanel deployment](ops/CPANEL_DEPLOYMENT.md)
- [WordPress migration rehearsal](ops/MIGRATION-REHEARSAL.md)
