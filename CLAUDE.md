# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

PN Tanah Grogot Web CMS — a headless CMS for an Indonesian district court. Laravel 12 + Filament v4 admin API backend, Next.js 16 + React 19 public-facing frontend.

```
/backend    Laravel 12 API + Filament v4 admin panel (PHP 8.2)
/frontend   Next.js 16 public site (TypeScript, React 19)
/ops        Production deployment templates, runbooks, shell scripts
```

## Commands

### Backend (`cd backend`)

```bash
composer install              # Install PHP dependencies
php artisan serve             # Dev server — WARNING: ignores server.php (use "php -S localhost:8000 server.php" for upload overrides)
composer dev                  # Concurrent: php -S (with upload override) + queue + pail + vite
php artisan migrate --seed    # Run migrations with seeders
composer dev                  # Concurrent: server + queue + pail + vite
composer test                 # Clear config + run tests
php artisan test              # Run all tests
php artisan test --filter=TestClassName          # Single test class
php artisan test tests/Feature/SpecificTest.php  # Single test file
./vendor/bin/pint             # Lint (PSR-12)
./vendor/bin/pint --fix       # Auto-fix lint issues
php artisan config:clear       # Clear config cache
php artisan cache:clear        # Clear application cache
```

> **Video upload note:** The system `php.ini` defaults `upload_max_filesize` to 2MB which blocks video uploads. `backend/server.php` overrides this to 100MB, BUT it only applies when the server starts with `php -S localhost:8000 server.php` — `composer dev` uses this. The file is gitignored — recreate it if missing:
> ```php
> // backend/server.php — place in Laravel root
> ini_set('upload_max_filesize', '100M');
> ini_set('post_max_size', '100M');
> ```

### Frontend (`cd frontend`)

```bash
npm install                   # Install JS dependencies
npm run dev                   # Dev server (port 3000)
npm run build                 # Production build (standalone output)
npm run lint                  # ESLint
npm run test                  # Vitest (single run)
npx vitest run --reporter=verbose src/path/to/test.test.tsx  # Single test
npx vitest --watch            # Watch mode
```

## Architecture

### Backend

- **API**: RESTful public API at `/api/v1/public` with 13 endpoints (throttled, cache headers middleware). Controllers in `app/Http/Controllers/Api/V1/Public/`.
- **Admin**: Filament v4 resources in `app/Filament/Resources/` for Posts, Pages, Users, Applications, GalleryItems, Menus, AuditLogs, Surveys, CaseStatistics.
- **Models**: 20 Eloquent models in `app/Models/`. Key models: Post, Page (reuses Post model with type), User, Application, GalleryItem, Menu, Setting, VisitorEvent, VisitorStat, SippSchedule, Survey, CaseStatistic.
- **Services**: Business logic in `app/Services/Scan/` — scan/audit services (DependencyAuditService, SecurityAuditService, DatabaseHealthService, ConfigurationValidator, ReportGeneratorService).
- **Console Commands**: 8 artisan commands in `app/Console/Commands/` — backup:database, import:wordpress-content, project:scan, visitor:purge, visitor:rollup, sync:rss-feeds, sync:sipp-schedules, sync:youtube-items.
- **Observers**: PostObserver (post lifecycle events), AuditObserver (audit logging).
- **Form Requests**: Validation in `app/Http/Requests/Api/`.
- **Testing**: PHPUnit with SQLite in-memory. Feature tests cover public API, admin access/workflow, previews, observers, console commands, WordPress import, sync integrations.

### Frontend

- **App Router**: Route group `(public)` for public pages. Routes: berita, halaman, galeri, aplikasi, jadwal-sidang, statistik-perkara, survei, pencarian, preview, etc.
- **Server Components by default**: `use client` only for interactive components.
- **Components**: Custom React components in `src/components/` — no component library. Includes visitor-tracker, case-statistics-chart (Recharts), youtube-carousel, whatsapp-button, etc.
- **Testing**: Vitest + React Testing Library + jsdom. Use `data-testid` for selectors.
- **API Base**: Defaults to `http://localhost:8000/api/v1/public`. Override with `BACKEND_API_BASE_URL` env var.

### Ops

- `ops/scripts/` — 9 shell scripts for deployment, backup/restore, health checks, security scanning.
- `ops/systemd/`, `ops/supervisor/`, `ops/cron/`, `ops/apache/` — server config templates.
- CI via GitHub Actions (`.github/workflows/ci.yml`).

## Code Style

### PHP / Laravel

- PHP 8.2+, strict types, typed properties, explicit return types
- PSR-12 via Laravel Pint (4-space indent)
- Thin controllers, Form Request validation, Service classes for business logic
- Eager loading with `with()` to avoid N+1
- `foreignId()->constrained()` in migrations; all migrations reversible

### TypeScript / React / Next.js

- TypeScript strict mode, explicit types on exports, avoid `any`
- ESLint with Next.js config (2-space indent)
- Path alias: `@/` maps to `src/`
- Function components with hooks; Server Components by default
- DOMPurify for HTML sanitization; Recharts for charts

## Environment

- Backend local: SQLite; production: MySQL
- Backend API: `http://localhost:8000/api/v1/public`
- Frontend dev: `http://localhost:3000`
- Never commit `.env` files or real secrets
