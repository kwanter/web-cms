# Plan: Prestasi Page Redesign — Certificate Gallery Grid

## Objective
Replace generic listing layout with a visual certificate gallery grid.

## Steps
1. Add `.prestasi-grid` CSS in globals.css — responsive grid + card styles
2. Rewrite `AchievementScreen` in public-pages.tsx — grid with image cards
3. Update prestasi/page.tsx — fix title, description, remove dev notes
4. Type-check and verify

## Files
- `src/app/globals.css` — add prestasi grid styles
- `src/components/public-pages.tsx` — rewrite AchievementScreen
- `src/app/(public)/prestasi/page.tsx` — update props

## Out of Scope
- Detail page changes
- New API endpoints
