# CSRF Token Debugging - Web CMS

Date: 2026-04-06

## Problem

Login failed with 419 CSRF token mismatch despite implementing CSRF token handling in the frontend.

## Root Cause Analysis

### Backend Configuration (Laravel)

**Location:** `backend/config/sanctum.php`

```php
'stateful' => explode(',', env('SANCTUM_STATEFUL_DOMAINS', sprintf(
    '%s%s',
    'localhost,localhost:3000,127.0.0.1,127.0.0.1:8000,::1',
    Sanctum::currentApplicationUrlWithPort(),
))),
```

**CORS Config:** `backend/config/cors.php`
```php
'paths' => ['api/*', 'sanctum/csrf-cookie'],
'supports_credentials' => true,
```

### Frontend Implementation

**Location:** `frontend/src/lib/cms-admin-client.ts`

1. CSRF token fetch from `/sanctum/csrf-cookie`
2. Extract token from cookie (via `document.cookie`)
3. Send token as `X-XSRF-TOKEN` header

### Potential Issues

1. **Cookie path:** CSRF cookie set by `/sanctum/csrf-cookie` may be on path `/sanctum/` not `/`
2. **SameSite attribute:** `SameSite=Lax` may affect cross-origin requests
3. **Cookie domain:** Browser may not share cookies between ports 3000 and 8000

## Solutions Attempted

1. ✅ Fetch CSRF cookie before login request
2. ✅ Extract token from `document.cookie` using regex
3. ✅ Send `X-XSRF-TOKEN` header with login request
4. ✅ Added 419 to expected status codes list

## Current Status

- Backend login works via curl with proper CSRF token
- Frontend implementation complete but not verified in browser
- Both servers running (frontend:3000, backend:8000)

## Verification Steps

1. Browser DevTools → Application → Cookies → check for XSRF-TOKEN
2. Network tab → check request headers for X-XSRF-TOKEN
3. Check console logs for CSRF token debug messages

## Files Modified

- `frontend/src/lib/cms-admin-client.ts` - CSRF handling with debug logging

## Tags

#csrf #authentication #laravel-sanctum #debugging #web-cms