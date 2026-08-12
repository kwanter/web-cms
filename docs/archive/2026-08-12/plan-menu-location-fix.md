# Plan: Fix Menu Location Dropdown Not Showing Selected Value

**Date:** 2026-04-06
**Bug:** Location dropdown in menu edit form doesn't show the selected value.

## Root Cause

**API/Frontend Type Mismatch**

- Backend API returns `menu_location` field (line 23 in MenuResource.php)
- Frontend type `AdminMenu` used `location` field
- When editing, `menu.location` was `undefined` (not `menu_location`)
- The Select dropdown showed placeholder because value didn't match any SelectItem

## Fix Applied

1. Updated `AdminMenu` type: `location` → `menu_location`
2. Updated `AdminMenuFormData` type: `location` → `menu_location`
3. Updated all usages in `menus/page.tsx`:
   - EMPTY_FORM constant
   - openAddDialog function
   - openEditDialog function
   - filteredMenus computation
   - siblings filtering
   - statistics counts
   - Select dropdown value/onChange

## Files Changed

- `frontend/src/lib/cms-admin-types.ts` — Updated AdminMenu and AdminMenuFormData types
- `frontend/src/app/cms/dashboard/menus/page.tsx` — Updated all location references to menu_location

## Verification

- ✅ Lint: 0 errors
- ✅ Tests: 15 passed
