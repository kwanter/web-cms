# Plan: Debug CSRF Token Mismatch

Date: 2026-04-06

## Problem

Login fails with 419 CSRF token mismatch. The authentication flow isn't working correctly.

## Debug Steps

- [ ] 1. **Verify CSRF endpoint returns cookie**
  - Check if `/sanctum/csrf-cookie` sets `XSRF-TOKEN` cookie
  - Verify cookie path, domain, and expiration

- [ ] 2. **Check frontend request to CSRF endpoint**
  - Verify fetch request is actually being made
  - Check credentials: "include" is set (required for cookies)
  - Check if SameSite cookie attribute allows cross-origin

- [ ] 3. **Verify token extraction from cookie**
  - Log the cookie parsing logic
  - Check if `response.headers.getSetCookie()` returns expected format

- [ ] 4. **Check token being sent with login request**
  - Verify `X-XSRF-TOKEN` header is included
  - Compare token value with cookie value
  - Verify header name matches Laravel expectation

- [ ] 5. **Check Laravel CSRF verification**
  - Verify `VerifyCsrfToken` middleware configuration
  - Check which routes are excluded from CSRF
  - Verify Accept header is properly set

## Known Configuration

**Backend (Laravel):**
- CSRF routes: `/sanctum/csrf-cookie`, `/api/v1/auth/login`, `/api/v1/auth/logout`
- Session driver: Cookie-based
- CORS: `SANCTUM_STATEFUL_DOMAINS` must include localhost:3000

**Frontend:**
- Request origin: http://localhost:3000
- `credentials: "include"` for cookie handling

## Out of Scope

- Not changing Laravel backend configuration
- Not adding new dependencies

## Debug Tools Needed

- Browser devtools Network tab
- Console logging in cms-admin-client.ts
- Backend Laravel logs (if available)

---

*Plan ready. Reply `go` to proceed with debugging.*