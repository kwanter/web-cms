# Architecture

## System Overview

Two independent applications: a Laravel 12 REST API backend and a Next.js 16 frontend SPA. The backend serves both the public API and the Filament admin panel. The frontend consumes the public read-only API for public pages, and the admin API for CMS functionality.

```
Browser
  |
  +---> Next.js Frontend (http://localhost:3000)
  |       |-- / (public pages) ---> reads --> Laravel Public API
  |       |-- /cms/* (admin UI)  ---> reads/writes --> Laravel Admin API
  |
  +---> Filament Admin Panel (http://localhost:8000/admin)
          (direct database access via Eloquent)
```

## Backend / Frontend Communication

All API communication uses HTTP JSON. The frontend is a separate origin (port 3000) from the backend (port 8000).

### Public API (`/api/v1/public/*`)

Unauthenticated. Rate-limited via `throttle:api`. Returns cached headers via `cache.headers` middleware.

Content types: posts, pages, gallery, applications, surveys, case statistics, navigation menus, homepage payload, search, RSS, visitor tracking, SIDANG schedules.

### Admin API (`/api/v1/admin/*`)

Requires Sanctum session auth + role guard. Routes under `api/v1/admin/`.

### Auth API (`/api/v1/auth/*`)

Stateful Sanctum SPA auth. Routes under `api/v1/auth/`: login, logout, user profile.

### Base URLs

- Backend API: `http://localhost:8000/api`
- Frontend: `http://localhost:3000`

## Request Lifecycle

### Admin API request (authenticated write):

```
Browser (Next.js CMS)
  |
  [1] POST /api/v1/auth/login  (session cookie flow)
       --> web middleware (sessions, CSRF)
       --> Auth::guard('web')->attempt(nip, password)
       --> Laravel validates + creates session
       <-- session cookie set
       <-- { user: { id, nip, name, role }, message }
  |
  [2] POST /api/v1/admin/posts  (CRUD operation)
       --> web middleware (sessions)
       --> auth:sanctum middleware (validates session cookie)
       --> admin.role middleware (validates role against allowed roles)
       --> Controller (validates request, calls service/model)
       --> Database (Eloquent ORM)
       <-- ApiResource transform
       <-- JSON response
```

### Public API request:

```
Browser (public page)
  |
  GET /api/v1/public/posts
       --> throttle:api (rate limit)
       --> cache.headers (cache-control headers)
       --> Controller (loads data via Eloquent)
       --> Database
       <-- JSON response (possibly cached)
```

## Auth Architecture

### Sanctum SPA Flow (Stateful)

Uses Laravel's session-based authentication, not bearer tokens.

1. CSRF cookie: Browser GETs `/sanctum/csrf-cookie` to establish CSRF token
2. Login: Browser POSTs `/api/v1/auth/login` with NIP + password. Session cookie issued.
3. Authenticated requests: Browser sends session cookie automatically. Sanctum validates session.
4. Logout: Browser POSTs `/api/v1/auth/logout`. Session invalidated.

Sanctum config (`config/sanctum.php`):
- `stateful`: `localhost,localhost:3000,127.0.0.1,127.0.0.1:8000,::1` (frontend origin)
- `guard`: `web`
- `expiration`: `null` (sessions, not tokens)
- `middleware`: AuthenticateSession, EncryptCookies, ValidateCsrfToken

### CORS

Config in `config/cors.php`:
- Paths: `api/*` and `sanctum/csrf-cookie`
- Allowed origin: `FRONTEND_URL` env var (default `http://localhost:3000`)
- `supports_credentials: true`

### Role-Based Access

`RequireAdminRole` middleware (`app/Http/Middleware/RequireAdminRole.php`):
- Checks `$request->user()` has a `role` attribute
- Default allowed roles: `['admin_it', 'staff_humas']`
- Specific routes tighten to single role (e.g., users CRUD, settings: `admin_it` only)
- Returns 401 if unauthenticated, 403 if wrong role

Role hierarchy:
- `admin_it`: full access (users, settings, collections, media delete, bulk ops)
- `staff_humas`: posts, gallery, menus, applications, surveys, media upload

## Key Architectural Patterns

### API Versioning

All routes prefixed with `v1/`. Routes defined in `routes/api.php`.

### Request / Response Shape

- **Request validation**: `App\Http\Requests\Api\V1\{Area}\{Action}Request` classes
- **Response transform**: `App\Http\Resources\Api\V1\Admin\{Resource}` for admin API
- **Response envelope**: Laravel JSON responses (no custom envelope). Errors use `message` field.

### Directory Structure (Backend)

Controllers grouped by API version and area:
```
app/Http/Controllers/Api/V1/
  Admin/       # Admin CRUD (posts, gallery, menus, media, etc.)
  Auth/        # login, logout, me
  Public/      # Public read endpoints
```

### Frontend API Clients

Two clients in `frontend/src/lib/`:
- `cms-client.ts`: public API fetcher (unauthenticated)
- `cms-admin-client.ts`: admin API fetcher (session cookie auth)
- `cms-mappers.ts`: maps API responses to frontend types
- `cms-types.ts`: shared TypeScript type definitions

### Eloquent Models

22 models under `app/Models/`: Post, User, MediaFile, Menu, GalleryItem, Application, Survey, PostMedia, Setting, AuditLog, VisitorEvent, VisitorStat, Collection, CaseStatistic, SippSchedule, RssItem, YoutubeItem, ImportRun, ImportMapping, ScanResult, ScanFinding, IntegrationRun.

Models emit events via `app/Observers/` for side effects (audit logging, media cleanup, cache busting).

### Service Layer

Business logic in `app/Services/` and `app/Support/`:
- `PostMediaCleanupService`: orphaned media cleanup
- `Scan/`: security audit, dependency audit, DB health, report generation
- `Support/AdminAccess.php`: role-based permission helpers
- `Support/AuditLogger.php`: structured audit trail
- `Support/HomepagePayload.php`: assembles homepage data
- `Support/Integrations/`: RSS, SIPP, YouTube sync services
- `Support/Imports/WordPressImporter.php`: WP content import

### Filament Admin Panel

Full CRUD resources at `app/Filament/Resources/`:
- Applications, AuditLogs, CaseStatistics, GalleryItems, Menus, Pages, Posts, RssItems, ScanFindings, SippSchedules, SurveyQuestions, Users, YoutubeItems, MediaFiles
- Each resource uses separate schema files: `Schemas/` (forms) and `Tables/` (lists)
- Pages: `List`, `Create`, `Edit` per resource
- Located under `/admin` path

### Scheduled Tasks

Defined in `bootstrap/app.php`:
- Hourly: `visitors:rollup`, `integrations:sync-rss`
- Every 30 min: `integrations:sync-sipp`
- Every 6 hours: `integrations:sync-youtube`
- Daily at 03:00: `visitors:purge`
- Daily at 01:30: `database:backup`
- Every 5 min: `posts:cleanup-temp`
- Every minute: `posts:publish-scheduled`