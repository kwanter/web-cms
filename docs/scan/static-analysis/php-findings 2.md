# PHP Static Analysis Findings

**Generated**: 2026-03-27
**Phase**: 2 — Static Analysis (Backend)

---

## Pint Code Style Check

**Status**: 38 violations across 164 files

### Violation Categories

| Count | Rule | Description |
|-------|------|-------------|
| ~20 | `ordered_imports` | Use statements not sorted by length |
| ~10 | `fully_qualified_strict_types` | Non-qualified class references |
| 2 | `unary_operator_spaces` | Spacing around `!` and `-` |
| 2 | `not_operator_with_successor_space` | `!` operator spacing |
| 1 | `no_whitespace_before_comma_in_array` | Array formatting |
| 1 | `concat_space` | String concatenation spacing |
| 1 | `heredoc_to_nowdoc` | Heredoc usage |
| 1 | `new_with_parentheses` | `new` without parens |

### Affected Files (non-test)

- `app/Filament/Pages/SiteSettings.php` — ordered_imports
- `app/Filament/Resources/Applications/ApplicationResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/AuditLogs/AuditLogResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/CaseStatistics/CaseStatisticResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/GalleryItems/GalleryItemResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/Menus/MenuResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/Pages/PageResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/Posts/PostResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/Surveys/SurveyResource.php` — fully_qualified_strict_types
- `app/Filament/Resources/Users/UserResource.php` — fully_qualified_strict_types
- `app/Models/Application.php`, `AuditLog.php`, `CaseStatistic.php`, `GalleryItem.php`, `Menu.php`, `Post.php`, `PostMedia.php`, `Setting.php`, `Survey.php`, `User.php`, `VisitorEvent.php`, `VisitorStat.php` — ordered_imports
- `app/Observers/PostObserver.php` — unary_operator_spaces, not_operator_with_successor_space
- `app/Support/HomepagePayload.php` — concat_space, ordered_imports
- `app/Support/Imports/WordPressImporter.php` — unary_operator_spaces
- `app/Support/Integrations/SippSyncService.php` — new_with_parentheses, unary_operator_spaces
- `bootstrap/app.php` — ordered_imports
- `bootstrap/providers.php` — fully_qualified_strict_types, single_line_after_namespace

**Severity**: Low — cosmetic issues only, no functional impact

---

## Security Findings

### HIGH-001: No Rate Limiting on API Endpoints

**File**: `bootstrap/app.php:22-24`
**Description**: The `withMiddleware()` callback is empty. No rate limiting, throttling, or CORS middleware is applied to any route. No custom middleware directory exists.
**Impact**: All 14 public API endpoints are unthrottled. The `POST /v1/public/visitors` endpoint can be flooded. Search and filter endpoints can be abused for database load.
**Evidence**: 
```php
->withMiddleware(function (Middleware $middleware): void {
    //
})
```
**Fix**: Apply `ThrottleRequests` middleware to API routes. At minimum, rate-limit `POST /visitors` (e.g., 60/min per IP).

---

### HIGH-002: Filament Login Has No Brute-Force Protection

**File**: `app/Filament/Pages/Auth/Login.php`
**Description**: Custom NIP-based login extends Filament's Login page with no rate limiting override. No `shouldRateLimit()`, no `RateLimiter::hit()`, no account lockout logic.
**Impact**: Unlimited login attempts allowed. NIP values are predictable (employee IDs), enabling credential-stuffing attacks.
**Evidence**: Login page has no throttling. Error message is generic ("NIP atau password tidak valid") which is good, but unlimited attempts negate this.
**Fix**: Override `getRateLimitKey()` or add `RateLimiter::hit()` in `authenticate()` to throttle by IP + NIP.

---

### HIGH-003: No CORS Configuration

**File**: No `config/cors.php` file exists.
**Description**: Laravel's default CORS config is absent. The API uses default Laravel CORS behavior (which may be permissive or restrictive depending on version).
**Impact**: Unknown CORS policy. If default is permissive, any origin can make API requests. If restrictive, frontend may have CORS issues in production.
**Fix**: Create `config/cors.php` with explicit `allowed_origins` restricted to the frontend domain.

---

### MEDIUM-001: SearchController Uses LIKE with User Input (Full Table Scan Risk)

**File**: `app/Http/Controllers/Api/V1/Public/SearchController.php:28-30`
**Description**: Search uses `LIKE "%{$term}%"` on `title`, `excerpt`, and `content` columns. While Eloquent parameterizes the query (no SQL injection), the `%` wildcards force full table scans.
**Impact**: No input validation on `?q=` parameter. No maximum length check. With large `posts` tables, this will be slow. Extremely long search terms could cause memory issues.
**Evidence**: No `max:255` or other validation on the `q` parameter. The empty-string check returns early (good), but no length limit.
**Fix**: Add validation: `q => ['required', 'string', 'min:2', 'max:255']`. Consider adding a full-text index.

---

### MEDIUM-002: VisitorController Stores PII Without Retention Policy

**File**: `app/Http/Controllers/Api/V1/Public/VisitorController.php:20-31`
**Description**: Every page visit records IP address, user agent, and path. No data retention or cleanup mechanism exists.
**Impact**: PII accumulation without cleanup violates data minimization principles. For a government site, this may have regulatory implications.
**Fix**: Add a scheduled cleanup job to delete visitor events older than N days. Document retention policy.

---

### MEDIUM-003: HomepagePayload Makes 15+ Separate Queries

**File**: `app/Support/HomepagePayload.php:20-88`
**Description**: The `make()` method executes ~15 separate queries (settings, applications, navigation, posts by category, statistics, gallery, surveys, visitor stats, RSS items, YouTube items, SIPP items, integration health).
**Impact**: Homepage loads trigger 15+ database round trips. Under load, this will cause performance degradation. No caching layer.
**Fix**: Add cache layer (e.g., `Cache::remember('homepage', 60, fn() => ...)`) or consolidate queries.

---

### MEDIUM-004: No Validation on Filter Parameters

**Files**: `ApplicationController`, `CaseStatisticController`, `JadwalSidangController`
**Description**: These controllers accept query parameters (`location`, `period`, `case_type`, `keyword`, `date`) via `$request->string()` without validation rules.
**Impact**: Unexpected input types or excessively long values could cause errors or resource exhaustion.
**Fix**: Add Form Request classes or inline validation: `location => 'nullable|string|max:50'`, etc.

---

### MEDIUM-005: Integration Services Have No Retry Logic

**Files**: `app/Support/Integrations/RssSyncService.php`, `YoutubeSyncService.php`, `SippSyncService.php`
**Description**: All three sync services use `Http::timeout(20)->get($url)->throw()`. On failure, the exception is caught, the run is marked as failed, and the exception is re-thrown. No retry, no backoff, no circuit breaker.
**Impact**: Transient network failures (timeout, 5xx) cause permanent sync failure until the next scheduled run. If the external service is down for hours, data becomes stale.
**Fix**: Add retry logic: `Http::retry(3, 100)->timeout(20)->get($url)`.

---

### MEDIUM-006: Frontend Visitor Proxy Has No Input Validation

**File**: `frontend/src/app/api/visitors/route.ts:5-23`
**Description**: The Next.js API route proxies visitor tracking to the backend. It checks for `path` presence but doesn't validate length, format, or sanitize the referer.
**Impact**: Malicious payloads can be forwarded to the backend without validation.
**Fix**: Add validation: check path length, validate URL format, sanitize referer.

---

## Code Quality Findings

### MEDIUM-007: No Laravel Policy Classes

**File**: `app/Policies/` (directory does not exist)
**Description**: All authorization is done via Filament's static `can*()` methods using `AdminAccess`. No Laravel Policy classes exist.
**Impact**: Authorization logic cannot be reused outside Filament (e.g., API routes, console commands). If API auth is added later, policies must be written from scratch.
**Fix**: Consider creating Policy classes for models that may be exposed via API.

---

### LOW-001: No Form Request Classes

**Description**: No Form Request validation classes exist. The only validation is inline `$request->validate()` in `VisitorController`.
**Impact**: Validation logic is scattered. Difficult to reuse or test independently.
**Fix**: Create `StoreVisitorRequest` Form Request class as a pattern for future controllers.

---

### LOW-002: SoftDeletes on Post Model Only

**File**: `app/Models/Post.php:15`
**Description**: Only `Post` uses `SoftDeletes`. All other models use hard deletes.
**Impact**: Accidental deletion of Menu, Application, Gallery, etc. is irreversible.
**Fix**: Evaluate which models should use soft deletes based on business criticality.
