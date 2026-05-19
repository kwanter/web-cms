# Plan: Make `/maklumat-pelayanan` Production-Ready

## Goal

Fix the public `http://localhost:3000/maklumat-pelayanan` page so it no longer looks like default placeholders. Make it production-ready: polished UI, clear UX, robust fallbacks, accessible document viewing, responsive layout, and admin-managed assets that behave predictably.

Current user-visible problem from screenshot:
- Page shows generic text: `Aset maklumat publik yang dikonfigurasi dari CMS.`
- Main card title feels placeholder: `Penjelasan singkat maklumat pelayanan publik`
- Two large dashed empty document boxes show only `publik` / `informasi`.
- It looks unfinished even though this page is public-facing.

## Current Code Context

Relevant files:
- `frontend/src/app/(public)/maklumat-pelayanan/page.tsx`
- `frontend/src/components/public-pages.tsx`
  - `MaklumatScreen` at lines around 1092+
- `frontend/src/components/maklumat-lightbox.tsx`
- `frontend/src/lib/cms-mappers.ts`
  - `mapMaklumatScreenData(settings)` currently maps `settings.maklumatAssets` with raw labels.
- `frontend/src/lib/cms-types.ts`
  - `MaklumatAsset`, `MaklumatScreenData`
- `frontend/src/app/globals.css`
  - `.viewer-grid`, `.viewer-panel`, `.viewer-image`, `.lightbox-*`, `.maklumat-*` classes
- Admin asset page already exists:
  - `frontend/src/app/cms/dashboard/maklumat-pelayanan/page.tsx`
- Backend settings already expose:
  - `maklumat_publik_image`
  - `maklumat_informasi_image`

Important constraint:
- Public Maklumat should not require posts.
- It should still look production-ready if CMS images are blank/missing.
- Official document images should use `object-fit: contain` when available, not crop.

## Design Target

Current score: ~4/10.
Target: 9/10+.

Production UI direction:
1. Use official court/site visual language: cream, maroon, gold, deep brown.
2. Replace default/dashed empty boxes with deliberate production empty states.
3. Page should explain what Maklumat Pelayanan means, what users can do, and how to access/download/view the documents.
4. If actual document images exist, show them as clean document preview cards with zoom/download/open actions.
5. If images are missing, show polished “Dokumen belum tersedia” cards with an official-style icon/monogram, not dashed broken placeholders.
6. Preserve accessibility: keyboard, focus-visible, dialog labels, no hover-only critical info, responsive 2 → 1 columns.

## Proposed UX Structure

### 1. Page intro/hero

Improve copy from placeholder to real public-facing copy:
- Breadcrumb: `Beranda / Maklumat Pelayanan`
- Title: `Maklumat Pelayanan Publik`
- Description:
  `Komitmen Pengadilan Negeri Tanah Grogot dalam memberikan layanan peradilan yang cepat, sederhana, transparan, akuntabel, dan mudah diakses masyarakat.`

Optional compact info strip below intro:
- `Transparan`
- `Akuntabel`
- `Mudah Diakses`

### 2. Main document section

Replace title:
- From: `Penjelasan singkat maklumat pelayanan publik`
- To: `Dokumen Maklumat Resmi`

Add intro copy inside card:
- `Pilih dokumen untuk melihat versi besar. Dokumen dapat diperbarui dari CMS oleh Admin IT.`

Two production cards:
- `Maklumat Pelayanan`
  - Badge: `Standar Layanan`
  - Description: `Pernyataan komitmen pelayanan pengadilan kepada masyarakat pencari keadilan.`
- `Maklumat Pelayanan Informasi`
  - Badge: `Layanan Informasi Publik`
  - Description: `Komitmen keterbukaan informasi publik dan pelayanan informasi yang bertanggung jawab.`

Actions per card:
- If image exists:
  - Primary: `Perbesar`
  - Secondary link: `Buka dokumen`
- If image missing:
  - Disabled/neutral label: `Menunggu unggahan CMS`
  - Secondary hint: `Admin IT dapat mengunggah dokumen dari dashboard.`

### 3. Helpful guidance section

Add small “Cara menggunakan” panel below documents or beside them:
- `1. Pilih dokumen`
- `2. Perbesar untuk membaca detail`
- `3. Hubungi meja informasi bila membutuhkan bantuan`

CTA link:
- `Hubungi Kami` → `/hubungi-kami`

### 4. Lightbox/Dialog

Improve `MaklumatLightbox`:
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby`
- Close button clear: `Tutup tampilan dokumen`
- Add document title in modal header.
- Add `Buka dokumen di tab baru` link.
- Keep escape/backdrop behavior if feasible; if not, close button is minimum.
- Use `object-fit: contain` and max viewport bounds.

## Data / Mapping Plan

### Update types

`frontend/src/lib/cms-types.ts`

Extend `MaklumatAsset`:
- `id: "publik" | "informasi"`
- `title: string`
- `badge: string`
- `description: string`
- `image: string | null`
- `href: string | null`
- `isConfigured: boolean`

Extend `MaklumatScreenData` if useful:
- `summaryItems?: Array<{ label: string; value: string }>`

### Update mapper

`frontend/src/lib/cms-mappers.ts`

Replace raw `Object.entries(settings.maklumatAssets)` mapping with stable ordered cards:
1. `maklumat_publik_image` → `Maklumat Pelayanan`
2. `maklumat_informasi_image` → `Maklumat Pelayanan Informasi`

Important behavior:
- Always return 2 assets so layout is stable.
- If setting value blank/missing: `image: null`, `href: null`, `isConfigured: false`.
- If setting value exists: resolve via `resolvePublicMedia(...)`, set `isConfigured: true`.
- Do not show dashed placeholders.
- Do not display raw labels `publik` / `informasi` as titles.

## Component Plan

### `MaklumatScreen`

File: `frontend/src/components/public-pages.tsx`

Replace current conditional block:
- Remove generic fallback viewer panels.
- Always render production `MaklumatDocumentGrid` or use upgraded `MaklumatLightbox` that accepts configured/unconfigured assets.

Recommended extraction:
- Keep `MaklumatScreen` simple.
- Move card grid behavior into `MaklumatLightbox` or a new local component.

Structure:
```tsx
<SurfaceCard title="Dokumen Maklumat Resmi">
  <div className="maklumat-page-intro">...</div>
  <MaklumatLightbox assets={data.assets} />
</SurfaceCard>
<aside/section className="maklumat-guidance">...</aside>
```

### `MaklumatLightbox`

File: `frontend/src/components/maklumat-lightbox.tsx`

Change each item from plain `viewer-panel` button to richer card:
- image preview if configured
- official placeholder if missing
- badge/title/description/actions
- disable modal opening when no image exists

Avoid nested interactive elements inside `<button>` if adding links.
Safer card layout:
- `<article>` wrapper
- if configured: `<button type="button">Perbesar</button>`
- if configured: `<a href={asset.href}>Buka dokumen</a>`
- if not configured: `<span className="...">Menunggu unggahan CMS</span>`

## CSS Plan

File: `frontend/src/app/globals.css`

Add/replace scoped classes:
- `.maklumat-page-intro`
- `.maklumat-document-grid`
- `.maklumat-document-card`
- `.maklumat-document-card__preview`
- `.maklumat-document-card__placeholder`
- `.maklumat-document-card__badge`
- `.maklumat-document-card__actions`
- `.maklumat-guidance-card`
- `.maklumat-lightbox-*`

Visual rules:
- Cards: rounded 24px, subtle border/shadow, cream gradient.
- Preview: fixed aspect ratio, min-height, `object-fit: contain`, no dashed border unless explicitly part of placeholder style.
- Placeholder: official monogram/icon centered, not “empty box.”
- Actions: clear 44px min tap target; primary button maroon/gold; secondary text link.
- Responsive: grid 2 columns desktop, 1 mobile.
- Contrast modes: dark/yellow-black support similar to Maklumat homepage cards.
- Reduced motion: disable hover transforms.

## Test Plan (TDD)

### Frontend mapper tests

Update/add in `frontend/src/lib/cms-mappers.home-excerpt.test.ts` or new mapper test:

1. `mapMaklumatScreenData(settings)` always returns 2 assets in fixed order.
2. Missing settings produce `isConfigured=false`, `image=null`, no fallback image that looks fake.
3. Settings values produce resolved `image` / `href` and `isConfigured=true`.
4. Titles are production names, not raw `publik` / `informasi`.

Expected RED before implementation:
- Current mapper returns entries only when settings exist, raw labels, fallback images.

### Component test (optional but recommended)

If existing test setup supports React Testing Library:
- Render `MaklumatLightbox` with one configured and one unconfigured asset.
- Assert configured card has `Perbesar` button.
- Assert unconfigured card shows `Menunggu unggahan CMS` and no open-modal button.

## Verification Plan

Backend:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=test_homepage_payload_exposes_public_maklumat_image_settings
./vendor/bin/pint --test app/Http/Controllers/Api/V1/Admin/SettingController.php database/seeders/DatabaseSeeder.php database/migrations/*maklumat_image_settings.php tests/Feature/PublicApiTest.php
php artisan route:cache
```

Frontend:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- cms-mappers.home-excerpt
bunx eslint 'src/app/(public)/maklumat-pelayanan/page.tsx' 'src/components/maklumat-lightbox.tsx' 'src/components/public-pages.tsx' 'src/lib/cms-mappers.ts' 'src/lib/cms-types.ts' 'src/lib/cms-mappers.home-excerpt.test.ts'
bun run build
```

Browser/visual:
```text
http://localhost:3000/maklumat-pelayanan
```
Manual checks:
- No dashed default/broken placeholders.
- Page reads as official production content.
- If no CMS images: polished official “waiting for upload” cards.
- If CMS images: document preview shows with contain fit.
- Lightbox opens only for configured documents.
- Mobile width: cards stack, no horizontal overflow.
- Keyboard: focus ring visible on buttons/links.

## Risks / Tradeoffs

- Without real official Maklumat images, the page can only show polished placeholders. Production-ready ≠ real document content. Admin should upload actual official assets before launch.
- If we make placeholders too polished, users may think documents exist. Copy must clearly say “Menunggu unggahan CMS” when missing.
- Existing `viewer-*` CSS may be reused elsewhere; prefer new `.maklumat-document-*` scoped classes to avoid regressions.
- Current repo has many uncommitted changes from related work. Before editing, avoid overwriting unrelated files and review diffs carefully.

## Execution Order

1. Add/update mapper tests for `mapMaklumatScreenData` RED.
2. Update `MaklumatAsset` type.
3. Update `mapMaklumatScreenData` to return stable production asset objects.
4. Refactor `MaklumatLightbox` to production document cards + safe dialog.
5. Update `MaklumatScreen` copy and structure.
6. Add scoped CSS.
7. Run targeted tests/lint/build.
8. Browser visual QA at `/maklumat-pelayanan`.
9. If visual still weak, iterate once on CSS only, then re-run build.

## Done Criteria

- Screenshot no longer resembles default placeholders.
- UI score ≥ 9/10 by Refactoring UI/UX heuristics.
- Tests pass.
- Build passes.
- Clear production fallback state for missing CMS images.
- Actual CMS images render correctly when configured.
