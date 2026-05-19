# Homepage Ketua Greeting Widget Plan

Goal: Add a homepage widget under `Aplikasi Publik` showing `Sambutan/Pengantar Ketua Pengadilan Negeri`, inspired by the attached chairperson greeting screenshot, without breaking existing Maklumat/admin-image work currently in the working tree.

Current state / constraints:
- Repo has uncommitted Maklumat/admin-image changes. Do not overwrite them.
- Homepage `Aplikasi Publik` block currently lives in `frontend/src/components/public-pages.tsx` lines around `home-apps-section-wrapper` then `ApplicationCarousel`.
- Homepage data is mapped in `frontend/src/lib/cms-mappers.ts` into `HomeScreenData` in `frontend/src/lib/cms-types.ts`.
- Use existing settings table/payload pattern; public homepage settings already come from `Setting::publicMap()`.
- Plan-first only. Execute after explicit approval.
- TDD: add mapper/backend test before production code.

Desired UX:
- Place directly under `Aplikasi Publik` widget, before next homepage sections.
- Container: white/off-white, rounded, soft beige border/shadow, enough padding.
- Header: small gradient icon (bell/document style), title `Pengantar Ketua`, subtitle default `Pengadilan Negeri Tanah Grogot`.
- Desktop: 2 columns.
  - Left: portrait card/image, rounded, decorative orange dotted/circle accents.
  - Right: greeting excerpt text, signature/name/role, CTA link `Baca sambutan lengkap`.
- Mobile: stacked, no horizontal overflow.
- Inspiration: white official page, orange/red accents, strong readable text, restrained court style.
- Accessibility: semantic section, image alt, focus-visible CTA, contrast-mode compatibility, reduced-motion-safe.

Content source design:
- Use settings first; no new table needed.
- Add public settings keys:
  - `ketua_greeting_enabled` default true
  - `ketua_greeting_title` default `Pengantar Ketua`
  - `ketua_greeting_subtitle` default `Pengadilan Negeri Tanah Grogot`
  - `ketua_greeting_excerpt` default concise Indonesian welcome text
  - `ketua_greeting_name` default placeholder/current configurable name
  - `ketua_greeting_role` default `Ketua Pengadilan Negeri Tanah Grogot`
  - `ketua_greeting_image` default `/assets/hero-cleaner.jpg` or better existing portrait if available
  - `ketua_greeting_href` default `/halaman/pengantar-ketua`
- Reason: admin can later edit via generic Settings page immediately; if user asks, add dedicated CMS page/upload flow in a follow-up, similar Maklumat images.

Files to modify:
- Backend:
  - `backend/database/migrations/*_seed_ketua_greeting_settings.php` (new production-safe defaults)
  - `backend/database/seeders/DatabaseSeeder.php` (local seed defaults)
  - `backend/tests/Feature/PublicApiTest.php` (public homepage exposes keys)
- Frontend:
  - `frontend/src/lib/cms-types.ts` (add `KetuaGreeting` type + `ketuaGreeting` field)
  - `frontend/src/lib/cms-mappers.ts` (map settings → widget view model)
  - `frontend/src/lib/cms-mappers.home-excerpt.test.ts` or new `cms-mappers.home-ketua.test.ts` (RED tests)
  - `frontend/src/components/public-pages.tsx` (add `KetuaGreetingWidget`, render under apps)
  - `frontend/src/app/globals.css` (scoped `.ketua-greeting-*` CSS)

Implementation tasks:

1. Backend RED: homepage exposes Ketua greeting settings
   - Add test in `PublicApiTest`:
     - call signed `/api/v1/public/homepage`
     - assert `settings.ketua_greeting_title === 'Pengantar Ketua'`
     - assert `settings.ketua_greeting_enabled` exists/true-ish
     - assert name/role/image/href keys exist
   - Run:
     - `cd backend && php artisan test --filter=test_homepage_payload_exposes_ketua_greeting_settings`
   - Expected: FAIL before migration/seeder defaults.

2. Backend GREEN: migration + seeder defaults
   - Create migration with `DB::table('settings')->updateOrInsert(...)` for all keys, `is_public=true`, group maybe `homepage` or `general`.
   - Update `DatabaseSeeder.php` settings array with same defaults.
   - Use booleans encoded consistently by seeder/update path.
   - Run same targeted test → PASS.

3. Frontend RED: mapper returns Ketua greeting view model
   - Add type expectation test:
     - `mapHomeScreenData(null)` returns fallback `ketuaGreeting.enabled === true`, title `Pengantar Ketua`, href `/halaman/pengantar-ketua`.
     - settings override image/name/excerpt.
   - Run:
     - `cd frontend && bun run test -- cms-mappers.home-excerpt`
   - Expected: FAIL before adding type/mapper field.

4. Frontend GREEN: types + mapper
   - Add type:
     - `export type KetuaGreeting = { enabled: boolean; title: string; subtitle: string; excerpt: string; name: string; role: string; image: string; href: string; }`
   - Add `ketuaGreeting: KetuaGreeting` to `HomeScreenData`.
   - Add `mapKetuaGreeting(settings)` helper using existing setting helpers + `resolvePublicMedia`.
   - Use safe defaults.
   - Re-run mapper tests → PASS.

5. UI component
   - Add `KetuaGreetingWidget({ greeting })` near `MaklumatCards` or before `HomeScreen`.
   - If `!greeting.enabled`, return null.
   - Render after applications section:
     - `section className="ketua-greeting-section shell-inner"` or consistent wrapper.
   - Markup sketch:
     - `section aria-labelledby="ketua-greeting-title"`
     - icon square gradient
     - title/subtitle
     - image card with `Image fill object-cover`
     - text excerpt, signature grid icon, name, role
     - `Link href={greeting.href}` CTA
   - Avoid rendering full long text on homepage; use excerpt only.

6. CSS polish
   - Add scoped CSS in `frontend/src/app/globals.css`:
     - `.ketua-greeting-section` margin/padding
     - `.ketua-greeting-card` cream bg, border, radius, shadow
     - `.ketua-greeting-layout` grid 320px/1fr desktop, 1col mobile
     - `.ketua-greeting-photo` portrait ratio, rounded, overflow hidden, orange decorative dots/circle via pseudo-elements
     - `.ketua-greeting-copy` max width, relaxed line-height
     - contrast mode overrides for dark/yellow-black
     - focus-visible CTA
   - Keep visual score target 9/10+: clear hierarchy, no clutter, consistent orange/red accent.

7. Verification
   - Backend:
     - `cd backend && php artisan test --filter=test_homepage_payload_exposes_ketua_greeting_settings`
     - `cd backend && ./vendor/bin/pint --test database/seeders/DatabaseSeeder.php database/migrations/*ketua_greeting_settings.php tests/Feature/PublicApiTest.php`
     - `cd backend && php artisan route:cache`
   - Frontend:
     - `cd frontend && bun run test -- cms-mappers.home-excerpt public-chrome home-tabs`
     - `cd frontend && bunx eslint 'src/app/(public)/page.tsx' src/components/public-pages.tsx src/lib/cms-mappers.ts src/lib/cms-types.ts src/lib/cms-mappers.home-excerpt.test.ts --format stylish`
     - `cd frontend && bun run build`
   - Browser/manual if time:
     - Load homepage, verify widget directly under Aplikasi Publik, desktop/mobile no overflow.

Acceptance criteria:
- New homepage widget appears under Aplikasi Publik.
- Looks inspired by provided chairman greeting: official portrait + text/signature, orange/red accents, white clean layout.
- Content can be managed via existing public settings keys.
- Disabled setting hides widget.
- Homepage build/tests pass.
- Existing Maklumat admin-image changes remain intact.

Risk controls:
- Do not hardcode Cibinong text/name in defaults; use PN Tanah Grogot defaults/placeholders.
- Do not add long full page text to homepage; use excerpt and link.
- Do not require new backend endpoint.
- Do not use `dangerouslySetInnerHTML` for greeting excerpt.
- Do not crop portrait badly on mobile; use object-position top/center if needed.
