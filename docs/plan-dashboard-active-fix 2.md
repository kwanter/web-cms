# Plan: Fix Dashboard Menu Always Active

**Date:** 2026-04-06
**Bug:** Dashboard menu always shows as active even when on other pages.

## Root Cause

Path mismatch in active state logic:

```typescript
// OLD (buggy)
const isActive =
  item.href === "/dashboard"  // Checks "/dashboard" but nav item is "/cms/dashboard"
    ? pathname === "/dashboard"
    : pathname.startsWith(item.href);
```

- Dashboard nav item: `href = "/cms/dashboard"`
- Code checks: `item.href === "/dashboard"` → FALSE
- Falls through to: `pathname.startsWith("/cms/dashboard")` → TRUE for ALL sub-pages
- Result: Dashboard always active

## Fix Applied

Simplified active state logic:

```typescript
// NEW (fixed)
const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
```

Now correctly matches:
- Exact path: `/cms/dashboard` → active
- Sub-pages: `/cms/dashboard/posts` → posts active, dashboard NOT active

## Files Changed

- `frontend/src/app/cms/dashboard/layout.tsx` — Fixed active state logic

## Verification

- ✅ Lint: 0 errors
- ✅ Tests: 15 passed
