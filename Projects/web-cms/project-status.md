# Web CMS Project

**Status:** Feature complete, PR open
**Branch:** `feature/cms-frontend` → `master`
**PR:** https://github.com/kwanter/web-cms/pull/1

## Quick Links
- [CMS Frontend](http://localhost:3000/cms)
- [Admin Login](http://localhost:3000/cms/login)
- [Public Site](http://localhost:3000)

## Current Sprint Summary

### Completed Features (2026-04-06/07)

1. **CMS Frontend Authentication**
   - Laravel Sanctum SPA auth
   - NIP-based login
   - Session persistence via cookies

2. **Admin CRUD API** (11 resources)
   - Dashboard, Posts, Pages, Gallery, Menu, Applications, Surveys, Statistics, Users, Audit Logs, Settings
   - 66 backend tests passing

3. **CMS Admin Screens**
   - All CRUD pages with shadcn/ui
   - Rich text editor (Tiptap)
   - Responsive dashboard layout

4. **Bug Fixes**
   - CSRF token handling for SPA
   - Preview feature now returns frontend URLs
   - Edit functionality verified

5. **New Categories**
   - Prestasi - `/prestasi`
   - Ucapan - `/ucapan`

### Architecture

```
/backend    Laravel 12 API + Filament v4
/frontend   Next.js 16 + React 19
```

### Test Status
- Backend: 66 tests ✅
- Frontend: 15 tests ✅

## Post Categories

| Value | Label | Public Route |
|-------|-------|--------------|
| berita_umum | Berita Umum | /berita |
| pengumuman | Pengumuman | /pengumuman |
| artikel | Artikel | /berita |
| liputan | Liputan | /berita |
| kegiatan | Kegiatan | /berita |
| prestasi | Prestasi | /prestasi |
| ucapan | Ucapan | /ucapan |
| maklumat | Maklumat | /maklumat-pelayanan |
| lelang | Lelang | /lelang |
| relaas | Relaas | /relaas |

## Key Patterns

### Category System
- `type_category` is free-text (not enum)
- Add categories in:
  1. `frontend/src/components/cms/post-editor.tsx` - CATEGORY_OPTIONS
  2. `frontend/src/lib/cms-mappers.ts` - categoryLabel() + categoryRoute()

### Preview URLs
Backend generates frontend preview URLs with signature:
```php
$apiSignedUrl = URL::temporarySignedRoute(...);
$parsed = parse_url($apiSignedUrl);
parse_str($parsed['query'] ?? '', $params);
$previewUrl = $frontendBase . '/preview/posts/' . $id . '?' . http_build_query($params);
```
