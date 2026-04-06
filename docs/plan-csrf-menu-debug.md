# Plan: Debug CSRF Token Mismatch in Menu Edit

**Date:** 2026-04-06
**Bug:** CSRF token mismatch (HTTP 419) when editing menu items via admin API.

## Root Cause Found

**The `adminRequest` function was missing CSRF token handling for state-changing requests.**

Only `login` and `logout` had CSRF token handling. All other CRUD functions (`adminUpdate`, `adminCreate`, `adminDelete`, `adminReorder`) didn't send CSRF tokens.

## Fix Applied

Updated `adminRequest` in `cms-admin-client.ts` to automatically:
1. Call `ensureCsrfToken()` for POST/PUT/DELETE requests
2. Extract CSRF token from cookie
3. Include `X-XSRF-TOKEN` header in the request

## Files Changed

- `frontend/src/lib/cms-admin-client.ts` — Updated `adminRequest` to handle CSRF for mutating requests
- `frontend/src/lib/cms-admin-client.ts` — Simplified `logout()` to use centralized CSRF handling

## Impact

Fixes CSRF mismatch for ALL CMS operations:
- Menu editing ✅
- Post/page editing ✅
- User management ✅
- Gallery management ✅
- Survey management ✅
- Settings management ✅
- Application management ✅
- Statistics management ✅
