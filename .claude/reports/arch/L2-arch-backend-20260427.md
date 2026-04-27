# L2 Architectural Assessment — Backend

**Date:** 2026-04-27
**Scope:** `app/Http/Controllers`, `app/Models`, `app/Services`, `app/Middleware`, `routes/`, `database/migrations/`
**Stack:** Laravel 12 + Filament v4 + Sanctum SPA auth

---

## 1. Overall Architecture

**Good.** API versioning is clean: `Api/V1/Admin/*` and `Api/V1/Public/*`. Admin vs Public route groups are cleanly separated. Middleware composition on admin routes is correct: `web` (session/CSRF) + `auth:sanctum` + `admin.role`. Observer pattern is used appropriately for cross-cutting concerns (audit logging, cache busting). The `app/Actions` directory is used correctly for multi-step business operations (e.g., `SyncPostGalleryAction`).

---

## 2. Controller Layer

### 2.1 God Controllers

Several controllers are oversized and violate SRP:

- **`MediaFileController`** (~505 lines). Handles index, show, store, update, destroy, trash, restore, usage, bulk operations (delete, restore, favorite, trash, rename, replace, download), stats — 16 methods. Should be split into `MediaFileController` (CRUD), `MediaFileBulkController` (batch ops), and `MediaFileTrashController` (trash/restore/empty).

- **`PostController`** (354 lines). Handles posts CRUD + media CRUD + batch media + inline attachments + preview + temp drafts — 12 methods. `PostMedia`-related logic could move to a dedicated `PostMediaController`.

- **`GalleryController`** (293 lines). Handles gallery CRUD + trash/restore/emptyTrash + storeBatch — 11 methods. Overloaded for a single resource.

### 2.2 Missing Form Requests

Most `store()` and `update()` methods use inline `$request->validate([...])` instead of dedicated Form Request classes. `StorePostRequest` and `UpdatePostRequest` exist (used by `PostController`/`PageController`) but there are no equivalent requests for:
- `MenuController` (store/update/reorder inline validation)
- `GalleryController` (store/update/batch inline validation)
- `ApplicationController` (store/update inline validation)
- `SurveyController` (store/update inline validation)
- `CaseStatisticController` (store/update/sync inline validation)
- `CollectionController` (addMedia/removeMedia inline validation)

This makes validation rules harder to reuse, test in isolation, and document.

### 2.3 Post/Page Discriminated Union

`PageController` reuses `StorePostRequest` and `UpdatePostRequest` (meant for `Post`) and overrides `post_type`/`type_category` manually. This creates a leaky abstraction: the request classes carry validation rules for both post types, but the controller silently overrides fields. When `UpdatePostRequest` adds a rule for a field that applies only to posts (not pages), it either silently passes (if nullable) or causes a confusing validation error.

**Fix:** Either (a) split into `StorePageRequest`/`UpdatePageRequest` with page-specific rules, or (b) add `post_type`-conditional validation in the existing requests.

---

## 3. Model Layer

### 3.1 Ghost Model Files

Several models have duplicate entries in the same directory:
```
Collection 2.php          Collection.php
MediaFile 2.php           MediaFile.php
PostMedia 2.php          PostMedia.php
ScanFinding 2.php        ScanFinding.php
ScanResult 2.php         ScanResult.php
```

These ` 2.php` files are dead weight that inflate the file tree. One set (likely the numbered ones) is the duplicate. Investigate and delete.

### 3.2 Post Model — Dual-Domain Object

`Post` is used as both `post` and `page` via `post_type = 'post'|'page'`. Every controller that deals with posts must remember to filter `->where('post_type', 'post')` or `->where('post_type', 'page')`. This is error-prone and pollutes queries.

**Recommendation:** Consider a `Page extends Post` model (single-table inheritance) or at minimum a `scopePost()` and `scopePage()` on the Post model to centralize the discrimination.

### 3.3 MediaFile::usage() — Memory Inefficiency

```php
$posts = \App\Models\Post::all()->filter(function ($post) use ($mediaFile) {
    if (!is_array($post->media_items)) return false;
    foreach ($post->media_items as $item) {
        if (is_array($item) && ($item['id'] ?? null) === $mediaFile->id) {
            return true;
        }
    }
    return false;
})->map(...)
```

`Post::all()` loads every post into PHP memory. For a site with thousands of posts this is O(n) memory. The `media_items` JSON column is checked manually instead of using an indexed DB query.

**Fix:** Use a proper relationship or at minimum a `where` query:
```php
Post::whereJsonContains('media_items', $mediaFile->id)->get(...)
```

### 3.4 Setting::value() — No Cache

```php
public static function value(string $key, mixed $default = null): mixed
{
    $setting = static::query()->where('key', $key)->value('value');
    ...
}
```

Every call hits the DB. `HomepagePayload` calls this 15+ times per request. `Setting::publicMap()` makes N individual queries. These should be cached (e.g., `Setting::value()` should check a cache first, bust on write).

### 3.5 VisitorStat — In-Memory Count

```php
VisitorStat::query()->where('type', 'daily')->whereDate('date', today())->value('count') ?? 0
```

This table stores pre-aggregated counts (written by `RollupVisitorStats` command), but the controller counts rows in the DB each time. Not necessarily wrong, but verify that `RollupVisitorStats` is running on schedule — if it fails, the stats endpoint returns incorrect data.

### 3.6 PostMedia::sync_to_gallery — No DB Constraint

`PostMedia.sync_to_gallery` is a boolean controlling gallery synchronization, but there is no database-level constraint or index on it. Not a blocker but worth noting.

### 3.7 MediaFile::galleryItems() — Missing HasMany Import

```php
public function galleryItems()
{
    return $this->hasMany(GalleryItem::class);
}
```

The method exists but no `HasMany` import at the top of the file (it does exist in the file, but the model omits the `HasMany` import in the declaration shown — actually it has the right imports). This is fine, but the observer cascade relies on this method being called correctly. Verify the cascade logic in `MediaFileObserver` if it exists.

### 3.8 Missing Indexes

The migrations include `add_fulltext_indexes.php` for `posts` (title, excerpt, content). Verify the migration covers all query patterns:
- `Menu::forLocation()` — WHERE on `menu_location` + `is_active` + `sort_order` (no explicit index)
- `Post::scopePublished()` — WHERE on `status` + `published_at` + soft deletes (verify index)
- `GalleryItem::scopePublic()` — WHERE on `is_active` + `published_at` + `sort_order`

---

## 4. Service Layer

### 4.1 HomepagePayload — God Class / Anti-Pattern

`HomepagePayload::make()` (~150 lines) does everything: 15+ queries across 10 models, serialization, caching. It violates SRP and is difficult to test. Every field change in the homepage response requires modifying this class.

**Decomposition:** Split into:
- `HomepageSettingsQuery` — fetches settings
- `HomepageNavigationQuery` — fetches menu trees
- `HomepageContentQuery` — fetches posts, gallery, stats
- `HomepageIntegrationsQuery` — fetches RSS, YouTube, SIPP
- `HomepagePayload` — orchestrates and caches

### 4.2 SippSyncService — HTML Scraping

The SIPP sync service parses SIPP HTML pages using `DOMDocument` and `DOMXPath`. This is inherently fragile — any SIPP UI update (class changes, table restructure) breaks the scraper silently. The scraper also lacks retry logic and circuit-breaking.

**Risk:** The SIPP endpoint change pattern (`Str::replaceLast('/list_jadwal_sidang', '/statistik_perkara', $baseUrl)`) is a clever convention but couples the app to a specific SIPP URL structure.

### 4.3 PostMediaCleanupService — Unread

The file exists at `app/Services/PostMediaCleanupService.php`. Its existence is good (specialized cleanup logic), but it was not read during this review. Verify it handles the orphaned file cleanup edge cases correctly.

---

## 5. Static Helper Classes (Coupling Concern)

### 5.1 AdminAccess

```php
public static function user(): ?User { return auth()->user(); }
public static function canManageContent(): bool { ... }
```

Static methods that wrap `auth()` are a code smell. These should be injected as a service or at minimum wrapped in a facade for testability. The `auth()` facade is fine, but the static wrappers add indirection with no benefit.

### 5.2 AuditLogger

```php
AuditLogger::log(string $actionType, string $module, ?Model $record, ?array $changes)
```

Static logger is convenient but couples all call sites to a static class. The `auth()->user()->getUserId()` call inside it handles the NIP vs ID edge case, which is good, but this logic is hidden inside a static method. Consider making it a proper injectable service.

---

## 6. Middleware

### 6.1 RequireAdminRole — Correct, No Issues

The middleware correctly checks `$user->role` against allowed roles and handles the unauthenticated/403 cases with proper JSON responses. The variadic `$roles` parameter is idiomatic Laravel.

### 6.2 Missing Role Check in ApplicationController

`ApplicationController::destroy()` does not check `admin.role` before deleting. Route-level middleware is `admin.role` (both roles), but `ApplicationController::destroy()` is a destructive operation that both `admin_it` and `staff_humas` can perform. Verify this is intentional.

### 6.3 No CSRF Exemption for API Auth Routes

`/api/v1/auth/login` and `/api/v1/auth/logout` use `['web', 'throttle:api']`. The `web` middleware includes CSRF verification. For a SPA that uses `credentials` mode (cookies + CSRF), the login route must be exempted from CSRF or the CSRF token must be fetched first. If the frontend follows the Sanctum SPA flow (CSRF cookie → credentials login), this is fine. Verify the frontend follows this flow.

---

## 7. API Design

### 7.1 Response Format Inconsistency

Controllers return three different JSON shapes:

| Controller | Shape |
|---|---|
| PostController | `{ data: [...], links: {...}, meta: {...} }` |
| MediaFileController | `{ ...direct fields }` |
| HomepageController | `{ settings: {...}, navigation: [...], ... }` |
| CaseStatisticController | `{ data: [...], meta: {...} }` |

Admin API uses `{ data: ..., links: ..., meta: ... }` for paginated results, but `index()` and `show()` sometimes return the resource directly (e.g., `MediaFileController::show()` returns the model directly). Resources are wrapped inconsistently.

**Fix:** Enforce `ApiResource` wrapping for all admin responses. `PostController` manual JSON wrapping instead of returning `PostResource::collection()` directly.

### 7.2 MediaFileController::bulkDownload — Filesystem Leak

```php
$zipPath = storage_path('app/temp/bulk-download-' . time() . '.zip');
return response()->download($zipPath)->deleteFileAfterSend();
```

`deleteFileAfterSend()` should clean up the file, but if the download is interrupted (client abort), the file persists in `storage/app/temp/`. Add a scheduled cleanup command for this directory or use `Storage::download()` with a stream.

### 7.3 Error Responses

Most controllers return plain error messages (e.g., `Unauthenticated.` / `Forbidden.`). These should include error codes for programmatic clients to act on.

---

## 8. Scalability

### 8.1 HomepagePayload Cache — 55 Second TTL

```php
Cache::remember('homepage:payload', 55, fn () => ...)
```

55 seconds is a very short cache. Homepage has heavy queries (15+ DB calls). The cache should be invalidated by observers (which it is — `Cache::forget('homepage:payload')` on every model change) so the TTL is the upper bound on stale reads. Consider increasing TTL to 5 minutes — the observers already handle invalidation.

### 8.2 N+1 Queries

`HomepagePayload::latestPosts()` runs 3 separate queries for `berita`, `pengumuman`, `relaas`. Each does `->with('media')`. This is 3*N+1 in one call. Consider a single query with `whereIn('type_category', [...])` and group in PHP.

### 8.3 No Database Connection Pooling Config

For MySQL in prod, verify `config/database.php` has `mysql.pooled` connection settings if running on Laravel Octane or similar. Not visible in the reviewed files.

---

## 9. MVC Structure

**Controllers** are doing too much: business logic (file storage paths, media sync, orphan cleanup) is embedded in controller methods. A formal service layer would help.

**Models** have good scopes (`published()`, `temporary()`, `public()`, `forLocation()`). Booted observers and model events are used correctly.

**No Form Request classes** for most admin controllers — this is the biggest MVC violation.

---

## 10. Flags Summary

| Severity | Issue | Location |
|---|---|---|
| **HIGH** | `Post::all()` in `MediaFile::usage()` loads all posts into memory | `MediaFile.php` |
| **HIGH** | `Setting::value()` uncached, hits DB on every call | `Setting.php` |
| **HIGH** | `HomepagePayload` is a god class with 15+ queries | `HomepagePayload.php` |
| **HIGH** | Ghost model files (` 2.php` duplicates) inflate codebase | `app/Models/` |
| **MEDIUM** | `MediaFileController` is 505 lines, needs splitting | `MediaFileController.php` |
| **MEDIUM** | No Form Request classes for most controllers | `Menu`, `Gallery`, `Application`, `Survey`, `CaseStatistic` controllers |
| **MEDIUM** | `Post`/`Page` discriminated union — controller must filter manually | `PostController`, `PageController` |
| **MEDIUM** | `bulkDownload` temp files not cleaned on aborted download | `MediaFileController.php:384` |
| **MEDIUM** | Response format inconsistent (wrapped vs raw) | Multiple controllers |
| **MEDIUM** | SIPP HTML scraper is fragile — no retry/circuit-break | `SippSyncService.php` |
| **LOW** | Static `AdminAccess` and `AuditLogger` — coupling concern | `Support/` |
| **LOW** | HomepagePayload cache TTL only 55 seconds | `HomepagePayload.php:23` |
| **LOW** | `VisitorStat` pre-aggregation relies on cron (`RollupVisitorStats`) | `VisitorStat` model |
| **LOW** | No `StorePageRequest`/`UpdatePageRequest` — reuses post requests | `PageController.php` |
| **INFO** | No CSRF exemption for API login route — verify SPA flow | `routes/api.php:26` |
| **INFO** | `ApplicationController::destroy()` accessible to both roles | Route middleware review needed |

---

## 11. Recommendations (Priority Order)

1. **Split `MediaFileController`** into 3 controllers (CRUD, bulk, trash)
2. **Add Form Request classes** for all store/update methods without them
3. **Cache `Setting::value()`** — at minimum in the `Setting` model, ideally in a dedicated `SettingRegistry`
4. **Fix `MediaFile::usage()`** to use `Post::whereJsonContains()` instead of `Post::all()`
5. **Decompose `HomepagePayload`** into query objects
6. **Delete ghost model files** (`Collection 2.php`, `MediaFile 2.php`, etc.)
7. **Increase homepage cache TTL** to 300s (5 min)
8. **Split `PostController`** media methods into `PostMediaController`
9. **Add SIPP retry/circuit-breaker** logic to `SippSyncService`
10. **Standardize response format** — all admin API responses must use `ApiResource` wrapping