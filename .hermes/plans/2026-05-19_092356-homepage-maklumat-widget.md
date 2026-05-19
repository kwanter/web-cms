# Plan: Homepage Maklumat Pelayanan Widget

## Goal

Add a polished homepage widget between:

1. `Topik Terkini`
2. new `Maklumat Pelayanan` + `Maklumat Pelayanan Informasi` widget
3. `Jadwal Sidang Terkini`

The widget must be visually strong, clear, responsive, accessible, and use the existing CMS-managed maklumat assets where possible.

## Current Findings

Current homepage structure already has this placement in:

- `frontend/src/components/public-pages.tsx`

Current order:

```tsx
<SurfaceCard title="Topik Terkini">
  <HomeTabs tabs={data.latestTopicTabs} />
</SurfaceCard>

{data.maklumatCards.length > 0 && (
  <SurfaceCard title="Maklumat Pelayanan">
    <MaklumatCards cards={data.maklumatCards} />
  </SurfaceCard>
)}

<SurfaceCard title="Jadwal Sidang Terkini" compact>
  <JadwalSidangWidget />
</SurfaceCard>
```

But current widget is based on latest posts from category `maklumat`:

- `frontend/src/app/(public)/page.tsx` calls `getLatestMaklumatPosts(2)`.
- `frontend/src/lib/cms-client.ts` gets posts via `getPosts("maklumat")`.
- `frontend/src/lib/cms-mappers.ts` maps those posts to `maklumatCards`.

Existing site settings already expose image assets:

- `settings.maklumatAssets.publik` from `maklumat_publik_image`
- `settings.maklumatAssets.informasi` from `maklumat_informasi_image`

Relevant current component:

- `MaklumatCards` exists in `frontend/src/components/public-pages.tsx`, but it only shows image + title overlay.

## Interpretation / Desired End State

Implement this as a dedicated homepage service-announcement widget, not just latest post cards.

Two official cards:

1. `Maklumat Pelayanan`
   - source image: `settings.maklumatAssets.publik`
   - fallback: `/assets/quick-maklumat.jpg`
   - href: `/maklumat-pelayanan`
   - purpose: public service pledge / court service standard

2. `Maklumat Pelayanan Informasi`
   - source image: `settings.maklumatAssets.informasi`
   - fallback: `/assets/quick-informasi-perkara.jpg` or another existing info-themed asset
   - href: `/maklumat-pelayanan`
   - purpose: information service pledge / information transparency

Keep latest `maklumat` posts available only as optional fallback if no setting images exist, but the primary homepage widget should always be these two official cards.

## UI / UX Direction: 10/10 Target

### Visual hierarchy

- Section title: `Maklumat Pelayanan`
- Short subtitle: `Komitmen layanan peradilan dan keterbukaan informasi bagi masyarakat.`
- Two cards in a 2-column grid on desktop/tablet, stacked on mobile.
- Each card has:
  - image/document preview area
  - small badge (`Standar Layanan`, `Layanan Informasi`)
  - title
  - one-sentence description
  - clear CTA: `Lihat maklumat`

### Interaction

- Whole card clickable via `<a>`.
- Also display CTA text with arrow for scanability.
- Hover/focus: subtle lift + ring, not excessive animation.
- Keyboard: focus-visible style.
- Mobile tap target: card area comfortably large.

### Accessibility

- Use semantic section/card markup.
- Image alt text specific:
  - `Maklumat Pelayanan Pengadilan Negeri Tanah Grogot`
  - `Maklumat Pelayanan Informasi Pengadilan Negeri Tanah Grogot`
- Do not rely on color alone; badges + titles distinguish cards.
- Maintain contrast AA.
- Respect reduced motion.

### Responsive behavior

- Desktop: 2 cards side-by-side.
- Tablet: 2 cards if width allows, else stacked.
- Mobile: single column, image ratio remains stable, text stays readable.
- Use `min-width: 0`, `overflow-wrap: anywhere` where needed.

## Data Model Plan

Add/adjust frontend view model:

- Add or refine `MaklumatCard` shape if needed:

```ts
export type MaklumatCard = {
  id: string | number;
  title: string;
  description?: string;
  image: string;
  href: string;
  badge?: string;
  cta?: string;
};
```

Current `MaklumatCard` likely already exists in `cms-types.ts`; extend it only if needed.

Mapper behavior in `frontend/src/lib/cms-mappers.ts`:

- Create helper `mapHomepageMaklumatCards(settings, maklumatPosts?)`.
- Prefer fixed setting-driven official cards.
- Use `resolvePublicMedia()` / `resolveCmsAssetUrl()` consistently with existing asset helpers.
- If no assets/settings found, still render two fallback cards with local assets so widget does not disappear.

Example card payload:

```ts
[
  {
    id: "pelayanan",
    title: "Maklumat Pelayanan",
    badge: "Standar Layanan",
    description: "Komitmen memberikan layanan peradilan yang cepat, sederhana, transparan, dan akuntabel.",
    image: resolvePublicMedia(settings?.maklumat_publik_image, "/assets/quick-maklumat.jpg"),
    href: "/maklumat-pelayanan",
    cta: "Lihat maklumat",
  },
  {
    id: "informasi",
    title: "Maklumat Pelayanan Informasi",
    badge: "Layanan Informasi",
    description: "Komitmen keterbukaan informasi publik melalui layanan yang mudah diakses dan bertanggung jawab.",
    image: resolvePublicMedia(settings?.maklumat_informasi_image, "/assets/quick-informasi-perkara.jpg"),
    href: "/maklumat-pelayanan",
    cta: "Lihat informasi",
  },
]
```

## Implementation Steps

### Phase 1 — Tests first

Add/update frontend tests.

Likely file:

- create `frontend/src/components/home-maklumat-widget.test.tsx`

or extend existing public/home test if present.

Test cases:

1. Renders two official cards from provided data:
   - `Maklumat Pelayanan`
   - `Maklumat Pelayanan Informasi`
   - both links point to `/maklumat-pelayanan`
   - both image alt texts exist

2. Mapper returns default two cards even without posts/settings:
   - call `mapHomeScreenData(null)`
   - expect `maklumatCards` length 2
   - expect official titles

3. Mapper uses setting images when present:
   - provide fake homepage settings with `maklumat_publik_image`, `maklumat_informasi_image`
   - expect resulting cards use those resolved URLs.

Run RED:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- home-maklumat
# or targeted mapper/component tests, depending filename
```

### Phase 2 — Mapper/data changes

Modify:

- `frontend/src/lib/cms-types.ts`
- `frontend/src/lib/cms-mappers.ts`

Tasks:

- Extend `MaklumatCard` type with optional `badge` and `cta` if missing.
- Replace `maklumatCards: (maklumatPosts ?? []).map(mapMaklumatCard)` with a setting-driven helper.
- Keep `maklumatPosts` param for backward compatibility/fallback if useful, but do not rely on it for the homepage widget.

Potential simplification:

- `frontend/src/app/(public)/page.tsx` can stop fetching `getLatestMaklumatPosts(2)` after mapper no longer needs latest posts.
- However, to minimize risk, keep it during first implementation unless tests prove it unnecessary.
- Best cleanup: remove extra API call if it becomes unused.

### Phase 3 — Component redesign

Modify:

- `frontend/src/components/public-pages.tsx`

Refactor current `MaklumatCards` into a more complete widget:

- Rename internal function if desired: `MaklumatServiceWidget` or keep `MaklumatCards` to reduce churn.
- Add section header copy inside card body or use `SurfaceCard` title + inner subtitle.
- Render card content:
  - badge
  - image
  - title
  - description
  - CTA row

Keep placement exactly between `Topik Terkini` and `Jadwal Sidang Terkini`.

### Phase 4 — CSS polish

Modify:

- `frontend/src/app/globals.css`

Add/update scoped classes:

- `.maklumat-cards`
- `.maklumat-card`
- `.maklumat-card__media`
- `.maklumat-card__image`
- `.maklumat-card__content`
- `.maklumat-card__badge`
- `.maklumat-card__title`
- `.maklumat-card__description`
- `.maklumat-card__cta`

Design details:

- Warm court-brand palette: maroon/gold/cream.
- Card background: subtle gradient, border, shadow.
- Image area: `aspect-ratio: 16 / 10` or `4 / 3`, object-fit contain/cover depending image quality.
- If maklumat image is a poster/document, prefer `object-fit: contain` with soft background to avoid cropped text.
- Use overlay only lightly; do not obscure document text.
- Avoid current heavy image overlay title if it hides document content.

### Phase 5 — Verification

Run:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- home-maklumat
bun run test -- cms-mappers
bunx eslint src/components/public-pages.tsx src/lib/cms-mappers.ts src/lib/cms-types.ts "src/**/*.test.tsx" --format stylish
bun run build
```

If full lint includes unrelated baseline debt, report touched-file lint separately.

Manual visual QA after implementation:

- Desktop: widget sits between `Topik Terkini` and `Jadwal Sidang Terkini`.
- Mobile: cards stack, no horizontal overflow.
- Image/poster content readable; no clipped critical text.
- Links clickable; keyboard focus visible.
- Contrast OK in normal/high/dark/yellow-black accessibility modes.

Browser QA snippet:

```js
document.scrollingElement.scrollWidth <= document.documentElement.clientWidth
[...document.querySelectorAll('.maklumat-card')].map((el) => el.getBoundingClientRect().toJSON())
```

## Files Likely To Change

- `frontend/src/components/public-pages.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/lib/cms-types.ts`
- `frontend/src/lib/cms-mappers.ts`
- `frontend/src/lib/cms-mappers.*.test.ts` or new test file
- possibly `frontend/src/app/(public)/page.tsx` if removing extra `getLatestMaklumatPosts(2)` call

No backend changes expected because the needed settings already exist in the homepage/settings payload.

## Risks / Pitfalls

1. Current widget already exists but is post-driven.
   - Do not accidentally duplicate two Maklumat sections.
   - Replace/enhance the existing one.

2. Maklumat poster images may contain text.
   - Avoid aggressive crop/overlay.
   - Prefer contain-fit or document-style frame.

3. Existing local worktree has many unrelated changes.
   - Touch only planned files.
   - Do not run broad formatting over the repo.

4. Homepage API cache may hide changes in development if backend setting changes are tested.
   - Frontend-only fallback cards avoid dependency on cache.

5. Next/Image remote URLs may require existing config support.
   - Use same resolver/helper patterns already used by homepage images.

## Definition of Done

- Homepage renders a two-card Maklumat widget between `Topik Terkini` and `Jadwal Sidang Terkini`.
- Cards are official, static/setting-driven:
  - `Maklumat Pelayanan`
  - `Maklumat Pelayanan Informasi`
- Uses CMS image settings when present, good fallback when absent.
- UI is polished, readable, responsive, accessible.
- Tests cover mapper + rendering behavior.
- Targeted tests/lint/build pass.
