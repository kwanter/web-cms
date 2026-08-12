# Plan: Debug & Fix Logout Session Issue

**Date:** 2026-04-06
**Bug:** After logout, session isn't cleared — shows "staff humas page" instead of login.

## Root Cause Identified

### Issue 1: No redirect after logout (Frontend)
The `logout()` button in `dashboard/layout.tsx` calls `logout()` but **never navigates to login**:
```tsx
<button onClick={() => logout()}>Keluar</button>
```
After `setUser(null)`, the dashboard layout keeps rendering — no redirect to `/cms/login`.

### Issue 2: Dashboard layout doesn't guard against null user
The dashboard layout renders sidebar/header even when `user === null`. It only has a loading guard:
```tsx
if (isLoading) { return <Memuat...>; }
// No redirect when user === null!
```

### Issue 3: Middleware checks cookie, not auth state
`proxy.ts` only checks for `laravel-session` cookie. If session isn't cleared properly, protected routes remain accessible.

### Issue 4: Logout function can fail silently
In `auth-context.tsx`, logout has no try/catch. If `apiLogout()` throws, `setUser(null)` is skipped (error propagates).

## Fix Plan

- [x] **Fix 1**: Add `router.push("/cms/login")` after successful logout in dashboard layout
- [x] **Fix 2**: Add redirect to login when `!isLoading && !user` in dashboard layout
- [x] **Fix 3**: Add try/catch in logout function — always clear user state
- [x] **Fix 4**: Use Next.js router instead of window.location.href (proper navigation)

## Files Changed

1. `frontend/src/app/cms/dashboard/layout.tsx` — Added router + redirect on logout + null user guard
2. `frontend/src/contexts/auth-context.tsx` — Fixed logout error handling (always clears state)
