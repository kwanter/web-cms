# Plan: Fix Login Flow Infinite Loop

**Date:** 2026-04-05

## Problem

The login page gets stuck in an infinite loop:
1. Login page loads → calls `getAuthUser()`
2. Backend returns 401 (not authenticated)
3. `adminRequest()` does `window.location.href = "/cms/login"`
4. This redirects to the same login page → back to step 1

## Root Cause

The `cms-admin-client.ts` has a global 401 redirect handler that redirects to `/cms/login` on ANY 401 response. This breaks the login page's session check.

## Solution

Remove the 401 redirect from `cms-admin-client.ts`. The auth check on the login page should just show the form (not redirect).

## Affected Files

| File | Change |
|------|--------|
| `src/lib/cms-admin-client.ts` | Remove 401 redirect handler |

## Steps

- [ ] 1. Remove the 401 redirect block in `adminRequest` function (lines ~120-123)
- [ ] 2. Let `getAuthUser()` handle 401 gracefully (it already returns `null`)
- [ ] 3. Verify login page loads without redirect
- [ ] 4. Test login flow works end-to-end

## Code Change

**Before:**
```typescript
if (response.status === 401 && typeof window !== "undefined") {
  window.location.href = "/cms/login";
  throw new AdminApiError(401, errorData);
}
```

**After:**
```typescript
// 401 is handled by callers (getAuthUser returns null, etc.)
```

## Progress

- [ ] Step 1: Remove 401 redirect
- [ ] Step 2: Verify
- [ ] Step 3: Test login
