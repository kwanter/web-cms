# Plan: Redesign `/berita` News Listing

## Objective
Redesign `NewsListingScreen` to match the editorial Indonesian court aesthetic already established on detail pages. Fix the messy layout, remove double-nesting, add visual hierarchy with a featured hero card and editorial grid.

## Aesthetic Direction
**Editorial Magazine / Indonesian Court** — warm tones, serif display headings, gold accents, generous whitespace, asymmetric grid for featured content.

## Affected Files
- `src/components/public-pages.tsx` — `NewsListingScreen`, `LinkList` (grid variant)
- `src/app/globals.css` — new `.listing-*` styles, update `.featured-story`

## Steps

### 1. Create Featured Hero Card
Replace the current `SurfaceCard > featured-story` with a standalone editorial hero:
- Full-width card with left-aligned text, no SurfaceCard wrapper
- Serif heading, eyebrow badge, meta line, gold underline
- Inline CTA link (not pushed to far right)
- Subtle warm gradient background, no heavy border

### 2. Redesign Article Grid Cards
Replace the flat `SurfaceCard > card-grid > list-card` nesting with:
- Remove SurfaceCard wrapper entirely
- Each card: vertical layout with thumbnail area (placeholder), title, description, meta
- Hover: subtle lift + border color shift (gold accent)
- 2-column grid on desktop, 1-column on mobile
- Cards get editorial styling: serif titles, warm background, thin border

### 3. Replace Pagination Placeholder
- Replace dashed "Pagination backend aktif" box with a minimal text note
- Style as muted, centered text — not a card

### 4. Update `LinkList` Grid Variant
- Add `variant="editorial"` to `LinkList` that renders vertical cards
- Keep existing `variant="grid"` untouched (used elsewhere)
- New editorial cards include thumbnail placeholder div

### 5. CSS Additions (globals.css)
New classes under `.listing-` namespace:
- `.listing-hero` — featured story card
- `.listing-grid` — 2-column editorial grid
- `.listing-card` — individual article card (vertical, with thumbnail area)
- `.listing-card__thumb` — placeholder thumbnail area
- `.listing-card__title` — serif heading
- `.listing-card__meta` — muted meta line
- `.listing-footer` — pagination area

## Notes / Constraints
- Must not break other listing screens that use `LinkList variant="grid"` (pengumuman, liputan, etc.)
- Mobile-first: single column on <760px
- Fonts come from `next/font` CSS variables, not CSS @import
- No new dependencies

## Out of Scope
- Actual pagination logic (backend not ready)
- Image thumbnails (API doesn't return thumbnails for list items yet)
- Other listing screens redesign
