# L1 Peer Review: backend/ — 2026-04-27

**Scope**: controllers, models, services, middleware, routes, observers, policies
**Stack**: Laravel 12 + Filament v4, PHP 8.2, Sanctum SPA auth
**Tests**: 66 passing, 286 assertions
**Branch**: master

---

## BLOCKING

### B1. Ghost Duplicate Files (36 files)

`app/` contains 36 ghost files with trailing space in name (e.g., `ScanException 2.php`). These are not autoloaded but sit in the class tree and may confuse static analysis, IDEs, and future developers. All are duplicates of existing files without the space suffix.

**Files**: `ScanException 2.php`, `ApplicationForm 2.php`, `ApplicationsTable 2.php`, `CreateCaseStatistic 2.php`, `EditCaseStatistic 2.php`, `ListCaseStatistics 2.php`, `GalleryItemsTable 2.php`, `CreateMenu 2.php`, `EditMenu 2.php`, `ListMenus 2.php`, `MenuForm 2.php`, `MenusTable 2.php`, `CreatePage 2.php`, `EditPage 2.php`, `ListPages 2.php`, `PageForm 2.php`, `PagesTable 2.php`, `SurveyForm 2.php`, `SurveysTable 2.php`, `RequireAdminRole 2.php`, `SetCacheHeaders 2.php`, `ApplicationResource 2.php`, `AuditLogResource 2.php`, `CollectionResource 2.php`, `GalleryItemResource 2.php`, `IntegrationRunResource 2.php`, `MediaFileResource 2.php`, `PostResource 2.php`, `RssItemResource 2.php`, `SippScheduleResource 2.php`, `Collection 2.php`, `MediaFile 2.php`, `ScanFinding 2.php`, `ScanResult 2.php`, `CollectionPolicy 2.php`, `MediaFilePolicy 2.php`, `PostMediaCleanupService 2.php`

**Action**: Delete all 36 files. `find backend/app -name "* 2.php" -delete`.

---

### B2. LoginController Uses Wrong Guard

`app/Http/Controllers/Api/V1/Auth/LoginController.php` calls `Auth::attempt()` without specifying a guard. The project uses Sanctum with the `web` guard for session auth. If any other guard is set as default (e.g., in `config/auth.php`), `Auth::attempt()` will authenticate against the wrong guard silently.

**Code** (`LoginController.php:19`):
```php
if (! Auth::attempt($request->validated())) {
```
Should be:
```php
if (! Auth::guard('web')->attempt($request->validated())) {
```

---

### B3. LoginController Does Not Update last_login_at

Authentication succeeds but `$user->last_login_at` is never persisted. This field is defined in `User::$fillable` and cast to datetime, but LoginController never writes to it. The Filament admin panel likely shows last login times; they will all be null.

**Fix**: After `Auth::guard('web')->attempt()`, add:
```php
$user->update(['last_login_at' => now()]);
```

---

### B4. SearchController Returns Raw DB Error on Malformed Fulltext Query

`SearchController.php:31` runs `whereRaw('MATCH(title, excerpt, content) AGAINST(? IN NATURAL LANGUAGE MODE)', [$term])`. If `$term` contains MySQL reserved words with no fulltext results, it returns an empty set — fine. But if `$term` is an empty string, `MATCH()` with empty string may produce a DB error depending on MySQL mode.

More critically: if the fulltext index is missing or the column list is wrong, `whereRaw` throws an uncaught `QueryException` that propagates as a 500 with a raw SQL error message, leaking schema information.

**Fix**: Wrap the fulltext branch in a try-catch, falling back to LIKE on error:
```php
try {
    $posts = Post::query()->published()
        ->whereRaw('MATCH(title, excerpt, content) AGAINST(? IN NATURAL LANGUAGE MODE)', [$term])
        ->limit(10)->get();
} catch (QueryException) {
    $posts = Post::query()->published()
        ->where(fn($q) => $q->where('title', 'like', "%{$term}%") ...)
        ->limit(10)->get();
}
```

---

## NON-BLOCKING

### N1. MediaFileController::usage() Loads All Posts Into Memory

`MediaFileController.php:124` calls `Post::all()->filter(...)`. On a site with thousands of posts, this loads the entire `posts` table into a PHP array, then filters in memory. This is O(n) memory and will crash or timeout at scale.

**Fix**: Query posts that have the media_file_id in their `media_items` JSON:
```php
$posts = Post::all()->filter(fn($p) => $this->containsMediaId($p, $mediaFile->id));
// Or better: add a computed column or use a relation
```

For the MVP this is acceptable, but flag for a future improvement using a whereRaw JSON query.

---

### N2. bulkDownload Leaves Orphaned ZIP on Error

`MediaFileController.php:374-382`: If `$zip->open()` fails, `$zipPath` is still written (or not closed properly), and `response()->download()` may not be reached if an exception occurs after the zip creation. Result: an orphaned temp file at `storage/app/temp/bulk-download-{timestamp}.zip`.

**Fix**: Use a try-finally or wrap in transaction-like pattern, and register a shutdown handler to clean the file on failure. Or use Laravel's `Storage::put()` for a streamed zip without a temp file.

---

### N3. HomepagePayload::latestPosts() Inconsistent Return Type

`HomepagePayload.php:115` calls `->get()->toArray()` returning raw arrays, while the surrounding code uses Eloquent collections. The `latest_topics` section in the payload receives `['berita' => [...], ...]` where each value is a raw PHP array. This is fine for serialization but loses type safety and makes it harder for the frontend to map fields.

Not a runtime bug but an inconsistency worth noting.

---

### N4. AuditObserver Invalidates Homepage Cache on Every Model Event

`AuditObserver.php:13-25` calls `Cache::forget('homepage:payload')` on every `created`, `updated`, and `deleted` event across ALL models. The homepage payload is a heavy aggregated query. Invalidating it on every audit event (including non-public models like AuditLog itself) means the homepage will rebuild on every post update, every setting save, etc.

**Severity**: Low-medium. If the cache TTL (55 seconds) is hit frequently, DB load increases. For a low-traffic site this is fine. For a site with frequent content updates, the homepage cache should only be invalidated when public-facing data changes.

---

### N5. RequireAdminRole Middleware Has No is_active Check

`RequireAdminRole.php:19-34`: The middleware only checks `user->role`. It does not verify `user->is_active === true`. A deactivated user who still has a valid Sanctum session can still hit admin endpoints because the session is still active server-side. The `User` model casts `is_active` as boolean, but Sanctum does not check it by default.

**Fix**: Add an `is_active` check in the middleware:
```php
if (! $user->is_active) {
    return response()->json(['message' => 'Account deactivated.'], 403);
}
```

---

### N6. SettingController::update() Silently Skips Nonexistent Keys

`SettingController.php:47-55`: The update loop only updates settings whose keys already exist in the DB (via `$existing->has($item['key'])`). If a request includes a key that does not exist, it is silently skipped with no error and no creation. This means frontend "save settings" operations silently fail for new keys.

**Fix**: Either upsert (create or update) or return a clear error listing which keys were skipped. The current silent skip makes debugging harder.

---

### N7. PostController::update() Has Race Condition on Cache Invalidation

`PostController.php:269-273`: After updating media and calling `SyncPostGalleryAction`, the code calls `Cache::forget('homepage:payload')` BEFORE the action runs. If the action throws, the cache is already invalidated and the homepage will rebuild with stale data on the next request.

**Fix**: Move the `Cache::forget` call to after the action succeeds, or wrap both in a try-catch:
```php
if (array_key_exists('sync_to_gallery', $data)) {
    app(SyncPostGalleryAction::class)->execute($post->fresh());
    Cache::forget('homepage:payload');
}
```

---

### N8. MenuController::buildTreeNode() Has Mutation Side Effect

`MenuController.php:158-169`: `buildTreeNode()` calls `$menu->setRelation('children', $children)` as a side effect while also returning `$menu`. This is a mutation — not a bug, but fragile. If the same `Menu` instance is reused elsewhere without calling `buildTreeNode()`, its `children` relation will be missing.

Worse: `deleteMenuRecursive()` (line 171-178) accesses `$menu->children` which relies on the relation being loaded. If the relation is not eager-loaded, each recursive call triggers an N+1 query.

**Fix**: Load children with `->with('children')` in `index()`, or eager-load in the recursive method.

---

## NIT

### T1. Inconsistent use Statements

`PostController.php:16`: `use Illuminate\Http\UploadedFile;` is imported but never referenced (files are cast via `@var UploadedFile` docblocks). Remove dead import.

`CollectionController.php:13`: `use Symfony\Component\HttpFoundation\Response;` is imported but never used (JSON is returned without explicit response code).

### T2. PostMedia Model Missing Sync_to_Gallery Cast

`PostMedia.php:29-36`: `sync_to_gallery` is listed in `$fillable` but not in the `casts()` array. It should be `cast('boolean')` to ensure proper type handling. The PostController uses `=== true` checks which work without the cast but are fragile.

### T3. MediaFilePolicy Method Signatures Inconsistent

`MediaFilePolicy.php`: `delete()`, `bulkDelete()`, `forceDelete()` accept only `$user`. `update()` accepts `$user, $file`. Laravel's policy resolution differs slightly between signatures — Laravel will pass the model as the second arg when the method has a second parameter, but the first three methods silently ignore the model. This is technically fine (Laravel doesn't pass model to single-arg policies), but the inconsistency suggests copy-paste from a template.

### T4. Missing `@throws` Docblock on Several Controllers

Controllers like `GalleryController`, `CollectionController`, `AdminRssController` have no `@throws` tags even though they interact with external HTTP APIs (RSS, SIPP) and filesystem operations that can throw.

---

## SUMMARY

| Severity | Count | Items |
|----------|-------|-------|
| BLOCKING | 4 | Ghost files, LoginController guard, missing last_login_at, SearchController uncaught DB error |
| NON-BLOCKING | 8 | Memory issue in usage(), orphan ZIP on bulkDownload, cache invalidation race, missing is_active check, etc. |
| NIT | 4 | Dead imports, missing cast, inconsistent policy signatures, missing docblocks |

**Quick wins (under 15 min each)**:
1. Delete ghost files (`find backend/app -name "* 2.php" -delete`)
2. Add `Auth::guard('web')` in LoginController
3. Add `last_login_at` update in LoginController
4. Wrap SearchController fulltext in try-catch with fallback

**Recommended before merge**: B1, B2, B3, B4 (all blocking). N5 is a security concern for deactivated users.