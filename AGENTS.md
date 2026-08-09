# Repository Guidelines

## Repository Overview

This is a **headless CMS** built for Pengadilan Negeri Tanah Grogot (District Court of Tanah Grogot). The system provides public-facing content delivery and a comprehensive admin interface for content management.

### Stack Summary
- **Backend**: Laravel 12 with Filament admin panel
- **Frontend**: Next.js 16 with React 19 and shadcn/ui
- **Database**: MySQL (production) / SQLite (local testing)
- **Authentication**: Laravel Sanctum (API tokens)
- **Styling**: Tailwind CSS
- **Rich Text**: TipTap editor

---

## Architecture & Data Flow

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Frontend (Next.js)                       │
│  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────┐  │
│  │   Public Site   │    │   CMS Dashboard │    │ Admin Panel │  │
│  │   (berita,      │    │   (content      │    │  (Filament) │  │
│  │    galeri)      │    │    management)  │    │             │  │
│  └────────┬────────┘    └────────┬────────┘    └──────┬──────┘  │
│           │                      │                     │         │
│           └──────────────────────┼─────────────────────┘         │
│                                  │                                │
│                          API Communication                        │
│                    (REST /api/v1/* endpoints)                   │
└──────────────────────────────────┬───────────────────────────────┘
                                   │
┌──────────────────────────────────┴───────────────────────────────┐
│                        Backend (Laravel 12)                      │
│  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────┐  │
│  │  API Controllers│    │  Filament       │    │  Models &   │  │
│  │  (Public/Admin) │    │  Resources      │    │  Services   │  │
│  └─────────────────┘    └─────────────────┘    └─────────────┘  │
│  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────┐  │
│  │  Sanctum Auth   │    │  Eloquent ORM   │    │  MySQL DB   │  │
│  └─────────────────┘    └─────────────────┘    └─────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### API Structure

- **Public API**: `/api/v1/public/*` — Unauthenticated endpoints for public content
- **Admin API**: `/api/v1/admin/*` — Sanctum-protected endpoints for CMS operations
- **Auth API**: `/api/v1/auth/*` — Authentication endpoints (login, logout, token management)

---

## Key Directories

### Backend Structure

| Directory | Purpose |
|-----------|---------|
| `backend/app/Http/Controllers/Api/V1/` | API v1 controllers (Public, Admin, Auth namespaces) |
| `backend/app/Filament/Resources/` | Filament admin panel resources |
| `backend/app/Models/` | Eloquent models (Post, User, MediaFile, GalleryItem, etc.) |
| `backend/app/Services/` | Business logic layer for media, scanning, integrations |
| `backend/app/Support/` | Admin helpers, audit logging, homepage payload |
| `backend/database/migrations/` | Database schema migrations |
| `backend/database/factories/` | Model factories for testing |
| `backend/routes/api.php` | API route definitions |

### Frontend Structure

| Directory | Purpose |
|-----------|---------|
| `frontend/src/app/(public)/` | Public-facing Next.js routes |
| `frontend/src/app/cms/` | CMS dashboard routes |
| `frontend/src/components/` | React components (public chrome, CMS editors, UI) |
| `frontend/src/lib/` | CMS client, mappers, utilities |
| `frontend/src/contexts/` | React contexts (AuthContext) |
| `frontend/src/types/` | TypeScript interfaces mirroring Laravel models |

### Operational Structure

| Directory | Purpose |
|-----------|---------|
| `ops/scripts/` | Production operation scripts (DB health, secrets, config) |
| `ops/DEPLOYMENT.md` | Deployment runbook |
| `.github/workflows/` | CI/CD pipelines |

---

## Development Commands

### Backend Commands

```bash
# Navigate to backend
cd backend

# Install dependencies
composer install

# Setup environment
cp .env.example .env
php artisan key:generate

# Run migrations
php artisan migrate

# Start development server
php artisan serve

# Run tests
composer test              # Via composer script
php artisan test          # Laravel's test runner (memory + PUBLIC_DISK_ROOT overrides in phpunit.xml)
phpunit                   # Direct PHPUnit

# NOTE: dev/test runs must not use the production .env (see docs/audit-2026-08-09 AUD-01).
# Use APP_ENV=local, DB_CONNECTION=sqlite, UPDATER_ENABLED=false, local FRONTEND_URL/SESSION_DOMAIN.

# Linting & Analysis
./vendor/bin/pint          # Code style (Laravel Pint)
./vendor/bin/phpstan analyse

# Database operations
php artisan db:seed       # Seed database
php artisan db:wipe       # Drop all tables
php artisan migrate:fresh # Fresh migration

# Clear caches
php artisan cache:clear
php artisan config:clear
php artisan route:clear
```

### Frontend Commands

```bash
# Navigate to frontend
cd frontend

# Install dependencies
bun install

# Start development server
bun run dev

# Build for production
bun run build

# Start production server
bun run start

# Linting
bun run lint
bun run lint:fix

# Testing
bun run test              # Run tests
bun run test:watch        # Watch mode
bun run test:coverage     # With coverage

# Type checking
bun run typecheck
```

### Full Stack Development

```bash
# Terminal 1: Backend
cd backend && php artisan serve

# Terminal 2: Frontend
cd frontend && bun run dev

# Access points:
# - Frontend: http://localhost:3000
# - Backend API: http://localhost:8000/api
# - Filament Admin: http://localhost:8000/admin
```

---

## Code Conventions & Patterns

### PHP/Laravel Conventions

#### Naming
- **Models**: Singular, PascalCase (`User`, `MediaFile`, `GalleryItem`)
- **Controllers**: Plural, PascalCase (`PostsController`, `AuthController`)
- **Tables**: Plural, snake_case (`users`, `media_files`, `gallery_items`)
- **Methods**: camelCase (`getActivePosts`, `syncGallery`)
- **Constants**: SCREAMING_SNAKE_CASE

#### File Organization
```php
// Controllers follow this structure
namespace App\Http\Controllers\Api\V1;

class PostsController extends Controller
{
    public function index() {}   // GET /posts
    public function store() {}  // POST /posts
    public function show() {}    // GET /posts/{id}
    public function update() {}  // PUT /posts/{id}
    public function destroy() {}  // DELETE /posts/{id}
}
```

#### Service Layer Pattern
```php
// Use Services for business logic
namespace App\Services;

class MediaService
{
    public function upload(UploadedFile $file, array $metadata): MediaFile
    {
        // Business logic here
    }
}
```

#### API Response Format
```php
// Use the Support/ApiResponse helpers
return response()->json([
    'data' => $resource,
    'message' => 'Operation successful',
]);
```

### TypeScript/Next.js Conventions

#### Naming
- **Components**: PascalCase (`PostCard`, `GalleryGrid`)
- **Hooks**: camelCase with `use` prefix (`useAuth`, `usePosts`)
- **Types/Interfaces**: PascalCase (`Post`, `User`, `MediaFile`)
- **Files**: kebab-case (`post-card.tsx`, `auth-context.tsx`)

#### Component Structure
```typescript
// Components follow this pattern
import { cn } from '@/lib/utils'

interface Props {
  className?: string
  title: string
}

export function ComponentName({ className, title }: Props) {
  return (
    <div className={cn('base-classes', className)}>
      {title}
    </div>
  )
}
```

#### API Client Pattern
```typescript
// Use the CMS client library
import { cmsClient } from '@/lib/cms-client'

// Fetching data
const posts = await cmsClient.posts.list({ category: 'news' })

// Mutations
await cmsClient.posts.create({ title: 'New Post', content: '...' })
```

---

## Key Files & Entry Points

### Backend Entry Points

| File | Purpose |
|------|---------|
| `backend/artisan` | Laravel CLI entry point |
| `backend/bootstrap/app.php` | Application bootstrap |
| `backend/routes/api.php` | API route definitions |
| `backend/routes/web.php` | Web routes (admin panel) |
| `backend/app/Providers/AppServiceProvider.php` | Service registration |

### Frontend Entry Points

| File | Purpose |
|------|---------|
| `frontend/src/app/layout.tsx` | Root layout |
| `frontend/src/app/page.tsx` | Homepage |
| `frontend/src/lib/cms-client.ts` | API client initialization |
| `frontend/src/lib/cms-types.ts` | Shared TypeScript types |

### Configuration Files

| File | Purpose |
|------|---------|
| `backend/.env.example` | Backend environment template |
| `backend/phpunit.xml` | PHPUnit configuration |
| `frontend/vite.config.ts` | Vite build configuration |
| `frontend/vitest.config.ts` | Vitest testing configuration |
| `frontend/tsconfig.json` | TypeScript configuration |
| `frontend/components.json` | shadcn/ui configuration |

---

## Runtime & Tooling Preferences

### Required Tools

| Tool | Version | Purpose |
|------|---------|---------|
| **PHP** | 8.2+ | Laravel backend |
| **Composer** | 2.x | PHP dependency management |
| **Node.js** | 20.x+ | Frontend build |
| **Bun** | 1.3+ | Frontend dependencies/scripts |
| **MySQL** | 8.x | Production database |
| **SQLite** | 3.x | Local testing database |

### Package Managers

- **Backend**: Composer (PHP dependencies)
- **Frontend**: Bun (Node dependencies/scripts)

### Database Configuration

- **Development**: SQLite (configured in `phpunit.xml`)
- **Production**: MySQL 8.x
- **Connection settings**: See `backend/.env.example`

---

## Testing & QA

### Backend Testing

**Framework**: PHPUnit with Laravel's testing infrastructure

```bash
# Run all tests
cd backend && php artisan test

# Run specific test suite
php artisan test --testsuite=Unit
php artisan test --testsuite=Feature

# Run specific test
php artisan test --filter=PostTest

# With coverage
./vendor/bin/pest --coverage
```

**Test Structure**:
- `tests/Unit/` — Individual component tests
- `tests/Feature/` — Integration/API tests

**Test Database**: SQLite in-memory (configured in `phpunit.xml`)

### Frontend Testing

**Framework**: Vitest with React Testing Library

```bash
# Run all tests
cd frontend && bun run test

# Watch mode
bun run test:watch

# With coverage
bun run test:coverage
```

**Test Structure**:
- Tests co-located with components (`*.test.ts` / `*.test.tsx`)
- Test utilities in `frontend/src/test-utils/`
- Mock configurations in `frontend/vitest.setup.tsx`

### CI/CD Testing

See `.github/workflows/ci.yml` for automated testing:
- Backend tests run with PHPUnit
- Frontend tests run with Vitest
- Additional linting (Pint, ESLint) and security audits (PHPStan)

---

## Database Models

### Core Entities

| Model | Description |
|-------|-------------|
| `User` | System users with roles |
| `Post` | News/articles content |
| `Category` | Content categorization |
| `Tag` | Content tagging |
| `MediaFile` | Uploaded media files |
| `GalleryItem` | Gallery images |
| `Application` | Court applications |
| `Survey` | Survey responses |
| `CaseStatistic` | Case statistics |
| `Menu` | Navigation menus |
| `Setting` | Site settings |

### Relationships

```php
// Post relationships
$post->category()     // BelongsTo
$post->tags()         // BelongsToMany
$post->mediaFiles()   // HasMany

// User relationships  
$user->posts()        // HasMany
$user->mediaFiles()   // HasMany
```

---

## Authentication & Authorization

### API Authentication (Sanctum)

```typescript
// Client side - include token in requests
const response = await fetch('/api/v1/admin/posts', {
  headers: {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/json',
  }
})
```

### Admin Access

- All `/api/v1/admin/*` routes require Sanctum authentication
- Filament admin panel at `/admin`
- Use `App\Support\AdminAccess` helper for role checking

### Public Access

- `/api/v1/public/*` endpoints are publicly accessible
- No authentication required
- Rate limiting applies

---

## Environment Configuration

### Backend (.env)

```env
APP_NAME="PN Tanah Grogot CMS"
APP_ENV=local
APP_KEY=
APP_DEBUG=true
APP_URL=http://localhost

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=web_cms
DB_USERNAME=root
DB_PASSWORD=

CACHE_DRIVER=file
QUEUE_CONNECTION=sync
SESSION_DRIVER=file
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Common Development Tasks

### Creating a New Model

```bash
# Generate model and migration
php artisan make:model Article -m

# Generate with controller, factory, seeder
php artisan make:model Article -mcrf
```

### Creating a New API Endpoint

1. Add route in `routes/api.php`
2. Create controller in `app/Http/Controllers/Api/V1/`
3. Return JSON response
4. Add tests in `tests/Feature/Api/V1/`

### Adding a CMS Component (shadcn/ui)

```bash
cd frontend
bunx shadcn@latest add button card
```

### Creating a Migration

```bash
php artisan make:migration create_articles_table
php artisan migrate
```

---

## Troubleshooting

### Common Issues

**Backend won't start**:
```bash
php artisan key:generate
php artisan cache:clear
composer dump-autoload
```

**Frontend build fails**:
```bash
rm -rf node_modules
rm bun.lock
bun install
```

**Database issues**:
```bash
php artisan migrate:fresh --seed
```

**Tests failing**:
```bash
# Clear caches
php artisan config:clear
php artisan cache:clear

# Check .env.testing exists
```

---

## Additional Resources

- [Backend README](backend/README.md) — Backend-specific development guide
- [Frontend README](frontend/README.md) — Frontend-specific development guide
- [Deployment Guide](ops/DEPLOYMENT.md) — Production deployment runbook
- [CLAUDE.md](CLAUDE.md) — Project-specific Claude Code guide (MCP workflows)
- [CONTRIBUTING.md](CONTRIBUTING.md) — Contribution guidelines

<!-- INSFORGE:START -->
## InsForge backend

This project uses [InsForge](https://insforge.dev): an all-in-one, open-source Postgres-based backend (BaaS) that gives this app a database, authentication, file storage, edge functions, realtime, an AI model gateway, and payments through one platform.

- **Project:** **web-cms** (API base `https://s92szzd3.ap-southeast.insforge.app`)
- **Skills:** these InsForge skills are installed for supported coding agents. Reach for them before implementing any InsForge feature instead of guessing the API:
  - `insforge`: app code with the `@insforge/sdk` client (database CRUD, auth, storage, edge functions, realtime, AI, email, and Stripe payments).
  - `insforge-cli`: backend and infrastructure via the `insforge` CLI (projects, SQL, migrations, RLS policies, storage buckets, functions, secrets, payment setup, schedules, deploys).
  - `insforge-debug`: diagnosing failures (SDK/HTTP errors, RLS denials, auth and OAuth issues) and running security or performance audits.
  - `insforge-integrations`: wiring external auth providers (Clerk, Auth0, WorkOS, Better Auth, etc.) for JWT-based RLS, or the OKX x402 payment facilitator.
  - `find-skills`: discovering additional skills on demand.
- **Credentials:** app code reads keys from `.env.local`; the CLI reads `.insforge/project.json`. Never hardcode or commit keys.

Key patterns:

- Database inserts take an array: `insert([{ ... }])`.
- Reference users with `auth.users(id)`; use `auth.uid()` in RLS policies.
- For storage uploads, persist both the returned `url` and `key`.
<!-- INSFORGE:END -->
