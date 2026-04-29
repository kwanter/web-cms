# Codebase Concerns — web-cms

## Technical Debt

### Backend Architecture

- **Ghost duplicate files**: ~36 files with trailing space in name (`app/* 2.php`). Noise from copy-paste errors during scaffolding. Clutters codebase. Fix: remove all `* 2.php` ghost files.

- **God class `HomepagePayload`**: `app/Services/HomepagePayload.php` queries 10+ models across 10+ queries per request. No try-catch in homepage controller — SIPP/RSS failure kills entire homepage. 55s cache TTL negated by `AuditObserver` busting cache on every model event.

- **God controller `MediaFileController`**: ~505 lines. Handles upload/delete/bulk/rename/download/search/stats/cleanup. Should be split into 3-4 focused controllers.

- **`Setting::value()` makes 15+ uncached DB calls per request**: Every call hits the database. No caching layer. High traffic amplifies this.

- **`VisitorStat` uses in-memory counter**: `visitor_stats.value` updated in PHP without `SELECT ... FOR UPDATE`. Race-prone under concurrent visitors.

- **`Post` model is dual-domain**: Owns content (title, body, slug) and admin metadata (status, author_id). Blurs responsibility boundaries.

- **Static helper classes**: `AdminAccess`, `AuditLogger` are static singletons. Tight coupling, hard to mock in tests.

- **Missing Form Request classes**: Most admin controllers validate requests inline in actions. Validation logic mixed with business logic instead of using `FormRequest` classes.

### Frontend Architecture

- **Duplicate date helper functions**: WITA timezone conversion implemented separately in `WitaDateInput.tsx`, `post-editor.tsx`, and other files. No shared utility.

- **Local `cn()` in `menus/page.tsx`**: Duplicates project's shared `cn()` from `lib/utils.ts`.

- **Duplicated slug-URL base resolution**: `application-editor.tsx` re-implements URL resolution done elsewhere. No shared slug utility.

- **`adminShow()` uses raw fetch instead of `adminRequest()`**: `adminShow()` bypasses the authenticated API client and re-fetches raw JSON. Inconsistent with rest of CMS client. CSRF URL in `application-editor.tsx` is also malformed.

### Database

- **Missing indexes**: `posts.published_at` (no index, queried for sorting). `gallery_items.gallery_id + deleted_at`. `media_files.collection_id + deleted_at`. `audit_logs.created_at` (full table scan on log queries).

- **No full-text index on posts**: Search relies on `LIKE` or basic full-text. Large content bodies degrade.

- **`PostMedia::sync_to_gallery` has no DB constraint**: Orphan records possible when parent gallery is deleted.

## Security

### Backend — CRITICAL

- **XXE vulnerability in `SippSyncService`**: `DOMDocument::loadHTML` called without `libxml_disable_entity_loader(false)`. External SIPP/RSS URLs parsed as HTML — attacker serving XXE payload can read local files or cause DoS. Must disable external entity loading immediately.

- **`author_id` mass-assignment on Post**: `$fillable` includes `author_id`. Attacker can hijack post ownership by passing `author_id` in create/update payloads. Remove from `$fillable` or use `$guarded`.

- **Missing `GalleryItemPolicy`**: `destroy(force)` and `emptyTrash()` in `GalleryController` fail with 500 — policy is registered in `AuthServiceProvider` but the class doesn't exist.

### Backend — HIGH

- **`bulkRename` and `bulkDownload` bypass `MediaFilePolicy`**: `MediaFileController` has no authorization gate for these bulk operations. Any authenticated admin can access or modify any file regardless of `MediaFilePolicy` permissions.

- **`bulkRestore` has zero authorization check**: No user check at all. Any authenticated user can restore any soft-deleted file in the system.

### Backend — MEDIUM

- **Session encryption disabled by default**: `SESSION_ENCRYPT` not set — Laravel defaults to false. Sensitive session data may be stored in plain text.

- **`SESSION_SECURE_COOKIE` not explicitly set**: Cookies may be transmitted over HTTP in production if not configured. Only sent over HTTPS when explicitly enabled.

- **No login rate limiting**: Login endpoint has no dedicated rate limit beyond global `throttle:api`. Brute-force attack feasible without per-IP/per-user lockout.

- **Soft-deleted files remain downloadable via signed URLs**: Signed URL generation doesn't check `deleted_at`. Expired/trashed files remain accessible until URL TTL expires.

- **`ip_address` and `user_agent` fillable on AuditLog**: Mass-assignment surface. Low risk (server controls these in normal flow) but should be guarded.

- **`deleted_at` and `trash_expires_at` fillable on soft-deletable models**: Mass-assignment surface.

- **`parent_id` fillable on Menu model**: Tree manipulation possible via mass-assignment.

- **External SIPP/RSS URLs not validated**: No URL allowlist or SSRF protection. `SippSyncService` can be tricked into fetching internal network resources.

- **Bulk download temp file not atomic**: Temp ZIP created before validation. On error, orphaned files left in temp directory.

### Frontend — HIGH

- **Client-side authorization only**: CMS routes hide admin UI elements based on role, but no route-level protection in the frontend. Staff role can navigate to admin routes if they know the URL. (Backend enforces via `admin.role` middleware, but frontend should not expose or render restricted content.)

- **CSRF token not enforced in Tiptap editor**: `ensureCSRFToken` and `getCSRFTokenFromCookie` exist but editor API calls may not include the token on all endpoints.

### Frontend — MEDIUM / LOW

- **sanitize-html allows `data-*` attributes and all CSS properties**: Tiptap content sanitized but allows `data-*` attributes and unrestricted CSS. Can be leveraged for CSS injection or data exfiltration.

- **Tiptap Link extension: no `rel` attribute, allows `javascript:` URLs**: Links can contain `javascript:` URLs. No `rel="noopener noreferrer"` enforcement on outbound links.

- **Rich text editor image insertion uses unvalidated `file.url`**: Tiptap image upload passes `file.url` directly to editor state without server-side validation of URL or file type.

- **CSRF debug logging exposes tokens**: `adminShow` debug logs CSRF tokens to browser console in production. Information disclosure.

- **No file size limit enforced client-side before upload**: Dropzone accepts any file size. Large uploads sent to server before validation occurs.

## Performance

### Backend

- **N+1 in `HomepagePayload::latestPosts()`**: 3 separate queries for `berita`, `pengumuman`, `relaas`, each with `->with('media')`. 3N+1 total queries in one call. Should be a single query with `whereIn('type_category', [...])` grouped in PHP.

- **N+1 on recursive menu delete**: `MenuController::buildTreeNode()` has a mutation side effect on every call. Recursive tree operations cause repeated queries.

- **Homepage cache invalidated on every audit event**: `AuditObserver` fires `Cache::forget('homepage')` on every model event across all entity types. Cache TTL of 55s is effectively zero.

- **PostController cache-forget race condition**: Cache invalidation in `update()` is not atomic. Concurrent requests may re-populate stale data before cache is cleared.

- **`MediaFile::usage()` loads all posts into memory**: `MediaFileController::usage()` does `->with('media')->get()` — O(n) memory allocation for all posts regardless of whether they reference the file.

- **No DB connection pooling configured**: Laravel defaults to conservative pool sizes. High-traffic production needs `DB_CONNECTION.*` tuning.

- **No `withoutOverlapping()` on scheduled commands**: Concurrent scheduler runs can cause duplicate job execution for sync commands.

### Frontend

- **Media library browser loads all items at once**: No pagination or virtual scrolling for large collections.

## Operational

### Backend

- **No env validation at boot**: Missing required `APP_KEY`, database config, etc. not checked at startup. Failures appear at first request instead of failing fast.

- **`throw: false` on storage disks**: Upload failures silently ignored. No error surfaced to user or logged to monitoring. Silent data loss.

- **`LOG_LEVEL=debug` in .env.example**: Template sets debug logging by default. Risky if deployed as-is to production.

- **No monitoring or alerting**: No health check endpoint, no metrics export, no alerting for errors. `report($e)` in `HomepageController` is the only structured error reporting — everything else falls through to default Laravel error handling.

- **No graceful degradation for external integrations**: SIPP sync or RSS fetch failures cause the entire homepage to fail. No circuit-breaker, no cached fallback, no timeout.

- **Sync commands re-throw exceptions**: `SyncPostGalleryAction`, WordPressImporter, and similar commands don't catch exceptions. Scheduler dies on first failure.

### Frontend

- **No React error boundary**: Components have no error boundaries. Uncaught exceptions crash the entire page.

- **No client-side monitoring**: No Sentry, no error tracking, no analytics. API failures go unnoticed.

- **Inconsistent loading states**: Some editors don't show loading indicators during media upload or save operations.

## Dependency Risks

### Backend

- **mews/purifier**: `require: "*"` — no version constraint. Auto-upgrade to breaking version possible. Must pin to a specific version.

- **filament/filament**: `^4.0` — major version constraint. Breaking changes between minor versions possible.

### Frontend

- **sanitize-html**: `^2.17.3` — allows minor/patch updates. Known bypass scenarios exist. Monitor CVEs.

- **react-easy-crop**: `^5.5.7` — niche package with historically low maintainer activity. Monitor for abandonment.

- **tiptap-extension-resize-image**: `^1.3.3` — small Tiptap extension. Verify continued maintenance.

- **NPM dependency vulnerabilities**: L3 security scan reported known CVEs. Run `npm audit` and address critical/high findings.

## Test Coverage

### Backend

- `tests/` has unit tests for `MediaFileMetadata` and `CollectionPolicy`. Overall coverage unknown — no coverage reports in repo. Many controllers have no corresponding test file.

### Frontend

- **Zero tests for all editor components**: `post-editor.tsx`, `page-editor.tsx`, `gallery-editor.tsx`, `application-editor.tsx`, `survey-editor.tsx`, `statistic-editor.tsx` — the most complex UI components — have no tests.

- **No tests for `cms-admin-client.ts`**: API client helpers have no test coverage.

- **No integration tests for protected routes**: No verification that unauthenticated users are redirected or that role-based access works at the route level.

- **No tests for WITA date helpers**: Timezone conversion has no tests despite being a recurring source of bugs.

## Legacy Patterns Needing Attention

- **Post/Page discriminated union**: Post model serves both content types via `post_type` discriminator. Logic scattered across controllers needs consolidation.

- **SIPP HTML scraper with no retry/circuit-breaker**: `SippSyncService` fetches external HTML with no timeout, no retry, no circuit-breaker. Unstable external dependency kills the homepage.

- **`Auth::attempt()` without explicit guard**: `LoginController` relies on default guard without `guard('web')`. Works but fragile.

- **`last_login_at` never updated**: Login controller never writes the field. User tracking is always null.

- **Route model binding inconsistency**: Some controllers use implicit binding, others use explicit `findOrFail`. Inconsistent error responses (500 vs 404).

- **`parseDateTimeLocal` silently returns empty string**: Tiptap date parsing fails silently — malformed input returns `""` with no user feedback.

- **`collection-selector.tsx` sends `"null"` string**: When no collection is selected, sends string `"null"` instead of `null` or omitting the field.