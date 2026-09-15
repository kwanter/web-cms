# Plan: Menu editor — pick existing Halaman instead of typing the URL

Date: 2026-09-15

## Objective

In the admin menu editor (`/cms/dashboard/menus`), the admin can choose an existing
published **halaman** from a dropdown; the URL fills automatically as `/halaman/{slug}`.
Manual URL entry remains available for custom/external links.

## Established facts (verified in code)

- `menus` table already has `link_type` (enum `post|page|route|external`) and
  `linked_post_id` (FK → posts, `nullOnDelete`). `MenuResource` returns both and
  `MenuContractTest` pins them. `MenuController::store/update` already validate
  `link_type` + `linked_post_id` (`exists:posts,id`). **The backend data model is
  ready — the UI just never sends these fields.**
- Public navigation (`HomepageService::serializeMenu` → `/api/v1/public/navigation`)
  serves `menu.url` verbatim and ignores `linked_post_id` → the `url` column must
  stay populated and correct. The picker therefore fills `url` client-side and sends
  `link_type:'page'` + `linked_post_id` as metadata for future server-side resolution.
- `GET /api/v1/admin/pages` hardcodes `paginate(15)` with no `per_page` param → a
  picker would silently truncate at 15 pages. Add a clamped `per_page` (1–100,
  default 15, behavior unchanged for existing consumers).
- Existing client helper fits: `adminList("admin/pages", { status: "published", per_page: 100 })`.
  `AdminPost` has `id/title/slug/status`.
- Public page route prefix is `/halaman/[slug]` (confirmed in `frontend/src/app/(public)/halaman/`).

## Changes

1. **Backend** `backend/app/Http/Controllers/Api/V1/Admin/PostController.php`
   - `index()`: honor `per_page` clamped to 1..100, default 15 (additive param).
   - Test pin in `backend/tests/Feature/Api/V1/Admin/PageCrudTest.php`.
2. **Frontend types** `frontend/src/lib/cms-admin-types.ts`
   - `AdminMenu`: add `link_type: string | null`, `linked_post_id: number | null`
     (aligns the hand-maintained mirror with what MenuResource already returns).
   - `AdminMenuFormData`: add optional `link_type?`, `linked_post_id?`.
3. **Helpers** `frontend/src/lib/menu-utils.ts`
   - `pageHref(slug)` → `/halaman/${slug}`.
   - `buildPagePickerOptions(pages)` → published-only, title-sorted `{value,label}[]`.
   - Tests in `frontend/src/lib/menu-utils.test.ts`.
4. **UI** `frontend/src/app/cms/dashboard/menus/page.tsx`
   - New "Tautan dari Halaman" Select above the URL field (lazy-loaded on dialog open).
   - Selecting a page sets `url = pageHref(slug)`, `link_type:'page'`, `linked_post_id`.
   - Editing the URL text manually clears `link_type`/`linked_post_id` (manual wins).
   - Helper text under URL while a page is linked; edit dialog prefills the picker.

## Risks

- If a page slug changes later, the stored `url` goes stale (public nav reads `url`,
  not the link). Same exposure as manual entry today; `linked_post_id` is now stored
  so server-side resolution can supersede this later.
- Picker ceiling 100 pages (clamp) — beyond that, manual URL still works.
- Pre-existing (out of scope): the dialog's "Icon" field is silently dropped by the
  backend (no `icon` in fillable/validate).

## Verification

- `cd backend && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse`
- `php artisan test --filter="PageCrudTest|MenuCrudTest|MenuContractTest"`
- `cd frontend && npm run typecheck && npx vitest run src/lib/menu-utils.test.ts`
- Full `npm run test` if time allows.

## Rollback

Revert the commits. No migration, no wire-shape change, no data touch.
