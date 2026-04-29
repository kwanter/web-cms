Plan: Public Post & Page UI Redesign

Objective
Redesign NewsDetailScreen and StaticPageScreen to look editorial, warm, and distinctive — not generic template UI.

Aesthetic Direction: "Editorial Indonesian Court"
Dignified, warm, characterful. Like a well-designed legal gazette or cultural magazine.

Typography
- Headings: Playfair Display (serif, editorial authority)
- Body: Source Serif 4 (readable, warm serif)
- Meta/labels: system sans-serif (contrast)

Files to Modify
1. `frontend/src/components/public-pages.tsx` — NewsDetailScreen, StaticPageScreen, ScreenIntro, MetaList, SurfaceCard
2. `frontend/src/app/globals.css` — article body styles, typography, animations

New Files
1. `frontend/src/components/reading-progress.tsx` — scroll progress bar for articles

Phases

Phase 1: CSS Foundation
1. Add Google Fonts import (Playfair Display, Source Serif 4) to globals.css
2. Define CSS custom properties for article typography (--font-heading, --font-body, --text-article, --text-meta)
3. Add `.article-body` styles — proper prose: line-height 1.7, paragraph spacing, drop cap on first paragraph, blockquote styling, image treatment
4. Add `.screen-intro` styles — editorial header with decorative accent line
5. Add `.meta-list` styles — refined labels with dot separators
6. Add keyframe animations — fade-in-up for screen entrance, subtle scale on hero image

Phase 2: Component Refinement
7. Refactor NewsDetailScreen — editorial layout: full-width hero, reading-progress bar, article-body class, related items grid with card hover effects
8. Refactor StaticPageScreen — centered reading column, subtle decorative header, proper content hierarchy
9. Refactor ScreenIntro — large serif heading, thin gold accent underline, subtitle in muted tone
10. Refactor MetaList — inline layout with dot separators, label/label-value contrast, date formatting

Phase 3: Polish
11. Add reading-progress.tsx — thin gold progress bar at top during scroll
12. Add hover states to LinkList items and DataRows
13. Add subtle entrance animations on mount

Notes / Constraints
- Must work mobile-first (public site viewed heavily on mobile)
- Keep existing data flow — only change rendering/CSS
- No new dependencies except Google Fonts
- Maintain warm palette: brand-deep (#6b1111), brand-gold (#d67610), cream bg (#ece7e0)

Out of Scope
- Public chrome (header/footer/nav) — not changing
- Listing screens (NewsListingScreen, etc.) — separate task
- CMS dashboard — admin side not affected
