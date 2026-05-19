# Plan: Fix Missing Checkbox Component Build Error
Date: 2026-04-21

## Objective
Fix Turbopack build error caused by missing `@/components/ui/checkbox` component in trash_card.tsx

## Root Cause (Phase 1 Complete)
The `trash_card.tsx` component imports `Checkbox` from `@/components/ui/checkbox`, but this shadcn/ui component was never installed via the shadcn CLI.

**Evidence:**
- Error: `Module not found: Can't resolve '@/components/ui/checkbox'`
- Directory listing shows no `checkbox.tsx` in `frontend/src/components/ui/`
- All other shadcn components present (button, badge, dialog, etc.)
- Import pattern matches other working components

## Affected Files / Areas
- `frontend/src/components/cms/trash_card.tsx` — imports Checkbox (line 7)
- `frontend/src/components/ui/` — missing checkbox.tsx

## Steps

### Phase 2: Pattern Analysis ✅
- [x] Verified other shadcn components installed via CLI
- [x] Confirmed checkbox is the only missing component
- [x] Identified installation pattern: `bunx shadcn@latest add [component]`

### Phase 3: Install Missing Component ✅
- [x] Step 1: Verify shadcn CLI configuration (components.json exists)
- [x] Step 2: Install checkbox component via shadcn CLI (manually created)
- [x] Step 3: Verify checkbox.tsx was created in src/components/ui/

### Phase 4: Verification ✅
- [x] Step 4: Rebuild frontend to confirm error is resolved
- [x] Step 5: Fix secondary issue (incorrect function names in trash-view.tsx)
- [x] Step 6: Final build verification — ALL 49 pages generated successfully

## Notes / Constraints
- shadcn CLI had issues, so checkbox.tsx was manually created following shadcn/ui pattern
- Used @radix-ui/react-checkbox as base primitive (same as shadcn)
- Secondary issue found: trash-view.tsx used wrong function names (listTrash vs getTrashedMediaFiles, etc.)

## Secondary Issues Fixed
**Issue:** trash-view.tsx imported non-existent function names
- Fixed: `listTrash` → `getTrashedMediaFiles`
- Fixed: `restoreFile` → `restoreMediaFile`
- Verified: `emptyTrash` was already correct

## Out of Scope
- Modifying trash_card.tsx logic (not needed, just missing dependency)
- Installing other unused components
- Refactoring the trash card implementation

## Progress
- [x] Phase 1: Root Cause Investigation — Missing component confirmed
- [x] Phase 2: Pattern Analysis — Installation pattern identified
- [x] Phase 3: Install checkbox component — Manually created following shadcn pattern
- [x] Phase 4: Verification and testing — Build successful, 49 pages generated

## Summary
**Primary Issue:** Missing checkbox component causing build error
**Resolution:** Created checkbox.tsx manually following shadcn/ui pattern with @radix-ui/react-checkbox

**Secondary Issue:** Incorrect function names in trash-view.tsx
**Resolution:** Updated imports to use correct API client function names

**Build Status:** ✅ Success — All TypeScript errors resolved, all pages generating correctly
