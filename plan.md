# Plan: Add Pagination Controls to Statistik Perkara CMS CRUD

**Date:** 2026-04-10

## Objective

The statistics page already has server-side pagination (15 per page), but the UI lacks controls for **page size** and **direct page jumping**. This plan adds both.

## Affected Files / Areas

- `frontend/src/app/cms/dashboard/statistics/page.tsx` — add per-page selector + page number display

## Steps

- [ ] 1. Add `perPage` state, default 15
- [ ] 2. Add page size `<select>` (15, 30, 50, 100) in the pagination bar
- [ ] 3. Pass `per_page` to `adminList()`, update state on change, reset `page` to 1
- [x] 4. Show "Menampilkan X–Y dari Z" range text alongside "Halaman N dari N"

## Design Decisions

- **Per-page options:** 15, 30, 50, 100 — covers light → heavy data views
- **Range text:** "Menampilkan 1–15 dari 47" gives users spatial context
- **Reset on per_page change:** Changing page size resets to page 1 to avoid empty pages
- **No backend change:** `paginate(15)` on the backend already supports `per_page` query param natively in Laravel

## Out of Scope

- Full-text search filters (already exist via `search` param)
- Export to CSV/PDF