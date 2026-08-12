# Plan: Fix Logout Flow

**Date:** 2026-04-06
**Bug:** Clicking logout doesn't log out - sends back to dashboard instead.

## Root Cause

The logout button didn't await the async `logout()` function before redirecting:

```tsx
// OLD (buggy)
onClick={() => { logout(); window.location.href = "/cms/login"; }}
```

This caused:
1. `logout()` starts (async request to backend)
2. `window.location.href` redirects immediately — before API completes
3. Logout API might fail or not complete
4. User stays logged in

## Fix Applied

Proper async handling with `await`:

```tsx
// NEW (fixed)
onClick={async () => {
  await logout();
  window.location.href = "/cms/login";
}}
```

Now the logout flow is:
1. Call `logout()` and await it
2. API invalidates session on backend
3. Clear local auth state (`setUser(null)`)
4. THEN redirect to login page

## Files Changed

- `frontend/src/app/cms/dashboard/layout.tsx` — Fixed logout button to await logout

## Verification

- ✅ Lint: 0 errors
- ✅ Tests: 15 passed
