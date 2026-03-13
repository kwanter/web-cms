# PN Tanah Grogot Web CMS

This repository contains the production web stack for the PN Tanah Grogot CMS:

- `backend/` is the Laravel 12 API + Filament admin application.
- `frontend/` is the Next.js 16 public site.
- `ops/` contains production deployment templates, runbooks, and cutover checklists.

## Local Development

- Backend: `cd backend && composer install && php artisan migrate --seed && php artisan serve`
- Frontend: `cd frontend && npm install && npm run dev`

The frontend defaults to `http://localhost:8000/api/v1/public` unless `BACKEND_API_BASE_URL` is set.

## Production Ops

Start with these docs:

- [Deployment runbook](/Users/macbook/Documents/Developer/php/web-cms/ops/DEPLOYMENT.md)
- [Environment matrix](/Users/macbook/Documents/Developer/php/web-cms/ops/ENVIRONMENT.md)
- [Backup and restore](/Users/macbook/Documents/Developer/php/web-cms/ops/BACKUP-RESTORE.md)
- [WordPress migration rehearsal](/Users/macbook/Documents/Developer/php/web-cms/ops/MIGRATION-REHEARSAL.md)
