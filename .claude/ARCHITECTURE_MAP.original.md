# Architecture Map

**File locations and project structure**

---

## Directory Structure

```
web-cms/
├── app/
│   ├── Http/
│   │   ├── Controllers/Api/V1/Public/   # 13 read-only public endpoints
│   │   └── Controllers/Api/V1/Admin/    # Sanctum-protected admin CRUD
│   ├── Models/                           # Eloquent models
│   └── Policies/                         # Authorization policies
├── database/
│   ├── migrations/                      # One file per table
│   ├── factories/
│   └── seeders/
├── routes/
│   ├── api.php                           # Public + Admin API routes
│   └── web.php                           # Filament admin (Breeze?)
├── frontend/  OR  src/   OR  app/ (Next.js)
│   ├── app/
│   │   ├── (cms)/                        # Auth-protected CMS routes
│   │   └── page.tsx                      # Public homepage
│   ├── components/cms/                   # CMS admin UI components
│   ├── lib/
│   │   ├── cms-client.ts                 # Public API client
│   │   ├── cms-admin-client.ts           # Sanctum auth client
│   │   └── cms-admin-types.ts            # Admin API TypeScript types
│   ├── contexts/auth-context.tsx         # Auth provider + login/logout
│   └── hooks/use-auth.ts                 # useAuth convenience hook
└── tests/                                # Laravel Dusk / Pest / PHPUnit
```

## Key File Locations

- **Laravel Config**: `.env`, `config/app.php`, `config/sanctum.php`
- **Admin API Client**: `src/lib/cms-admin-client.ts`
- **Auth Context**: `src/contexts/auth-context.tsx`
- **Public API Client**: `src/lib/cms-client.ts`
- **Migrations**: `database/migrations/`
- **Routes**: `routes/api.php`
- **Models**: `app/Models/`

## API Routes

**Public** (no auth):
- `GET /api/v1/public/posts`
- `GET /api/v1/public/posts/{slug}`
- `GET /api/v1/public/pages`
- `GET /api/v1/public/galleries`
- `GET /api/v1/public/menus`
- `GET /api/v1/public/applications`
- `GET /api/v1/public/surveys`
- `GET /api/v1/public/statistics`

**Admin** (Sanctum + role guard):
- CRUD on: posts, pages, galleries, menus, applications, surveys, statistics
- User management (admin_it only)
- Audit log access (admin_it only)
- Settings management (admin_it only)

## Common Patterns

### Admin API call (authenticated)
```typescript
// 1. CSRF handshake
await fetch('/sanctum/csrf-cookie', { credentials: 'include' })

// 2. Authenticated request
fetch('/api/v1/admin/posts', {
  credentials: 'include',
  headers: { 'X-CSRF-TOKEN': getCookie('_csrf') }
})
```

### Route Model Binding (Gallery)
```php
Route::put('/{gallery}', [GalleryController::class, 'update'])
    ->parameter('gallery', 'gallery_item');
```

---

**Last Updated**: 2026-04-25