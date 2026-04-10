# Plan: Fix Statistics Bugs (Pagination, Sync, Homepage)

**Date:** 2026-04-10

## Objective

Fix three bugs in the statistics feature:
1. CMS admin statistics page — pagination controls hidden when there's only one page
2. Sync from SIPP — route order may cause 405; sync doesn't bust homepage cache
3. Homepage — `limit(6)` in HomepagePayload only returns perdata rows, so pidana tab never appears

## Affected Files

- `frontend/src/app/cms/dashboard/statistics/page.tsx` — pagination conditional
- `backend/routes/api.php` — move sync route before apiResource
- `backend/app/Support/HomepagePayload.php` — increase limit for case statistics
- `backend/app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php` — bust cache after sync

## Steps

- [x] 1. Fix pagination visibility — show range text + per-page selector always (not gated by `totalPages > 1`). Keep page nav buttons conditional.
- [x] 2. Move sync route BEFORE `apiResource` in `api.php` — prevents potential 405 Method Not Allowed from route collision with the store endpoint
- [x] 3. Increase or remove `limit(6)` in `HomepagePayload.php` for `statistics.highlights` — 6 rows only covers perdata, pidana rows (starting at row 23) never load. Change to `limit(40)` to cover both case types (22 perdata + 9 pidana = 31 rows).
- [x] 4. Add cache bust after successful sync in `CaseStatisticController::sync()` — clear `homepage:payload` cache so homepage reflects new data immediately

## Design Decisions

- **Limit 40**: The SIPP returns 31 rows max per month. `limit(40)` gives headroom without loading unnecessary data.
- **Cache bust**: `Cache::forget('homepage:payload')` after sync ensures instant homepage update.
- **Route order**: Moving sync route before apiResource follows the same pattern as `menus/reorder` (line 52).

## Out of Scope

- Fixing SIPP website availability (external dependency)
- Adding per-page selector to other CMS pages (separate task)
