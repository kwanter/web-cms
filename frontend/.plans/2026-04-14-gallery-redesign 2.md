# Plan: Gallery Page Redesign — Separate Media Types

Date: 2026-04-14

## Objective

Redesign the `/galeri` page to separate photos from videos using tabs, clean up unnecessary English/technical text, add video-specific rendering (play icon overlay, YouTube embed support), and improve overall UX.

## Affected Files / Areas

- `frontend/src/lib/cms-types.ts` — Add `GalleryItemCard` type with `mediaType` and `embedUrl`; update `GalleryScreenData`
- `frontend/src/lib/cms-mappers.ts` — Pass through `media_type` and `embed_url` from API
- `frontend/src/components/public-pages.tsx` — Update `GalleryScreen` to use new tabbed layout
- `frontend/src/components/gallery-viewer.tsx` — **New** client component with Semua/Foto/Video tabs
- `frontend/src/app/globals.css` — Tab styles, video card overlay, gallery improvements

## Steps

- [ ] 1. Update types in `cms-types.ts`
- [ ] 2. Update mapper in `cms-mappers.ts`
- [ ] 3. Create `GalleryViewer` client component with tabs
- [ ] 4. Update `GalleryScreen` in `public-pages.tsx`
- [ ] 5. Add CSS styles (tabs, video overlay, layout)
- [ ] 6. Update the galeri page component to fetch more items
- [ ] 7. Visual testing and polish

## Decisions & Constraints

- **Client-side filtering**: Tabs filter items already fetched from API. Dataset is small (11 items), no backend changes needed. If dataset grows, add server-side `?media_type=` filter later.
- **No backend changes**: API already returns `media_type` and `embed_url` — just need to use them.
- **Tab labels**: "Semua" (all), "Foto" (images), "Video" (video_upload + youtube_embed) — Indonesian, consistent with site language.
- **Video rendering**: Play icon overlay on thumbnail. YouTube items open embed URL in new tab. Uploaded videos open file URL in new tab.
- **Intro text**: Change from "Featured media" / "Grid foto dan video..." to "Galeri" / brief Indonesian description.
- **No lightbox for now**: Keep it simple. Just visual separation + play icon. Lightbox can be added later.

## Out of Scope

- Backend API changes (filtering, pagination)
- Lightbox / modal for full-size viewing
- YouTube inline embedding (iframe) on the gallery page itself
- Gallery item detail pages
- Admin panel changes
- Pagination (current dataset fits in one page)

## Progress

- [x] 1. Update types in `cms-types.ts` — added `GalleryItemCard` type
- [x] 2. Update mapper in `cms-mappers.ts` — passes through `media_type` and `embed_url`
- [x] 3. Create `GalleryViewer` client component — Semua/Foto/Video tabs with client-side filtering
- [x] 4. Update `GalleryScreen` in `public-pages.tsx` — uses `GalleryViewer` instead of `MediaGrid`
- [x] 5. Add CSS styles — tabs, video play overlay, responsive grid, hover effects
- [x] 6. Backend API: added `per_page` support (default 100 covers all items)
- [x] 7. Visual testing — tabs filter correctly (Semua=11, Foto=10, Video=1), play icon shows on video items

**Bug fix (Step 7b — CSS width constraint):** Gallery grid was 319px instead of full-width (1248px) at 1280px viewport. Root cause: `.gallery-viewer` (a flex-column child inside `.shell-inner`) had no explicit width — in a flex container, `min-width: auto` (default) made it shrink to the intrinsic size of its content. Fix: added `width: 100%; min-width: 0;` to `.gallery-viewer` and `width: 100%` to `.gallery-tabs`. Result: grid expanded from 319px → 1248px.
