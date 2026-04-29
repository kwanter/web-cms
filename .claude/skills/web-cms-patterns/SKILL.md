---
name: web-cms-patterns
description: Coding patterns extracted from web-cms Laravel 12 + Next.js 16 CMS
version: 1.0.0
source: local-git-analysis
analyzed_commits: 200
---

# web-cms Patterns

## Commit Conventions

**Conventional commits with scoped type prefixes:**
```
feat(module): description   — New feature (module = media, files, collections, editor, cms, admin-api, frontend, etc.)
fix(module): description    — Bug fix
chore(deps): description    — Dependency changes
chore(console): description — CLI/Artisan commands
docs: description          — Documentation
refactor(module): description — Code restructure
refactor(cms): description — UI refactor
```

## Code Architecture

### Backend (Laravel 12 + Filament v4)

```
backend/
├── app/
│   ├── Console/Commands/         # Artisan commands (PascalCase names)
│   ├── Filament/Resources/        # Filament resource panels
│   ├── Http/
│   │   ├── Controllers/Api/V1/
│   │   │   ├── Admin/            # Admin-only controllers
│   │   │   │   └── [Resource]/  # Often organized by resource
│   │   │   └── Public/           # Public-facing controllers
│   │   ├── Requests/Api/V1/      # Form request validation
│   │   │   ├── Admin/
│   │   │   │   └── [Resource]/
│   │   │   └── Public/
│   │   └── Resources/           # API Resources (JSON transformers)
│   ├── Models/                   # Eloquent models (PascalCase singular)
│   ├── Policies/                  # Authorization policies (ModelName + Policy)
│   ├── Services/                 # Business logic services
│   └── Observers/               # Model event observers
├── database/
│   ├── migrations/               # Timestamped: YYYY_MM_DD_HHMMSS_description.sql.php
│   ├── factories/               # Model factories
│   └── seeders/
├── routes/
│   └── api.php                  # All API routes
└── tests/
    ├── Feature/                 # Integration tests (match controller/endpoint structure)
    └── Unit/                    # Unit tests
```

### Frontend (Next.js 16 + React 19 + TypeScript + Tailwind v4)

```
frontend/src/
├── app/
│   ├── (cms)/dashboard/        # Admin CMS pages
│   │   ├── layout.tsx
│   │   └── [resource]/new/page.tsx
│   │   └── [resource]/page.tsx
│   ├── (public)/              # Public-facing pages
│   └── layout.tsx
├── components/
│   ├── cms/                   # CMS components (camelCase.tsx)
│   │   ├── file-filters.tsx
│   │   ├── file-grid.tsx
│   │   └── bulk-actions-bar.tsx
│   ├── public-pages.tsx       # Public pages wrapper
│   └── ui/                    # Shared UI primitives (shadcn/ui)
└── lib/
    ├── cms-admin-client.ts    # Admin API client functions
    ├── cms-client.ts          # Public API client functions
    ├── cms-mappers.ts         # API → component type mappers
    ├── cms-types.ts           # TypeScript interfaces for CMS data
    └── cms-admin-types.ts     # Admin-specific TypeScript types
```

## API Conventions

### URL Structure
```
/api/v1/public/[resource]   — Public read-only endpoints (no auth)
/api/v1/admin/[resource]   — Admin-only endpoints (Sanctum auth)
```

### File Naming (Backend)
- Controllers: `[Name]Controller.php` — `PostController`, `MediaFileController`
- Form Requests: `[Action][Name]Request.php` — `StorePostRequest`, `BulkRenameRequest`
- API Resources: `[Name]Resource.php` — `PostResource`, `PageResource`
- Policies: `[Model]Policy.php` — `MediaFilePolicy`, `CollectionPolicy`
- Migrations: `YYYY_MM_DD_HHMMSS_descriptive_name.php`
- Tests: `[Name]Test.php` — mirrors controller path

## Testing Patterns

### Backend (PHPUnit 11)
```
tests/Feature/Api/V1/Admin/[Resource]Test.php  # Per-resource API tests
tests/Feature/[Name]Test.php                   # Integration/workflow tests
tests/Unit/[Name]Test.php                    # Unit tests
```
- Use `RefreshDatabase` trait for isolated tests
- Use `actingAs()` for authenticated tests

### Frontend (Vitest + jsdom)
- Tests co-located with source: `Component.tsx` → `Component.test.tsx`
- CMS mappers tested: `cms-mappers.test.ts`

## Workflow Patterns

### Adding a New Feature (backend)
1. Create migration: `php artisan make:migration YYYY_MM_DD_description`
2. Create Model: `app/Models/[Name].php`
3. Create Policy: `app/Policies/[Name]Policy.php` + register in `AuthServiceProvider`
4. Create Form Requests: `Store[Name]Request`, `Update[Name]Request`
5. Create Controller: `app/Http/Controllers/Api/V1/Admin/[Name]Controller.php`
6. Add routes to `routes/api.php`
7. Create test: `tests/Feature/Api/V1/Admin/[Name]Test.php`
8. Register resource in Filament if admin UI needed

### Adding a New Feature (frontend)
1. Add TypeScript types: `lib/cms-types.ts` or `lib/cms-admin-types.ts`
2. Add API client: `lib/cms-admin-client.ts` or `lib/cms-client.ts`
3. Add mappers: `lib/cms-mappers.ts` if API → component mapping needed
4. Create components in `components/cms/` (kebab-case.tsx)
5. Create pages in `app/(cms)/dashboard/[resource]/`
6. Add tests co-located with components

### Phase-Based Development
- Plans in: `docs/superpowers/plans/` and `docs/superpowers/specs/`
- Daily logs in: `Daily/YYYY-MM-DD.md`
- Session logs in: `.remember/logs/`

## Key Patterns to Follow

- Use Form Request validation before Controller logic
- Always register Policies in `AuthServiceProvider`
- Use API Resources to transform models → JSON responses
- Frontend: shared `lib/cms-types.ts` for all CMS data shapes
- Migrations: descriptive names, run `php artisan migrate:fresh --seed` for dev resets
- Soft deletes + usage tracking for media files
- Admin routes under `/api/v1/admin/`, public under `/api/v1/public/`
- TypeScript: avoid `any`, use strict interfaces from `cms-types.ts`
