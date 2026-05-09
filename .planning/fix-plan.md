# Security Fixes Implementation Plan

**Generated:** 2026-05-09
**Status:** Ready for execution
**Approach:** Fix P0 (CRITICAL) first, then P1 (HIGH), verify after each batch

---

## BATCH 1: P0 CRITICAL Fixes (Must Deploy Together)

### C1: Remove role from User fillable
**File:** `backend/app/Models/User.php`
**Change:** Remove `'role'` from `$fillable` array
**Test:** Attempt mass assignment of role via API, verify rejection
**Risk:** LOW — role assignment already controlled via explicit setters

### C2: Require API_SHARED_SECRET in production
**File:** `backend/app/Http/Middleware/ValidateApiSignature.php`
**Change:** 
```php
if (empty($secret)) {
    if (app()->environment('production')) {
        abort(500, 'API signature secret not configured');
    }
    return $next($request);
}
```
**Test:** Set `APP_ENV=production`, unset `API_SHARED_SECRET`, hit public endpoint → expect 500
**Risk:** MEDIUM — breaks public endpoints if secret missing

### C3: Add CSP headers to Next.js
**File:** `frontend/next.config.ts`
**Change:** Add `headers()` async function with CSP
```typescript
async headers() {
  return [{
    source: '/:path*',
    headers: [
      {
        key: 'Content-Security-Policy',
        value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self';"
      }
    ]
  }]
}
```
**Test:** Load frontend, check response headers, verify no CSP violations in console
**Risk:** HIGH — may break existing functionality if CSP too strict

### C4: Restrict allowedStyles in sanitize-html
**File:** `frontend/src/lib/sanitize-html.ts`
**Change:** Replace `allowedStyles: { '*': { '*': [/.*/] } }` with explicit list:
```typescript
allowedStyles: {
  '*': {
    'color': [/^#[0-9a-f]{3,6}$/i, /^rgb\(/],
    'background-color': [/^#[0-9a-f]{3,6}$/i, /^rgb\(/],
    'text-align': [/^(left|right|center|justify)$/],
    'font-size': [/^\d+px$/],
    'font-weight': [/^(normal|bold|\d{3})$/],
  }
}
```
**Test:** Create post with malicious CSS (`background-image: url(https://evil.com)`), verify stripped
**Risk:** MEDIUM — may strip legitimate styles users expect

### C5: Production environment checklist (OPS ONLY)
**Files:** `backend/.env`, `ops/ENVIRONMENT.md`
**Changes:**
- Set `APP_DEBUG=false`
- Set `APP_ENV=production`
- Generate strong DB password: `openssl rand -base64 32`
- Update `ops/ENVIRONMENT.md` template to show `<generate-strong-password>` placeholder
**Test:** Manual verification before deploy
**Risk:** NONE — ops task

---

## BATCH 2: P1 HIGH Fixes

### H1: Sanctum token expiration
**File:** `backend/config/sanctum.php`
**Change:** `'expiration' => env('SANCTUM_EXPIRATION', 20160)` (14 days)
**Test:** Login, wait 14 days (or mock time), verify token rejected
**Risk:** LOW — existing tokens remain valid until expiration

### H2: Login rate limiter
**File:** `backend/app/Providers/AppServiceProvider.php`
**Change:** Add dedicated login rate limiter:
```php
RateLimiter::for('login', function (Request $request) {
    return Limit::perMinute(5)->by($request->input('nip').$request->ip());
});
```
**File:** `backend/routes/api.php`
**Change:** Add `throttle:login` to login route
**Test:** Attempt 6 logins with same NIP, verify 6th rejected with 429
**Risk:** LOW — may lock out legitimate users with typos

### H3: Password strength validation
**File:** `backend/app/Http/Requests/Api/V1/Auth/LoginRequest.php`
**Change:** Update password rule to `['required', 'string', 'min:8']`
**Note:** This only validates login input, not stored passwords. Existing weak passwords remain.
**Test:** Attempt login with 7-char password, verify rejection
**Risk:** LOW — only affects new logins

### H4: Menu URL protocol validation
**File:** `backend/app/Http/Controllers/Api/V1/Admin/MenuController.php`
**Change:** Update validation rule:
```php
'url' => ['nullable', 'string', 'max:2048', 'regex:/^https?:\/\//i'],
```
**Test:** Create menu with `javascript:alert(1)` URL, verify rejection
**Risk:** LOW — may reject relative URLs if used

### H5: Session encryption default
**File:** `backend/config/session.php`
**Change:** `'encrypt' => env('SESSION_ENCRYPT', true)`
**Test:** Login, inspect session cookie, verify encrypted
**Risk:** LOW — existing sessions may need re-login

### H6: Secure cookie default
**File:** `backend/config/session.php`
**Change:** `'secure' => env('SESSION_SECURE_COOKIE', true)`
**Test:** Access over HTTP, verify cookie not sent
**Risk:** MEDIUM — breaks local dev over HTTP (must use HTTPS or override in .env.local)

### H7: Trust specific proxies only
**File:** `backend/bootstrap/app.php`
**Change:** Replace `trustProxies(at: '*')` with specific proxy IP or remove entirely
**Test:** Access via proxy, verify X-Forwarded-For honored correctly
**Risk:** HIGH — may break if proxy IP unknown or changes

### H8: Schedule integration sync commands
**File:** `backend/routes/console.php`
**Change:** Add:
```php
$schedule->command('integrations:sync-sipp')->daily();
$schedule->command('integrations:sync-rss')->hourly();
$schedule->command('integrations:sync-youtube')->daily();
```
**Test:** Run `php artisan schedule:list`, verify commands listed
**Risk:** LOW — adds automated sync (may increase load)

### H9: Add LIBXML_NONET to XML parsers
**Files:** `backend/app/Support/Integrations/RssSyncService.php:33`, `YoutubeSyncService.php:29`
**Change:** Replace `LIBXML_NOCDATA` with `LIBXML_NONET | LIBXML_NOCDATA`
**Test:** Mock malicious XML with external entity, verify blocked
**Risk:** LOW — may break if XML relies on external entities (unlikely)

### H10: SIPP URL allowlist validation
**File:** `backend/app/Support/Integrations/SippSyncService.php`
**Change:** Add URL validation in `sync()`:
```php
$allowedHost = parse_url(IntegrationSettings::sippScheduleUrl(), PHP_URL_HOST);
$requestedHost = parse_url($sourceUrl, PHP_URL_HOST);
if ($requestedHost !== $allowedHost) {
    throw new \InvalidArgumentException('SIPP URL must match configured host');
}
```
**Test:** Call sync with malicious URL, verify rejection
**Risk:** LOW — only affects manual sync calls with custom URL

---

## BATCH 3: P2 MEDIUM Fixes (Optional, Time Permitting)

- Remove console.log leaks in `frontend/src/lib/cms-admin-client.ts`
- Add file permissions section to `ops/DEPLOYMENT.md`
- Fix DB password template in `ops/ENVIRONMENT.md`
- Add cron failure alerting setup
- Create `frontend/src/middleware.ts` for rate limiting
- Add security headers to `frontend/next.config.ts` (X-Frame-Options, etc.)
- Add CORS allowed headers restriction in `backend/config/cors.php`

---

## VERIFICATION CHECKLIST (After Each Batch)

- [ ] Backend tests pass: `cd backend && php artisan test`
- [ ] Frontend build succeeds: `cd frontend && npm run build`
- [ ] PHPStan clean: `cd backend && ./vendor/bin/phpstan analyse`
- [ ] Pint clean: `cd backend && ./vendor/bin/pint --test`
- [ ] Frontend lint clean: `cd frontend && npm run lint`
- [ ] Manual smoke test: login, create post, upload media, view public site
- [ ] Git commit with `[security]` prefix

---

## EXECUTION ORDER

1. **BATCH 1 (P0)** — Fix all 5 CRITICAL issues → verify → commit
2. **BATCH 2 (P1)** — Fix all 10 HIGH issues → verify → commit
3. **BATCH 3 (P2)** — Fix MEDIUM issues as time allows → verify → commit
4. **Final verification** — Full test suite + manual QA
5. **Deploy** — Follow `ops/DEPLOYMENT.md` with updated `.env`

---

## ROLLBACK PLAN

If any batch breaks tests or functionality:
1. `git stash` or `git reset --hard HEAD~1`
2. Review failure logs
3. Fix individual issue in isolation
4. Re-run verification
5. Commit fixed version
