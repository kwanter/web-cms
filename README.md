# PN Tanah Grogot Web CMS — v1.8.1

[![Backend CI](https://github.com/kwanter/web-cms/actions/workflows/backend.yml/badge.svg)](https://github.com/kwanter/web-cms/actions/workflows/backend.yml)
[![Frontend CI](https://github.com/kwanter/web-cms/actions/workflows/frontend.yml/badge.svg)](https://github.com/kwanter/web-cms/actions/workflows/frontend.yml)

This repository contains the production web stack for the PN Tanah Grogot CMS:

- `backend/` is the Laravel 12 API + Filament admin application.
- `frontend/` is the Next.js 16 public site.
- `ops/` contains production deployment templates, runbooks, and cutover checklists.

## Local Development

- For Laravel and Vite, install the Bun version pinned in `backend/package.json` and run `cd backend && composer setup && composer dev`. Setup uses `bun install --frozen-lockfile`.
- For Next.js, use Node 22 and run `cd frontend && npm ci && npm run dev`. Commit dependency changes with `frontend/package-lock.json`.

### CI checks

PHPUnit runs against SQLite and MySQL with a 75% coverage floor. SQLite also runs shared checks, including the 30-second unit suite, the PHPStan baseline comparison and the OpenAPI export. The separate Bun job audits all backend asset dependencies and builds Vite assets.

Vitest measures application TS and TSX files, including unimported modules, and enforces 75% line coverage. The production npm audit blocks high and critical findings. The full npm audit reports findings and warns when results are unavailable. Playwright starts the standalone validation build on loopback for its homepage smoke test.

After an API change, run `composer scramble:export -- -v` in a migrated backend development environment. Then run `npm run sync:api-spec && npm run check:api-types` in `frontend` and commit the export, the frontend copy and the generated types together.

The frontend defaults to `http://localhost:8000/api/v1/public` unless `BACKEND_API_BASE_URL` is set.

## Production Ops

Start with these docs:

- [Deployment runbook](ops/DEPLOYMENT.md)
- [Environment matrix](ops/ENVIRONMENT.md)
- [Backup and restore](ops/BACKUP-RESTORE.md)
- [cPanel deployment](ops/CPANEL_DEPLOYMENT.md)
- [WordPress migration rehearsal](ops/MIGRATION-REHEARSAL.md)
