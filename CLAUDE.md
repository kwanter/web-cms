## AtlasMemory — AI Agent Protocol (MANDATORY)

> **This project is indexed by AtlasMemory.** You have access to proof-backed codebase memory.
> Follow these rules strictly — they exist to prevent hallucination and context waste.

### Project Snapshot
- **web-cms**
- **AI Readiness:** 86/100
- **614 files** | 1830 symbols | 8735 evidence anchors
- **Stack:** php (402), TypeScript (206), JavaScript (6)

#### Architecture
```
.kilo/worktrees                217 files → BackupDatabase, handle, backupSqlite
backend/app                    177 files → SyncPostGalleryAction, execute, BackupDatabase
frontend/src                   148 files → POST, transformPastedHTML, useRotatingIndex
backend/database                38 files → ApplicationFactory, definition, CaseStatisticFactory
backend/config                  13 files
backend/bootstrap                7 files
backend/resources                4 files
backend/routes                   3 files
```

#### Key Files
- `frontend/src/lib/cms-types.ts` — Cms types: exports MenuItem, QuickLink, DetailItem +48 more (51 types)
- `.kilo/worktrees/fantasy-pantry/frontend/src/lib/cms-types.ts` — Cms types: exports MenuItem, QuickLink, DetailItem +44 more (47 types)
- `.kilo/worktrees/fantasy-pantry/frontend/src/data/site-content.ts` — Site content: exports MenuItem, QuickLink, DetailItem +41 more (6 types, 38 c...
- `.kilo/worktrees/fantasy-pantry/frontend/src/lib/cms-mappers.ts` — Cms mappers: exports quickLinkFallbackImages, galleryFallbackImages, getStrin...
- `frontend/src/lib/cms-mappers.ts` — Cms mappers: exports quickLinkFallbackImages, galleryFallbackImages, getStrin...
- `frontend/src/lib/cms-admin-client.ts` — Cms admin client: exports resolveAdminApiBaseUrl, resolveBackendBaseUrl, ensu...
- `frontend/src/lib/cms-admin-types.ts` — Cms admin types: exports UserRole, AuthUser, LoginRequest +29 more (32 types)
- `.kilo/worktrees/fantasy-pantry/backend/app/Services/Scan/ConfigurationValidator.php` — Configuration validator: exports ConfigurationValidator, __construct, validat...

### MUST DO:
1. **Start every session** with `handshake` to get project brief, memory, and risk map
2. **Before reading files**, call `search_repo` or `build_context` first — AtlasMemory already knows what each file does
3. **Never guess** about code structure — use `search_repo` to find the right files
4. **After making changes**, call `log_decision(files, summary, why, type)` to record what you did and why
5. **For complex tasks**, use `build_context(mode="task", objective="...")` to get proof-backed context within token budget
6. **Check impact** before modifying shared code — use `analyze_impact(symbol_name)` to see who depends on it
7. **Record constraints** with `remember(type="constraint", text="...")` so future sessions don't repeat mistakes
8. **Enrich files** when AI Readiness is below 80%:
   - **First choice:** call `enrich_files(limit=100)` — uses CLI backend automatically
   - **No CLI?** You can enrich manually: read a file, then call `upsert_file_card` with semantic tags and purpose
   - **After changes:** use `refresh_cards_for_changed_files` to find stale cards, then update them
   - High enrichment = dramatically better search quality for all future sessions

### MUST NOT:
- Do NOT read files one-by-one with grep/cat when `search_repo` can find them instantly
- Do NOT guess file purposes — every file has an evidence-backed card accessible via AtlasMemory
- Do NOT ignore drift warnings — if AtlasMemory reports DRIFT, re-index before proceeding
- Do NOT skip `log_decision` after changes — future agents lose context without it
- Do NOT leave enrichment at 0% — this severely degrades search quality for future sessions

### Quick Reference:
| Need | Tool | Example |
|------|------|---------|
| Find files | `search_repo` | `search_repo("authentication middleware")` |
| Get context | `build_context` | `build_context(mode="task", objective="fix login bug")` |
| Check impact | `analyze_impact` | `analyze_impact(symbol_name="handleLogin")` |
| Prove claims | `prove` | `prove(claims="handleLogin validates credentials")` |
| Record work | `log_decision` | `log_decision(files=["src/auth.ts"], summary="...", why="...", type="fix")` |
| Remember | `remember` | `remember(type="constraint", text="Do not modify legacy API")` |
| Enrich files | `enrich_files` | `enrich_files(limit=10)` or manually via `upsert_file_card` |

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
