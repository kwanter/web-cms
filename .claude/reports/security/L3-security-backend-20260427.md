# Security Scan Report -- Backend

**Target:** `backend/` (Laravel 12 + Filament v4 + Sanctum SPA auth)
**Date:** 2026-04-27
**Mode:** OWASP Top 10 + Input Validation + Auth/Authz + Data Exposure + Dependencies

## Summary

| Severity | Count |
|----------|-------|
| Critical | 1     |
| High     | 4     |
| Medium   | 5     |
| Low      | 5     |

---

## Findings

### CRITICAL

#### 1. XXE Vulnerability in SIPP Sync HTML Parsing
**Location:** `app/Support/Integrations/SippSyncService.php:69-73`
**Category:** A03:2021 -- Injection
**CWE:** CWE-611 (XXE)

**Description:** The `extractRows()` method parses untrusted HTML from external SIPP endpoints using `DOMDocument::loadHTML()` without disabling external entity loading. An attacker who controls or compromises the SIPP endpoint could inject malicious XML entities, leading to SSRF or local file disclosure.

```php
// VULNERABLE (line 69-72):
libxml_use_internal_errors(true);
$document = new \DOMDocument;
$document->loadHTML($html);  // No XXE protection
```

The same pattern appears in `extractStatisticRows()` (line 301-304).

**Recommendation:** Disable external entity loading before parsing:
```php
libxml_use_internal_errors(true);
$previousEntityLoader = libxml_disable_entity_loader(true);
$document = new \DOMDocument;
$document->loadHTML($html);
libxml_disable_entity_loader($previousEntityLoader);
```

Also apply to `RssSyncService.php` if it ever processes HTML (currently only XML, which is safer but still use `LIBXML_NOENT` cautiously).

---

### HIGH

#### 2. Missing `GalleryItemPolicy` Breaks Force-Delete and Empty-Trash
**Location:** `app/Http/Controllers/Api/V1/Admin/GalleryController.php:173,224`
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-285 (Improper Authorization)

**Description:** `GalleryController::destroy()` with `force=true` and `emptyTrash()` call `Gate::authorize('delete', $gallery_item)` but no `GalleryItemPolicy` exists. In Laravel, without a policy, `Gate::authorize` will throw an `AuthorizationException`, causing a 500 error for ALL users attempting force-delete or empty-trash.

Additionally, `restore()` (line 195-200) has **no authorization check at all**. Any authenticated user (including `staff_humas`) can restore any soft-deleted gallery item from any other user.

**Recommendation:**
1. Create `app/Policies/GalleryItemPolicy.php` with proper role checks:
   - `delete`: `admin_it` only
   - `restore`: `admin_it` only (or both roles with ownership)
2. Add `restore()` authorization before allowing restoration.
3. Register the policy in `bootstrap/providers.php` or via `AppServiceProvider`.

#### 3. `author_id` Mass-Assignment Allows Post Ownership Hijacking
**Location:** `app/Models/Post.php:29-49` ($fillable includes `author_id`)
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-915 (Mass Assignment)

**Description:** `author_id` is in the Post model's `$fillable` array. Although `StorePostRequest` auto-sets `author_id` to the authenticated user, `UpdatePostRequest` does not. An authenticated admin user could supply `author_id` in an update request and reassign another user's posts to themselves or to arbitrary users.

Note: In this app, both roles have full access to all posts, so the practical impact is limited. However, this is a data-integrity violation.

**Recommendation:** Remove `author_id` from `$fillable` in Post model. If author reassignment is ever needed, use explicit `$post->update(['author_id' => $newId])` in the controller with proper authorization.

#### 4. `bulkRename` and `bulkDownload` Bypass MediaFilePolicy
**Location:**
- `app/Http/Controllers/Api/V1/Admin/MediaFileController.php:451-503` (bulkRename)
- `app/Http/Controllers/Api/V1/Admin/MediaFileController.php:362-385` (bulkDownload)

**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-285 (Improper Authorization)

**Description:** `bulkRename()` and `bulkDownload()` perform no authorization checks beyond `auth:sanctum`. Any authenticated user can rename or download any files in the system, including files uploaded by other users. Compare with `bulkDelete()` which properly checks `Gate::authorize('bulkDelete', MediaFile::class)` (requiring `admin_it`).

**Recommendation:** Add policy checks to `bulkRename` and `bulkDownload`:
```php
Gate::authorize('bulkRename', MediaFile::class); // or admin_it only
Gate::authorize('bulkDownload', MediaFile::class); // or admin_it only
```
Update `MediaFilePolicy` to define these abilities.

#### 5. `bulkRestore` Bypasses Policy Authorization
**Location:** `app/Http/Controllers/Api/V1/Admin/MediaFileController.php:247-270`
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-285 (Improper Authorization)

**Description:** `bulkRestore()` has no authorization check. Any authenticated user can restore any trashed media file. Compare with `restore()` (line 235-244) which does check `Gate::authorize('restore', $mediaFile)`.

Note: `MediaFilePolicy::restore()` returns `true` for all users, so the practical impact is that any role can restore. However, the inconsistency is a code quality and maintainability issue.

**Recommendation:** Verify that the intended policy (restore for all authenticated users) is correct. Add explicit `Gate::authorize('bulkRestore', MediaFile::class)` for consistency.

---

### MEDIUM

#### 6. Session Encryption Disabled by Default
**Location:** `config/session.php:50` + `.env.example:45`
**Category:** A02:2021 -- Cryptographic Failures
**CWE:** CWE-312 (Cleartext Storage of Sensitive Information)

**Description:** `SESSION_ENCRYPT=false` in `.env.example`. Session data (including the Sanctum session token) is stored unencrypted on the server. If the database or session storage is compromised, session data is readable in plaintext.

While Laravel's session driver stores data server-side (not in the cookie), disabling encryption reduces defense-in-depth.

**Recommendation:** Enable session encryption in production:
```
SESSION_ENCRYPT=true
```

#### 7. `SESSION_SECURE_COOKIE` Not Explicitly Set
**Location:** `config/session.php:172`
**Category:** A02:2021 -- Cryptographic Failures
**CWE:** CWE-614 (Sensitive Cookie Without Secure Attribute)

**Description:** `SESSION_SECURE_COOKIE` defaults to `null`, which Laravel interprets as "auto" based on `APP_DEBUG`. If not explicitly set to `true` in production, session cookies may be transmitted over HTTP, enabling cookie theft via man-in-the-middle attacks.

**Recommendation:** Explicitly set in production `.env`:
```
SESSION_SECURE_COOKIE=true
```

#### 8. No Login Rate Limiting on Login Endpoint
**Location:** `routes/api.php:25-29`
**Category:** A07:2021 -- Identification and Authentication Failures
**CWE:** CWE-307 ( Excessive Authentication Attempts)

**Description:** The auth route group has `throttle:api` which applies to ALL routes in the group. However, `throttle:api` defaults to 60 requests per minute globally. A dedicated login throttle (e.g., `throttle:5,1` for 5 attempts per minute per IP) is more appropriate for credential validation endpoints.

Brute-force protection via the global throttle is present but not optimized. An attacker has 60 attempts per minute per IP.

**Recommendation:** Apply a dedicated throttle to the login route:
```php
Route::post('/login', LoginController::class)
    ->middleware('throttle:5,1')
    ->name('api.v1.auth.login');
```

#### 9. Soft-Deleted Files Remain Downloadable via Signed URLs
**Location:** `app/Http/Controllers/Api/V1/Admin/MediaFileController.php:444-448`
**Category:** A04:2021 -- Insecure Design
**CWE:** CWE-284 (Access Control)

**Description:** `MediaFileController::download()` serves a file without checking whether the `MediaFile` record is soft-deleted. An authenticated user with a known `mediaFile` ID can download a file even after it has been moved to trash. The `trash()` method sets `deleted_at` but does not prevent serving.

**Recommendation:** Check soft-delete status before serving downloads:
```php
if ($mediaFile->trashed()) {
    Gate::authorize('restore', $mediaFile);
}
```

#### 10. Audit Log Searchable by `ip_address` Without Access Control
**Location:** `app/Http/Controllers/Api/V1/Admin/AuditLogController.php`
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-862 (Missing Authorization)

**Description:** Audit logs are accessible to both `admin_it` and `staff_humas` roles. While `admin_it` can be expected to view audit logs, `staff_humas` users can view all user actions (including admin actions) and potentially sensitive IP addresses and user agents.

**Recommendation:** Restrict audit log access to `admin_it` only:
```php
// In routes/api.php:
Route::get('audit-logs', [...])->middleware('admin.role:admin_it');
Route::get('audit-logs/{audit_log}', [...])->middleware('admin.role:admin_it');
```

---

### LOW

#### 11. Mass-Assignment: `ip_address` and `user_agent` Fillable
**Location:** `app/Models/AuditLog.php:13-22`
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-915 (Mass Assignment)

**Description:** `AuditLog::$fillable` includes `ip_address` and `user_agent`. These are server-set values (from request headers) that should not be user-supplied. A malicious API caller could inject arbitrary values into these fields.

**Recommendation:** Remove from `$fillable` and set in the controller/service:
```php
protected $fillable = ['user_id', 'action_type', 'module', 'record_type', 'record_id', 'changes_json'];
// ip_address and user_agent set explicitly from $request->ip() and $request->userAgent()
```

#### 12. Mass-Assignment: `deleted_at` and `trash_expires_at` Fillable
**Location:** `app/Models/MediaFile.php:15-28`
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-915 (Mass Assignment)

**Description:** `deleted_at` and `trash_expires_at` are in `$fillable`. A malicious user could manipulate soft-delete timestamps via mass assignment.

**Recommendation:** Remove from `$fillable`. Use `$mediaFile->delete()` and `$mediaFile->update(['trash_expires_at' => ...])` explicitly.

#### 13. Mass-Assignment: `parent_id` Fillable on Menu
**Location:** `app/Models/Menu.php:15-26`
**Category:** A01:2021 -- Broken Access Control
**CWE:** CWE-915 (Mass Assignment)

**Description:** `parent_id` is mass-assignable. While the controller's `store()` and `update()` explicitly set parent_id from validated input, if the routes ever use `Route::apiResource()` without a custom controller, the field would be assignable.

**Recommendation:** Add to `$guarded` or remove from `$fillable`:
```php
protected $guarded = ['id', 'parent_id'];
```

#### 14. Bulk Download Temp File Not Atomic
**Location:** `app/Http/Controllers/Api/V1/Admin/MediaFileController.php:362-385`
**Category:** A04:2021 -- Insecure Design
**CWE:** CWE-377 (Inefficient Temporary File)

**Description:** `bulkDownload()` creates a temp ZIP file at `storage_path('app/temp/bulk-download-' . time() . '.zip')`. The `time()` only has second precision, so concurrent requests could overwrite each other's ZIP files. Additionally, temp files are only deleted on success (`deleteFileAfterSend`), but if the download is interrupted, orphaned files accumulate.

**Recommendation:** Use a unique identifier:
```php
$zipPath = storage_path('app/temp/bulk-download-' . uniqid((string) mt_rand(), true) . '.zip');
```

#### 15. External SIPP/RSS URLs Not Validated
**Location:**
- `app/Support/Integrations/IntegrationSettings.php`
- `app/Support/Integrations/SippSyncService.php:36`
- `app/Support/Integrations/RssSyncService.php:29`

**Category:** A10:2021 -- Server-Side Request Forgery
**CWE:** CWE-918 (SSRF)

**Description:** SIPP and RSS sync services make HTTP requests to URLs configured in `IntegrationSettings`. If these settings can be modified through the admin panel, an attacker with `staff_humas` access could point the sync to internal network resources (SSRF).

Note: The routes for modifying SIPP/RSS settings were not found in `api.php`. If settings are modified through Filament admin, this risk depends on Filament's own authorization.

**Recommendation:** Validate that sync URLs resolve to expected external domains. Add allowlist checking:
```php
$allowedDomains = ['pn-[id].go.id', '[custom-domain]'];
$host = parse_url($sourceUrl, PHP_URL_HOST);
if (!in_array($host, $allowedDomains, true)) {
    throw new \RuntimeException("SSRF protection: untrusted host");
}
```

---

## Positive Security Controls (Noted)

The following are correctly implemented and should be maintained:

- **CSRF Protection**: Sanctum SPA auth correctly uses `web` middleware with CSRF token validation.
- **Session Management**: `http_only` cookies enabled, `same_site: 'lax'`, session driver is database.
- **Password Hashing**: Uses `Hash::make()` (bcrypt via Laravel default).
- **Sanctum Auth Flow**: CSRF handshake, credentials mode, session-based auth properly configured.
- **XSS Prevention**: Content sanitized via `mews/purifier` with 'post-content' configuration in Post model boot.
- **SQL Injection Prevention**: Eloquent ORM used throughout; parameter binding in queries.
- **Rate Limiting**: Global `throttle:api` on all API routes; search has `throttle:30,1`; visitors has `throttle:10,1`.
- **CORS**: Explicit frontend origin allowlist; credentials enabled.
- **Mass Assignment (Most Models)**: Most models use `$fillable` with minimal, appropriate fields.
- **Role Middleware**: `RequireAdminRole` correctly checks role membership.
- **Route-Level Authorization**: `admin.role:admin_it` applied to sensitive routes (users, settings, collections).
- **Signed Preview URLs**: Posts and pages use Laravel's `temporarySignedRoute` for preview URLs.
- **Dependency Audit**: `composer audit --no-dev` reports no known CVEs.

---

## Recommendations (Priority Order)

| Priority | Action | Effort |
|----------|--------|--------|
| P1 | Fix XXE in SIPP sync (`libxml_disable_entity_loader`) | Low |
| P1 | Create `GalleryItemPolicy` + fix `restore()` authorization | Medium |
| P1 | Remove `author_id` from Post `$fillable` | Low |
| P2 | Add authorization to `bulkRename`, `bulkDownload`, `bulkRestore` | Medium |
| P2 | Restrict audit logs to `admin_it` role | Low |
| P2 | Enable `SESSION_ENCRYPT=true` and `SESSION_SECURE_COOKIE=true` | Low |
| P2 | Add login-specific rate limiting (`throttle:5,1`) | Low |
| P2 | Check soft-delete status before serving downloads | Low |
| P3 | Remove `ip_address`, `user_agent`, `deleted_at`, `trash_expires_at`, `parent_id` from mass-assignable fields | Low |
| P3 | Add SSRF protection for SIPP/RSS sync URLs | Medium |
| P3 | Fix bulk download temp file race condition | Low |
