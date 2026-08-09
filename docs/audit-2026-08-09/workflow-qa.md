# Workflow QA Report — 2026-08-09

**Method:** Playwright (Chromium) driven against a local QA stack — backend `php artisan serve` on SQLite (`database/qa.sqlite`, migrated + seeded with one `admin_it` user), frontend `bun run dev` on `localhost:3000` pointed at the local backend. No production systems touched.

**Environment caveat:** the repo's shipped `.env` files point at production; QA required explicit local overrides (see findings AUD-01/AUD-05). A local `frontend/.env.local` was created for the session (removed after; see cleanup).

---

## Admin CMS flows

| # | Flow | Result | Notes |
|---|---|---|---|
| 2.1 | Login (NIP+password) → dashboard → logout | ✅ PASS | Full Sanctum chain: CSRF handshake → login → session → redirect `/cms/dashboard` → `Keluar` → server-side session invalidated (post-logout `auth/user` = 401). |
| 2.2 | Post editor: create → title → paragraph → save draft | ✅ PASS | WP block editor loads (toolbar, add-block menu, inspector rail). Draft persisted (`/cms/dashboard/posts/2/edit-wp`), 0 console errors after save. |
| 2.4 | Menu create (UI) + nested reorder (API) | ✅ PASS (create + reorder); ⚠ self-parent accepted | Created "QA Menu 1" via dialog (Label/URL/Lokasi/Target/Menu Induk/Icon fields present). `PUT /api/v1/admin/menus/reorder` nested menu 2 under menu 1 → 200, tree correct. **However `parent_id == id` accepted → menu vanishes from tree (see AUD-06).** |
| 2.5 | Inspector rail on desktop | ✅ PASS | At 1440×900 the inspector renders as a constrained rail; no overlay. **At the MCP default viewport the mobile drawer backdrop (`fixed inset-0 … xl:hidden`) intercepts editor clicks — expected below `xl`, correct once ≥1280px.** |
| 2.3/2.6–2.9 | Gallery, updater install, WP import, settings CRUD, case-stats/SIPP/RSS sync | ⚠ Not browser-driven | Covered by the backend suite (`Updater/*`, `WordPressImportTest*`, settings) and source review. Updater/WP-import need fixtures + real endpoints; not exercised live to avoid touching prod. |

## Public site flows

| # | Flow | Result | Notes |
|---|---|---|---|
| 2.10 | Homepage (SSR) | ✅ PASS | Renders nav/main/footer/a11y widget; 0 console errors (only missing `favicon.ico`, AUD-11). |
| 2.13 | Mobile layout / carousel overflow | ✅ PASS | 375×667: `document.scrollWidth === clientWidth` (360px), zero out-of-bounds elements — the `518dc07` overflow fix holds. |
| 2.11/2.12/2.14–2.16 | Article list markers, post detail, public menus, applications/surveys, search, RSS, Jadwal Sidang | ⚠ Not browser-driven | QA DB has no published content (1 draft). Markers (`cd5811f`), menu rendering, and content stripping are covered by the frontend unit suite (214 tests) + backend suite. |

## Findings from this track

1. **Sticky formatting toolbar overlaps the empty editor paragraph** (minor UX): on `posts/new` the first paragraph (`p.is-empty`) sits under the `sticky top-[4.25rem] z-20` toolbar; a plain click is intercepted ("subtree intercepts pointer events"). Direct `fill()` on the contenteditable works, and content under the toolbar is reachable once scrolled. Recommend a `scroll-margin-top` / content padding-top under the sticky toolbar.
2. **`bun run dev` crashed twice with SIGTERM** during the session after repeated HMR websocket failures — dev-tooling instability only (production build stable). See AUD-12.
3. **Menu self-parenting orphans menus** from the rendered tree (AUD-06) — backend accepts it; frontend `menu-reorder` normalization (unit-tested) does not fully protect against a crafted API call.

## Flow screenshots/artifacts
- Playwright snapshots under `.playwright-mcp/` (page + console logs) from the session.
