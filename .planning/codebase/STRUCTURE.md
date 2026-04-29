# Structure

## Backend Directory Layout

```
backend/
├── app/
│   ├── Actions/                    # Action classes (Laravel 12)
│   ├── Console/Commands/           # Artisan commands
│   │       ├── visitors:rollup
│   │       ├── posts:publish-scheduled
│   │       ├── visitors:purge
│   │       ├── integrations:sync-rss
│   │       ├── integrations:sync-sipp
│   │       ├── integrations:sync-youtube
│   │       ├── database:backup
│   │       └── posts:cleanup-temp
│   ├── Exceptions/
│   ├── Filament/                  # Filament v4 admin resources
│   │   ├── Pages/
│   │   ├── Resources/
│   │   │   ├── Applications/
│   │   │   ├── AuditLogs/
│   │   │   ├── CaseStatistics/
│   │   │   ├── GalleryItems/
│   │   │   ├── MediaFiles/
│   │   │   ├── Menus/
│   │   │   ├── Pages/
│   │   │   ├── Posts/
│   │   │   ├── RssItems/
│   │   │   ├── ScanFindings/
│   │   │   ├── SippSchedules/
│   │   │   ├── SurveyQuestions/
│   │   │   ├── Users/
│   │   │   └── YoutubeItems/
│   │   └── Widgets/
│   ├── Http/
│   │   ├── Controllers/Api/V1/
│   │   │   ├── Admin/           # Admin CRUD controllers
│   │   │   │   ├── AdminController.php (base)
│   │   │   │   ├── CollectionController.php
│   │   │   │   ├── MediaFileController.php
│   │   │   │   ├── MenuController.php
│   │   │   │   ├── PostController.php
│   │   │   │   ├── GalleryController.php
│   │   │   │   ├── ApplicationController.php
│   │   │   │   ├── SurveyController.php
│   │   │   │   ├── CaseStatisticController.php
│   │   │   │   ├── UserController.php
│   │   │   │   ├── AuditLogController.php
│   │   │   │   ├── SettingController.php
│   │   │   │   ├── DashboardController.php
│   │   │   │   ├── AdminSippScheduleController.php
│   │   │   │   └── AdminRssController.php
│   │   │   ├── Auth/            # Auth controllers
│   │   │   │   ├── LoginController.php
│   │   │   │   ├── LogoutController.php
│   │   │   │   └── MeController.php
│   │   │   └── Public/          # Public read controllers
│   │   │       ├── PostController.php
│   │   │       ├── PageController.php
│   │   │       ├── GalleryController.php
│   │   │       ├── ApplicationController.php
│   │   │       ├── SurveyController.php
│   │   │       ├── CaseStatisticController.php
│   │   │       ├── HomepageController.php
│   │   │       ├── NavigationController.php
│   │   │       ├── SearchController.php
│   │   │       ├── RssController.php
│   │   │       ├── JadwalSidangController.php
│   │   │       ├── VisitorController.php
│   │   │       ├── PreviewPostController.php
│   │   │       └── PreviewPageController.php
│   │   ├── Middleware/
│   │   │   └── RequireAdminRole.php  # Role-based guard
│   │   ├── Requests/Api/V1/    # Form request validators
│   │   │   ├── Admin/
│   │   │   ├── Auth/
│   │   │   └── Public/
│   │   └── Resources/Api/V1/Admin/  # API Resource transformers
│   │       ├── PostResource.php
│   │       ├── GalleryItemResource.php
│   │       ├── MediaFileResource.php
│   │       └── ...
│   ├── Models/                  # 22 Eloquent models
│   ├── Observers/               # Model event observers
│   ├── Policies/                # Authorization policies
│   ├── Providers/
│   │   └── Filament/            # Filament service provider
│   ├── Services/
│   │   ├── PostMediaCleanupService.php
│   │   └── Scan/                # Security/quality scan services
│   └── Support/
│       ├── AdminAccess.php
│       ├── AuditLogger.php
│       ├── HomepagePayload.php
│       ├── Imports/WordPressImporter.php
│       └── Integrations/         # SIPP, RSS, YouTube sync
├── bootstrap/app.php           # App bootstrap (Laravel 12 style)
├── config/
│   ├── sanctum.php             # Sanctum SPA config
│   ├── cors.php                # CORS settings
│   ├── auth.php                # Guards and providers
│   └── ...
├── database/
│   ├── migrations/             # All migrations
│   ├── factories/             # Model factories
│   └── seeders/               # Database seeders
├── routes/
│   ├── api.php                # All API routes
│   ├── web.php                # Web routes (Filament, etc.)
│   └── console.php            # Scheduled commands
├── storage/app/private/        # Private file storage
├── storage/app/public/        # Public file storage (media)
└── tests/
    ├── Feature/Api/           # API feature tests
    └── Unit/
```

## Frontend Directory Layout

```
frontend/src/
├── app/
│   ├── layout.tsx             # Root layout (Next.js App Router)
│   ├── (public)/             # Public pages route group
│   │   ├── layout.tsx        # Public layout (header/footer)
│   │   ├── page.tsx          # Homepage
│   │   ├── aplikasi/
│   │   ├── artikel/
│   │   ├── berita/
│   │   ├── galeri/
│   │   ├── halaman/
│   │   ├── hubungi-kami/
│   │   ├── jadwal-sidang/
│   │   ├── kebijakan-privasi/
│   │   ├── kegiatan/
│   │   ├── lelang/
│   │   ├── liputan/
│   │   ├── maklumat-pelayanan/
│   │   ├── pencarian/
│   │   ├── pengumuman/
│   │   ├── prestasi/
│   │   ├── preview/
│   │   ├── relaas/
│   │   ├── statistik-perkara/
│   │   ├── survei/
│   │   └── ucapan/
│   ├── cms/                  # CMS/admin route group
│   │   ├── layout.tsx       # CMS shell layout
│   │   ├── login/
│   │   └── dashboard/
│   └── api/visitors/route.ts  # Server-side visitor API proxy
├── components/
│   ├── ui/                   # shadcn/ui components
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dialog.tsx
│   │   ├── dropdown-menu.tsx
│   │   └── ...
│   └── cms/                  # CMS-specific React components
├── lib/
│   ├── cms-client.ts         # Public API fetcher
│   ├── cms-admin-client.ts   # Admin API fetcher (session auth)
│   ├── cms-types.ts          # Shared TypeScript types
│   ├── cms-mappers.ts       # API -> TypeScript mapping
│   ├── utils.ts              # General utilities
│   ├── sanitize-html.ts       # HTML sanitization
│   ├── file-utils.ts          # File handling utilities
│   └── scan/                 # Build-time quality checks
│       ├── api-health-checker.ts
│       ├── bundle-analyzer.ts
│       └── security-scanner.ts
├── hooks/                    # Custom React hooks
└── types/                    # Additional type declarations
```

## Key Entry Points

### Backend

| File | Purpose |
|------|---------|
| `bootstrap/app.php` | Registers middleware aliases, schedule, exception handling |
| `routes/api.php` | All API route definitions (v1/auth, v1/admin, v1/public) |
| `app/Http/Middleware/RequireAdminRole.php` | Role-based admin guard |
| `config/sanctum.php` | Stateful SPA domains, token config |
| `config/cors.php` | CORS allowed origins and credentials |

### Frontend

| File | Purpose |
|------|---------|
| `src/app/layout.tsx` | Root layout (providers, global styles) |
| `src/app/(public)/layout.tsx` | Public site layout (header/footer) |
| `src/app/cms/layout.tsx` | CMS admin shell layout |
| `src/lib/cms-client.ts` | Public API fetch client |
| `src/lib/cms-admin-client.ts` | Admin API fetch client |
| `src/lib/cms-types.ts` | Shared types |

## Database Migrations

All migrations in `backend/database/migrations/` with timestamp prefixes (e.g., `2026_03_13_015942_`). Core tables:

- `users` — admin users (id, nip, password, name, role, last_login_at)
- `posts` — content entries (articles, berita, pengumuman, etc.) with polymorphic category
- `post_media` — attachments (belongsTo Post)
- `media_files` — centralized media library (soft deletes, trash)
- `menus` — navigation menu items (nested set or parent_id tree)
- `gallery_items` — gallery entries
- `applications` — public service applications
- `surveys` — survey questions
- `case_statistics` — SIDANG case statistics
- `settings` — key-value site settings
- `audit_logs` — admin action audit trail
- `visitor_events` — raw visitor tracking events
- `visitor_stats` — aggregated visitor statistics
- `collections` — media collections (grouping)
- `sipp_schedules` — SIDANG schedule sync
- `rss_items` — RSS feed entries
- `youtube_items` — YouTube channel entries
- `import_runs` / `import_mappings` — WordPress import tracking
- `scan_results` / `scan_findings` — security/quality scan results
- `integration_runs` — sync job history

## Route File Summary

### Backend `routes/api.php`

Three route groups:

**`/api/v1/auth`** (stateful, web + throttle):
- `POST /login` — NIP + password login, issues session
- `POST /logout` — destroys session
- `GET /user` — returns current user

**`/api/v1/admin`** (Sanctum session + admin.role):
- Dashboard: `GET /dashboard/stats`
- Posts: full CRUD + media upload/batch/inline/delete/update + preview + temp-draft
- Gallery: CRUD + batch
- Menus: CRUD + reorder
- Applications: CRUD
- Surveys: CRUD
- Case Statistics: CRUD + sync
- Users: CRUD (admin_it only)
- Audit Logs: read-only
- Settings: read/write (admin_it only)
- SIPP Schedules: index/status/sync
- Collections: CRUD + media management (admin_it only)
- Media Files: full CRUD + trash/restore/bulk ops + stats (admin_it for delete)
- RSS Feeds: index/status/sync

**`/api/v1/public`** (throttle + cache.headers):
- Navigation, homepage, posts, pages, applications, gallery, case-statistics, surveys, search, SIDANG schedules, RSS, previews, visitor tracking

### Frontend Route Groups

`(public)/` — 20+ public content pages. Each is a Next.js App Router page component consuming the public API via server components or `cms-client.ts`.

`cms/` — CMS admin interface. Login page + authenticated dashboard. Uses `cms-admin-client.ts` for all data operations.