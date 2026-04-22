# CMS Frontend — Phase 0 Findings

## Backend Stack
- **Framework:** Laravel 12, PHP 8.2
- **Admin Panel:** Filament v4 at `/admin`
- **Auth:** Session-based, NIP login (not email), 2 roles
- **API:** 13 public endpoints at `/api/v1/public`, throttled, cached
- **No API auth:** No Sanctum, no tokens, no API guard
- **Database:** SQLite (local), MySQL (production)

## User Model
- Fields: `id`, `nip` (unique), `name`, `role` (enum), `password`, `last_login_at`, `remember_token`, `timestamps`
- Role enum: `admin_it`, `staff_humas`
- Relationships: `posts()`, `auditLogs()`
- Methods: `isAdminIt()`, `canAccessPanel()`
- Password reset uses `nip` column (not email)

## Filament Resources (9 + 1)
1. PostResource — posts (type_category: berita/pengumuman/prestasi/maklumat/lelang/relaas)
2. PageResource — pages (Post model with post_type='page')
3. GalleryItemResource — gallery items
4. ApplicationResource — applications
5. SurveyResource — surveys
6. CaseStatisticResource — case statistics
7. MenuResource — menus (header/footer, parent-child)
8. UserResource — users (admin_it only)
9. AuditLogResource — audit logs (read-only)
10. SiteSettings — custom page (admin_it only)

## Post Model (16 fillable fields)
title, slug, excerpt, content, post_type, type_category, status, author_id, featured_image_path, featured_image_disk, video_url, sync_to_gallery, is_featured, seo_title, seo_description, published_at

## Menu Model (11 fillable fields)
parent_id, label, url, target, menu_location, link_type, route_name, linked_post_id, sort_order, is_active

## Frontend Stack
- **Framework:** Next.js 16, React 19, TypeScript
- **No UI library:** Custom components only
- **No auth:** No login, no middleware, no protected routes
- **No dashboard:** Deleted, needs to be rebuilt
- **Output:** Standalone (Docker-ready)
- **Testing:** Vitest + React Testing Library
- **Charts:** Recharts

## API Client Pattern
- Base URL: `BACKEND_API_BASE_URL` env → fallback `localhost:8000/api/v1/public`
- 60-second revalidation
- `requestJson<T>()` wrapper with error handling
- `resolveCmsAssetUrl()` for media paths

## Data Flow
1. Page (Server Component) → `cms-client.ts` fetch
2. Raw API data → `cms-mappers.ts` transforms to view models
3. View models → `public-pages.tsx` screen components
4. Screen components → compose with shared layout (`PublicChrome`)

## Permission Matrix
| Resource | admin_it | staff_humas |
|----------|----------|-------------|
| Posts/Pages/Gallery/Apps/Surveys/Stats | Full CRUD | Full CRUD |
| Menus | Full CRUD | No access |
| Users | Full CRUD | No access |
| Audit Logs | View only | View only |
| Site Settings | Edit | No access |
