e# Web CMS Improvement Plan

Based on full codebase audit of the Laravel 12 + Next.js 16 headless CMS
for PN Tanah Grogot (Indonesian district court website).

---

## P0 — Security & Performance (Do First)

### 1. Backend Cache for Homepage Payload

**Problem:** `HomepagePayload::make()` executes 15+ database queries per call with zero server-side caching. Next.js ISR revalidates every 60s, so every revalidation hits the database hard.

**Files to change:**
- `backend/app/Support/HomepagePayload.php` — wrap `make()` in `Cache::remember('homepage:payload', 55, ...)`
- `backend/app/Observers/PostObserver.php` — add `Cache::forget('homepage:payload')` on post create/update/delete
- `backend/app/Observers/AuditObserver.php` — flush cache on Setting, GalleryItem, Application changes
- `backend/app/Console/Commands/SyncRssFeeds.php` — flush cache after sync
- `backend/app/Console/Commands/SyncSippSchedules.php` — flush cache after sync
- `backend/app/Console/Commands/SyncYoutubeItems.php` — flush cache after sync

**Effort:** Low

---

### 2. CSP + HSTS Security Headers in Apache

**Problem:** The Apache vhost has basic security headers but is missing `Content-Security-Policy` (stored XSS can load external scripts) and `Strict-Transport-Security` (browsers won't enforce HTTPS). Critical for a government site.

**Files to change:**
- `ops/apache/web-cms-vhost.conf.example` — add:
  ```
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
  Header always set Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://fonts.googleapis.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' https://fonts.gstatic.com; frame-src https://www.youtube.com; connect-src 'self'"
  ```

**Effort:** Low

---

### 3. XSS Sanitization for CMS HTML Content

**Problem:** `dangerouslySetInnerHTML` is used in the frontend for CMS content and map embeds. If an admin injects `<script>` tags, it's stored XSS.

**Files to change:**
- Frontend: install `dompurify` + `@types/dompurify`, create `frontend/src/lib/sanitize-html.ts` utility
- Backend: install `mews/purifier`, add HTML purification on model `saving` event or via middleware for Post/Page content fields
- Frontend: update all components using `dangerouslySetInnerHTML` to pass through sanitizer

**Effort:** Low

---

## P1 — High Value

### 4. TrustProxies Configuration

**Problem:** API rate limiter is keyed by IP. Behind Apache's reverse proxy, `request()->ip()` may return `127.0.0.1` instead of the real client IP if `TrustProxies` isn't configured.

**Files to change:**
- `backend/bootstrap/app.php` — add `$middleware->trustProxies(at: '*')` or specify the VPS local IP

**Effort:** Low

---

### 5. Full-Text Search with MySQL FULLTEXT Index

**Problem:** `SearchController` uses `LIKE "%term%"` which bypasses indexes and degrades as content grows.

**Files to change:**
- New migration: `backend/database/migrations/xxxx_add_fulltext_index_to_posts.php`
  - Add `FULLTEXT` index on `posts.title`, `posts.excerpt`, `posts.content`
  - Add `FULLTEXT` index on `applications.name`, `applications.description`
- `backend/app/Http/Controllers/Api/V1/Public/SearchController.php`
  - Use `MATCH ... AGAINST ... IN BOOLEAN MODE` for MySQL
  - Keep `LIKE` fallback for SQLite (local dev)

**Effort:** Low

---

### 6. Image Optimization Pipeline

**Problem:** `next.config.ts` has `unoptimized: true`. No resize or format conversion for uploaded images. Large originals served directly.

**Options (pick one):**
- **A)** Install `spatie/laravel-medialibrary` with conversions (thumbnails, WebP)
- **B)** Add an Apache `mod_rewrite` rule to proxy storage images through a Laravel resize endpoint
- **C)** Enable Next.js image optimization by proxying `storage/` through Next.js `<Image>` with a custom loader

**Effort:** Medium

---

## P2 — Resilience

### 7. Error Boundaries + Loading States

**Problem:** No `error.tsx` exists at any level. Runtime errors show blank pages in production. No `loading.tsx` for heavy pages.

**Files to create:**
- `frontend/src/app/(public)/error.tsx` — friendly error UI with retry button
- `frontend/src/app/global-error.tsx` — root-level catch-all
- `frontend/src/app/(public)/loading.tsx` — skeleton/spinner for public layout
- `frontend/src/app/(public)/berita/loading.tsx` — skeleton for post listing
- `frontend/src/app/(public)/jadwal-sidang/loading.tsx` — skeleton for schedule page

**Effort:** Low

---

### 8. API Cache-Control Headers

**Problem:** Public API responses have no `Cache-Control`, `ETag`, or `Last-Modified` headers. Apache and CDNs can't help with caching.

**Files to change:**
- `backend/bootstrap/app.php` — add middleware to public API routes
- New: `backend/app/Http/Middleware/SetCacheHeaders.php`
  - Set `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=300`
  - Skip for POST requests and preview routes

**Effort:** Low

---

## P3 — Developer Quality

### 9. Model Factories

**Problem:** Only `UserFactory` exists. Tests create models manually, limiting test isolation and readability.

**Files to create:**
- `backend/database/factories/PostFactory.php`
- `backend/database/factories/ApplicationFactory.php`
- `backend/database/factories/MenuFactory.php`
- `backend/database/factories/GalleryItemFactory.php`
- `backend/database/factories/CaseStatisticFactory.php`
- `backend/database/factories/SurveyFactory.php`
- `backend/database/factories/SettingFactory.php`
- `backend/database/factories/VisitorEventFactory.php`

**Effort:** Low

---

### 10. Form Request Validation Classes

**Problem:** API controllers validate inline. Per project convention (AGENTS.md), Form Request classes should be used.

**Files to create:**
- `backend/app/Http/Requests/Api/V1/Public/TrackVisitorRequest.php`
- `backend/app/Http/Requests/Api/V1/Public/SearchRequest.php`

**Files to update:**
- `backend/app/Http/Controllers/Api/V1/Public/VisitorController.php`
- `backend/app/Http/Controllers/Api/V1/Public/SearchController.php`

**Effort:** Low

---

## Implementation Order

```
Week 1: P0 items (#1, #2, #3) — Security & Performance
Week 2: P1 items (#4, #5) — Quick wins
Week 3: P1 item (#6) — Image optimization (if chosen)
Week 4: P2 items (#7, #8) — Resilience
Ongoing: P3 items (#9, #10) — As test coverage grows
```

## Verification Checklist

After implementing each item, run:

```bash
# Backend
cd backend && composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse

# Frontend
cd frontend && npm run lint && npm run build && npm run test

# Integration
cd ops/scripts && bash smoke-check.sh
```
