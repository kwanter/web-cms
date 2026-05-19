# Plan: Pengantar Ketua public page

## Goal

Create a production-ready `/halaman/pengantar-ketua` public page so the existing homepage `Pengantar Ketua` CTA no longer lands on an empty/missing page.

## Current context

- Homepage settings already point `ketua_greeting_href` to `/halaman/pengantar-ketua`.
- Existing public route exists: `frontend/src/app/(public)/halaman/[slug]/page.tsx` → `getPage(slug)` → `StaticPageScreen`.
- Backend public route exists: `GET /api/v1/public/pages/{post:slug}`; it only serves `post_type=page` + `status=published`.
- Static pages use `Post` rows with `post_type = page`.
- Current generic static page UI is functional but plain: `StaticPageScreen` renders `ScreenIntro`, `MetaList`, `article-body`.
- There is no discovered dedicated `/pengantar-ketua` page component or seeded page content yet.
- Homepage Ketua widget lessons:
  - use institutional placeholder if no real photo exists;
  - avoid duplicate role/name;
  - keep concise official copy;
  - verify visually, not only build/tests.

## Proposed approach

Use the existing CMS page infrastructure instead of creating a separate hardcoded frontend route. Seed/ensure a published CMS page with slug `pengantar-ketua`, then lightly enhance the static page presentation for this page only.

Reason: one canonical content source, editable later via CMS/Filament, matches current `/halaman/[slug]` architecture, minimizes custom routing risk.

## Implementation steps

1. Backend: add deterministic seed migration for the page
   - Add migration, e.g. `backend/database/migrations/YYYY_MM_DD_HHMMSS_seed_pengantar_ketua_page.php`.
   - Upsert `posts` row by `slug = pengantar-ketua` + `post_type = page`.
   - Fields:
     - `title`: `Pengantar Ketua Pengadilan Negeri Tanah Grogot`
     - `slug`: `pengantar-ketua`
     - `post_type`: `page`
     - `status`: `published`
     - `type_category`: `null`
     - `excerpt`: concise official summary.
     - `content`: polished HTML, no fake personal name/photo.
     - `author_id`: first admin user if available; fallback first user. If migration may run before users exist, create page in `DatabaseSeeder` too or use nullable-safe behavior based on schema.
     - `published_at`: `now()` if missing.
   - `down()` should remove only the seeded page by slug/post_type if safe, or leave content if local edits likely. Prefer conservative rollback only if unchanged.

2. Backend: mirror in seeder
   - Update `backend/database/seeders/DatabaseSeeder.php` to include/ensure the same page for fresh installs.
   - Avoid duplicate row: use `updateOrCreate`.
   - Keep copy in one helper/private array if clean enough; otherwise ensure migration + seeder content stay identical.

3. Backend tests
   - Add feature test in `backend/tests/Feature/PublicApiTest.php`:
     - seed/create a published page with slug `pengantar-ketua` or rely on migration fixture depending test style;
     - signed `GET /api/v1/public/pages/pengantar-ketua` returns 200;
     - JSON has `page.slug`, `page.post_type = page`, `page.status = published`, title contains `Pengantar Ketua`.
   - Add negative guard if not already covered: draft page returns 404.

4. Frontend mapper: add page variant metadata
   - Update `frontend/src/lib/cms-types.ts`:
     - extend `StaticPageScreenData` with optional `variant?: "default" | "ketua"` and optional `heroImage?: string | null` if useful.
   - Update `frontend/src/lib/cms-mappers.ts`:
     - if `page.slug === "pengantar-ketua"`, set `variant: "ketua"`.
     - breadcrumb can remain `Beranda / Halaman`, or better `Beranda / Pengantar Ketua`.
     - description: use page excerpt; no generic meta fallback if official excerpt exists.
     - meta labels: for this page, avoid noisy `Slug`; use `Diperbarui` + `Sumber`/`Halaman Resmi`.

5. Frontend component: dedicated polished layout inside `StaticPageScreen`
   - In `frontend/src/components/public-pages.tsx`, branch on `data.variant === "ketua"`.
   - Design:
     - `ScreenIntro` title + official description.
     - Institutional profile card before article:
       - placeholder seal/initials `PN / Tanah Grogot` unless future image provided.
       - label `Sambutan Pimpinan`.
       - name line avoids duplicate role issue.
     - Article content remains sanitized HTML via `sanitizeHtml`.
     - CTA row: `Kembali ke Beranda` + maybe `Hubungi Kami`.
   - Accessibility:
     - preserve one `<h1>` from `ScreenIntro`.
     - profile card uses `<section aria-label="Informasi Ketua Pengadilan">` or similar.
     - no hover-only info; keyboard-visible links.

6. Frontend CSS
   - Update `frontend/src/app/globals.css` with `.ketua-page-*` classes.
   - Follow Refactoring UI:
     - constrained text width ~65ch;
     - clear hierarchy: heading/title dark, labels muted uppercase;
     - generous section gaps 24/32/48;
     - subtle surface card, not loud shadows;
     - mobile: single-column, image/placeholder centered.
   - Add contrast/high-contrast compatibility beside existing page CSS if project has contrast-mode selectors.

7. Navigation/menu check
   - If public nav is DB-driven via Menus/MenuItems, inspect actual menu schema before implementation.
   - If missing from main nav, add seeded menu item under appropriate group only after confirming current menu structure. Candidate label: `Pengantar Ketua`, URL `/halaman/pengantar-ketua`.
   - Avoid blindly modifying Filament admin navigation; user asked page readiness, not admin menu, unless implementation reveals public nav needs it.

8. Validation
   Backend:
   ```bash
   cd /Users/macbook/Developer/php/web-cms/backend
   php artisan test --filter=PublicApiTest
   ./vendor/bin/pint --test database/migrations/*pengantar* database/seeders/DatabaseSeeder.php tests/Feature/PublicApiTest.php
   ```

   Frontend:
   ```bash
   cd /Users/macbook/Developer/php/web-cms/frontend
   bun run test -- public-pages
   bunx eslint "src/components/public-pages.tsx" "src/lib/cms-mappers.ts" "src/lib/cms-types.ts" "src/app/(public)/halaman/[slug]/page.tsx"
   bun run build
   ```

   Visual smoke:
   - Start backend + frontend if needed.
   - Visit `/halaman/pengantar-ketua`.
   - Confirm:
     - no 404;
     - page title clear;
     - official greeting content visible;
     - no duplicate name/role oddity;
     - no fake/unrelated image;
     - mobile layout clean;
     - high contrast/readability OK.

## Files likely to change

Backend:
- `backend/database/migrations/*_seed_pengantar_ketua_page.php`
- `backend/database/seeders/DatabaseSeeder.php`
- `backend/tests/Feature/PublicApiTest.php`

Frontend:
- `frontend/src/lib/cms-types.ts`
- `frontend/src/lib/cms-mappers.ts`
- `frontend/src/components/public-pages.tsx`
- `frontend/src/components/public-pages.test.tsx`
- `frontend/src/app/globals.css`

Maybe, only after schema inspection:
- `backend/database/migrations/*_seed_pengantar_ketua_menu_item.php`
- `backend/database/seeders/DatabaseSeeder.php` menu section

## Official draft copy

Suggested content direction, to be refined during implementation:

- Title: `Pengantar Ketua Pengadilan Negeri Tanah Grogot`
- Excerpt: `Sambutan resmi Ketua Pengadilan Negeri Tanah Grogot mengenai komitmen pelayanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.`
- Body sections:
  1. `Assalamu’alaikum warahmatullahi wabarakatuh.`
  2. welcome to official site;
  3. commitment to transparent, accountable, professional, integrity-based court service;
  4. website as channel for information: perkara, layanan, publikasi, activities;
  5. public feedback welcomed;
  6. closing thanks.

No real Ketua name/photo unless user supplies authoritative data.

## Risks / tradeoffs

- If production already has a manually edited page with same slug, migration must not overwrite human content blindly. Use conservative `updateOrCreate` only for missing fields or detect unchanged seeded content.
- If `author_id` is required and no users exist during migration, migration may fail. Need schema check before execution.
- Public menu schema may differ from assumptions. Inspect before adding menu item.
- Official copy must be institutionally neutral; avoid invented names, quotes, or promises beyond public-service norms.

## Open questions for execution

1. Do you have the real Ketua name/photo to include? If not, implement institutional placeholder only.
2. Should `Pengantar Ketua` be added to the public navigation menu, or only reachable from homepage widget + direct URL?
3. Should content be seeded only once, or forcibly synced from code on every deploy?

Recommended default if no answer: no invented name/photo; add page content; add public menu item only if existing menu architecture clearly supports safe seeding; never overwrite edited production content.
