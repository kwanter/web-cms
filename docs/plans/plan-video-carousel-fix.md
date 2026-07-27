# Plan — Video Carousel Responsive Fix

## Objective
Fix mobile horizontal layout overflow caused by `.video-carousel` expansion.

## Affected Modules
- `frontend/src/app/globals.css` (specifically around `.video-carousel` class styles)

## Steps
1. Add responsive limits `max-width: 100%` and `min-width: 0` to `.video-carousel`.
2. Add `max-width: 100%` to `.video-carousel__player iframe`.
3. Add `min-width: 0` to `.video-carousel__rail-wrapper` or `.video-carousel__rail` if needed to allow horizontal scrolling of thumbnails without expanding parent width.
4. Verify layout width on mobile viewport (`375px`) in headless Chrome.

## Verification
- Headless Chrome test checking `document.documentElement.scrollWidth <= window.innerWidth` on mobile viewport.
