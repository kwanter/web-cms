# CMS Maklumat Image Settings Implementation Plan

Goal: Admin can update homepage Maklumat Pelayanan widget images from CMS admin, no code/assets edit needed.

Architecture: Use existing `settings` table + public homepage payload + existing admin upload endpoint. Add/seed public settings keys `maklumat_publik_image` and `maklumat_informasi_image`. Add a dedicated CMS page `/cms/dashboard/maklumat-pelayanan` for admin_it to upload/select image URLs and save settings. Frontend homepage already reads those settings and falls back to `/assets/*` if empty.

Constraints:
- Plan-first done. Wait for user approval before executing.
- TDD required: backend tests first, frontend mapper/UI tests first where practical.
- Preserve current Maklumat widget UI; only make images admin-managed.
- Use public disk/storage URLs, not base64.
- Keep admin_it-only navigation/page.
- Do not break existing generic Settings page.

Files likely touched:
- Backend:
  - `backend/database/seeders/DatabaseSeeder.php` or a focused seeder path if existing pattern exists
  - `backend/app/Support/HomepagePayload.php`
  - `backend/tests/Feature/Api/V1/...` existing homepage/settings tests or new tests
- Frontend:
  - `frontend/src/app/cms/dashboard/layout.tsx`
  - Create `frontend/src/app/cms/dashboard/maklumat-pelayanan/page.tsx`
  - `frontend/src/lib/cms-admin-client.ts` if upload helper response normalization is insufficient
  - Existing `frontend/src/lib/cms-mappers.home-excerpt.test.ts`
  - Optional focused test for new page if existing test infra supports it

Implementation tasks:

1. Baseline discovery
   - Confirm exact settings seed pattern and HomepagePayload behavior.
   - Commands:
     - `cd /Users/macbook/Developer/php/web-cms && git status --short`
     - `cd backend && php artisan test --filter=Setting`
     - `cd frontend && bun run test -- cms-mappers.home-excerpt`

2. Backend RED: public homepage exposes Maklumat image settings
   - Add/extend feature test that creates settings:
     - `maklumat_publik_image=/storage/maklumat/publik.jpg`
     - `maklumat_informasi_image=/storage/maklumat/informasi.jpg`
   - Assert `/api/v1/public/homepage` includes them inside `settings` (signed request if middleware applies).
   - Run specific test → must fail if settings are not public/seeded/exposed.

3. Backend GREEN: seed/public settings
   - Add settings rows with group e.g. `homepage` or `maklumat`:
     - key `maklumat_publik_image`, public true, default `/assets/quick-maklumat.jpg` or empty fallback-safe value
     - key `maklumat_informasi_image`, public true, default `/assets/quick-informasi-perkara.jpg` or empty fallback-safe value
   - Ensure SettingController update can save these string URL values safely.
   - If missing from homepage payload because only public settings are emitted, mark `is_public=true`.
   - Run backend test → pass.

4. Frontend RED: mapper keeps using settings over assets
   - Existing mapper test already checks settings. Tighten if needed:
     - assert first card image exactly resolves CMS storage image
     - assert second card image exactly resolves CMS storage image
   - Run `bun run test -- cms-mappers.home-excerpt` → pass or fail before implementation if regression.

5. Admin page implementation
   - Add route: `/cms/dashboard/maklumat-pelayanan`.
   - UI shape:
     - Hero/title: `Maklumat Pelayanan`
     - 2 cards/sections:
       1. `Maklumat Pelayanan`
       2. `Maklumat Pelayanan Informasi`
     - Each section:
       - current preview image
       - file input accept `image/*`
       - text input for image URL/path (advanced fallback)
       - upload button or auto-upload on select
       - save button / save all
       - helper text: recommended ratio/size, stored as public URL/path
   - Logic:
     - fetch `admin/settings`
     - flatten current values
     - use `adminUploadImage(file)` to upload selected image
     - normalize response to path/URL usable by public mapper (`url`, `path`, or `data.url` depending existing response)
     - call `adminUpdateSettings({ maklumat_publik_image, maklumat_informasi_image })`
     - show success/error states
   - Security/UX:
     - no raw HTML
     - no arbitrary script URL rendering
     - image preview only if starts `/`, `http://`, `https://`
     - disable controls while uploading/saving

6. Admin nav
   - Add item in `frontend/src/app/cms/dashboard/layout.tsx`:
     - href `/cms/dashboard/maklumat-pelayanan`
     - label `Maklumat Pelayanan`
     - roles `["admin_it"]`
     - icon simple image/card svg path
   - Keep near `Aksesibilitas`/`Pengaturan` or content settings section.

7. Optional backend validation hardening
   - In `SettingController::normalizeValue`, for keys `maklumat_publik_image` and `maklumat_informasi_image`, validate string URL/path:
     - allow empty/null
     - allow relative paths beginning `/storage/` or `/assets/`
     - allow http(s) if already used elsewhere
     - reject `javascript:` and overly long values
   - Add backend validation tests if implemented.

8. Verification
   - Backend:
     - `cd backend && php artisan test --filter=Setting`
     - `cd backend && php artisan test --filter=Homepage`
     - `cd backend && ./vendor/bin/pint --test`
     - `cd backend && php artisan route:cache`
   - Frontend:
     - `cd frontend && bun run test -- cms-mappers.home-excerpt public-chrome home-tabs`
     - `cd frontend && bunx eslint 'src/app/cms/dashboard/maklumat-pelayanan/page.tsx' 'src/app/cms/dashboard/layout.tsx' src/lib/cms-mappers.ts src/lib/cms-mappers.home-excerpt.test.ts --format stylish`
     - `cd frontend && bun run build`
   - Manual sanity if dev servers are available:
     - upload image in CMS page
     - save
     - reload homepage
     - widget displays new images

Acceptance criteria:
- Admin has CMS menu `Maklumat Pelayanan`.
- Admin can upload/update both widget images.
- Saved images persist through settings API.
- Public homepage Maklumat widget uses saved settings before assets fallback.
- If settings blank/invalid, existing asset fallback still works.
- Tests/lint/build pass or baseline warnings are explicitly separated.

Risk controls:
- Do not store images in `frontend/public/assets` from admin.
- Do not introduce a new DB table unless settings cannot support this.
- Do not make page accessible to non-admin_it.
- Do not remove existing assets fallback.
