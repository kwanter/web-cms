# Security Remediation Implementation Plan (2026-11-26)

> **For agentic workers:** Execute task by task on branch `feature/security-remediation-2026-11-26`. Steps use checkbox (`- [ ]`) syntax. Do not start Task 10 (sealed Updater subsystem) without explicit operator approval, and treat Task 11b (ADR-004 nonce CSP) as a separate architecture milestone so it does not block landing Tasks 1-9 and 11a.

**Goal:** Remediate all **15 confirmed findings** (6 `MEDIUM`, 9 `LOW`) and the Phase 0 runtime dependency advisory (`league/csv` `PKSA-kwst-yd6p-pksp`) from the `run-7` security audit (`d193343e`) without regressing existing auth, signature, sanitizer, media lifecycle, or updater contracts.

**Architecture:** Focused hardening grouped into 11 independent tasks ordered by public exposure priority (`P1` unauthenticated public surfaces -> `P2` authenticated CMS workflows -> `P3` gated importers, sealed updater, and long-horizon milestones). Each task follows Red-Green-Verify TDD at a public or service seam and Ponytail minimalism.

**Tech Stack:** Laravel 12 / PHP 8.3+ (PHPUnit 11, Pint, Larastan / PHPStan), Next.js 16 / React 19 / TypeScript 5 (Vitest 3, ESLint, `tsc`), Composer, Sanctum, Tailwind v4.

## Global Constraints

- **Audit source:** `docs/audit-2026-11-24/REPORT.md` and `docs/audit-2026-11-24/findings.json` (committed at `1af7501c`, audited target `d193343e`).
- **Secrets hygiene:** Never commit real credentials, tokens, or payloads into tests, fixtures, plans, or commit messages. Use `testapikey`-style synthetic values only.
- **Strict TDD:** Every behavioral fix starts with a failing regression test proving the flaw before writing production code.
- **Floor-Guard (CONSTRAINTS):** Zero `@ts-ignore`, `eslint-disable`, `# noqa`, `.skip`, or weakened/removed security assertions.
- **Branch discipline:** Work on `feature/security-remediation-2026-11-26`; never commit remediation code directly to `master` without explicit instruction. Never bypass hooks with `--no-verify`.
- **Wire contract sync (ADR-002):** Whenever a public API resource shape changes (Tasks 1 and 4), update `frontend/src/lib/cms-types.ts`, backend `Contract/` tests, and `PublicWireShapeSnapshotTest` in lockstep.
- **Verification gates:**
  - Backend: `cd backend && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse --memory-limit=2G && php artisan test`
  - Frontend: `cd frontend && npm run typecheck && npm run lint && npm run test && npm run check:client-boundary && npm run check:isr-manifest`
  - Frontend CI build gate (when frontend changes complete): `cd frontend && CI=1 CI_ALLOW_EMPTY_CMS_PRERENDER=1 npm run build:validation`
  - Secret gate: `bash ops/scripts/check-tracked-secrets.sh`

## Finding Coverage Matrix

| Finding / Advisory | Severity | Task | Priority |
|---|---|---|---|
| `sipp.public-jadwal-sidang.raw-payload-bypasses-parties-suppression` | Medium | Task 1 | P1 Public |
| `frontend.proxy.protocol-relative-open-redirect` | Medium | Task 2 | P1 Public |
| `frontend.status-page.unauthenticated-diagnostic-proxy` | Medium | Task 3 | P1 Public |
| `web-cms/status/health-check-raw-error-and-path-disclosure` | Low | Task 3 | P1 Public |
| `public-api.user-resource.nip-role-disclosure` | Low | Task 4 | P1 Public |
| `public-cache/set-cache-headers-caches-error-responses` | Low | Task 5 | P1 Public |
| `public-settings.unvalidated-link-urls-xss-sink` | Low | Task 6 | P1 Public |
| `admin-posts.cleanup-deletes-media-shared-with-duplicate` | Medium | Task 7 | P2 CMS Auth |
| `media/single-trash-bypasses-gallery-trash-policy` | Medium | Task 8 | P2 CMS Auth |
| `media/destroy-deletes-bytes-yet-allows-restore` | Low | Task 8 | P2 CMS Auth |
| `media/force-delete-trashed-cascades-live-gallery-items` | Low | Task 8 | P2 CMS Auth |
| `wordpress-import:featured-media-public-disk-guard-gap` | Medium | Task 9 | P3 Gated |
| `integrations.rss.cross-source-guid-overwrite` | Low | Task 9 | P3 Scheduled |
| `updater.bootstrap.invalid-token-invalidates-recovery` | Low | Task 10 | P3 Sealed (Operator Sign-Off) |
| Phase 0 Advisory: `league/csv` 9.28.0 (`PKSA-kwst-yd6p-pksp`) | Low | Task 11a | P3 Dependency |
| `frontend.csp.unsafe-inline-script-src` | Low | Task 11b | P3 ADR-004 Milestone |

---

## P1: Public Unauthenticated Exposure

### Task 1 [MEDIUM]: Strip `raw_payload` and Suppressed Parties from Public SIPP Endpoints

**Finding:** `sipp.public-jadwal-sidang.raw-payload-bypasses-parties-suppression` (`impact: high`, `likelihood: medium`)

**Files:**
- Modify: `backend/app/Http/Resources/Api/V1/Public/PublicSippScheduleResource.php`
- Modify: `backend/app/Services/HomepageService.php`
- Modify: `backend/app/Services/Integrations/Sipp/SippApiRowMapper.php`
- Check & sync: `backend/tests/Feature/Api/V1/Contract/` (wire contract / snapshot tests) and `frontend/src/lib/cms-types.ts` (verify `PublicSippSchedule` shape)
- Test: `backend/tests/Feature/Api/V1/Public/JadwalSidangSuppressionTest.php` (create or extend existing public SIPP test)

**Steps:**
- [x] **Red:** Write a failing PHPUnit test that seeds a `SippSchedule` ingested via `SippApiRowMapper::toRow()` with `pihak_dipublikasikan: false` and `pihak: 'SUPPRESSED_DEFENDANT'`, then requests signed `GET /api/v1/public/jadwal-sidang` and `GET /api/v1/public/homepage`. Assert `parties_summary` is `null` and `raw_payload` key is absent from both JSON payloads, plus raw DB `raw_payload` omits `pihak` / `pihak_label` when suppressed. Confirm test fails on current `master`.
- [x] **Green:**
  1. Remove `'raw_payload' => $this->raw_payload,` from `PublicSippScheduleResource::toArray()` (`backend/app/Http/Resources/Api/V1/Public/PublicSippScheduleResource.php:31`).
  2. In `HomepageService::integrationsSection()` (`backend/app/Services/HomepageService.php:219`), project `'sipp_items'` through `PublicSippScheduleResource::collection(...)` (or update the consuming homepage resource/serializer) so raw `SippSchedule` attributes never bypass `PublicSippScheduleResource`.
  3. In `SippApiRowMapper::toRow()` (`backend/app/Services/Integrations/Sipp/SippApiRowMapper.php:125-143`), when `($item['pihak_dipublikasikan'] ?? false) !== true`, unset `'pihak'` and `'pihak_label'` from the stored `'raw_payload'` copy so suppressed party PII is not persisted unnecessarily.
  4. Update any contract/snapshot tests asserting `PublicSippScheduleResource` keys per ADR-002.
- [x] **Verify:** Run focused test + contract suite (`php artisan test --filter=Sipp` and `--filter=Contract`), `./vendor/bin/pint --test`, and commit atomically (`fix(sipp): remove raw_payload from public SIPP schedule endpoints`).

---

### Task 2 [MEDIUM]: Block Protocol-Relative and Backslash Open Redirects in Next.js Proxy

**Finding:** `frontend.proxy.protocol-relative-open-redirect` (`impact: medium`, `likelihood: medium`)

**Files:**
- Modify: `frontend/src/lib/host-policy.ts`
- Check: `frontend/src/proxy.ts`
- Test: `frontend/src/lib/host-policy.test.ts` and `frontend/src/proxy.test.ts` (create or extend existing tests)

**Steps:**
- [x] **Red:** Write failing Vitest cases calling `publicHostUrl('//evil.test', '', policy)`, `publicHostUrl('/\\evil.test', '', policy)`, `cmsHostUrl('//evil.test', '', policy)`, and invoking `proxy()` with `GET //evil.test` and `GET /\evil.test` on `www` and `admin` hosts. Assert non-external redirect or `restrictiveNotFound()` (`404` / `null` URL), never `Location: https://evil.test/`. Confirm tests fail today (`307`/`308` to `https://evil.test/`).
- [x] **Green:**
  1. Extract helper `safeOriginTarget(pathname: string, search: string, origin: string | null): URL | null` in `frontend/src/lib/host-policy.ts`: return `null` when `!origin`, `!pathname.startsWith('/')`, `pathname.startsWith('//')`, or `pathname.startsWith('/\\')`; construct `new URL(\`\${pathname}\${search}\`, origin)` and return `target` only when `target.origin === origin`.
  2. Delegate `publicHostUrl()` and `cmsHostUrl()` in `frontend/src/lib/host-policy.ts` to `safeOriginTarget(...)`.
  3. Verify `frontend/src/proxy.ts` (`role === 'www'` and `route === 'redirect-public'` branches) fails closed (`restrictiveNotFound()`) whenever `publicHostUrl(...)` / `cmsHostUrl(...)` returns `null`.
- [x] **Verify:** Run `cd frontend && npm run test -- src/lib/host-policy.test.ts src/proxy.test.ts`, `npm run typecheck`, `npm run lint`, and commit atomically (`fix(proxy): reject protocol-relative and backslash open redirects`).

---

### Task 3 [MEDIUM + LOW]: Sanitize `/api/v1/status` Payload and Gate or Redact Public `/status` Page

**Findings:**
- `frontend.status-page.unauthenticated-diagnostic-proxy` (Medium)
- `web-cms/status/health-check-raw-error-and-path-disclosure` (Low)

**Files:**
- Modify: `backend/app/Services/SystemHealth/HealthCheckService.php`
- Modify: `frontend/src/app/(public)/status/page.tsx`
- Modify / Check: `frontend/src/lib/status-fetch.ts`, `frontend/src/app/(admin)/cms/` (if moving detailed diagnostics behind CMS auth), `frontend/src/proxy.ts`
- Tests: Backend `backend/tests/Feature/Api/V1/Public/StatusEndpointTest.php` (extend or add), Frontend `frontend/src/app/(public)/status/page.test.tsx`

**Design decision before editing:** Choose one of the two Ponytail options in `REPORT.md`:
- *Option A (Recommended, minimal churn, keeps `/status` uptime probe functional):* Strip raw `$e->getMessage()` and `disk.path` in `HealthCheckService` (log full error server-side only; return generic `'Service check failed'`), AND sanitize public `/status/page.tsx` + `status-fetch.ts` so unauthenticated `/status` renders coarse operational status badges (`healthy` / `unhealthy` / `degraded`) without `deploy.sha`, `driver`, `connection`, `pending/failed` queue counts, `free_gb`/`total_gb` disk metrics, or raw exception strings. Keep detailed diagnostics for authenticated `/cms/dashboard` (`admin_it`).
- *Option B:* Remove unauthenticated `(public)/status/page.tsx` entirely (or gate `/status` behind CMS session) and show detailed diagnostics only on `/cms`.

**Steps:**
- [x] **Red:**
  1. Backend test: trigger DB/cache/disk exceptions in `HealthCheckService` and assert `/api/v1/status` JSON returns `'status' => 'unhealthy'` with generic error code/message (`'Service check failed'`), zero SQL/PDO exception strings, and no `disk.path` filesystem path.
  2. Frontend test: render `/status/page.tsx` with error/deploy/driver fixture data and assert public HTML never contains `deploy.sha`, DB/cache driver names, filesystem paths, or raw `error` strings.
- [x] **Green:**
  1. Update `HealthCheckService::checkDatabase()`, `checkCache()`, and `checkDisk()` (`backend/app/Services/SystemHealth/HealthCheckService.php:97-208`) to log `$e->getMessage()` via `Log::warning(...)` only, replace `'error' => $e->getMessage()` with `'error' => 'Service check failed'`, and remove `'path' => $path` from the returned payload.
  2. Apply the chosen option on `frontend/src/lib/status-fetch.ts` and `frontend/src/app/(public)/status/page.tsx` (sync `StatusResponse` interface if fields narrow).
- [x] **Verify:** Run backend status tests + frontend status tests + `typecheck` + `pint --test`, and commit atomically (`fix(status): sanitize health check errors and restrict public diagnostics`).

---

### Task 4 [LOW]: Restrict `PublicUserResource` to Public Display Fields Only (`id`, `name`)

**Finding:** `public-api.user-resource.nip-role-disclosure` (`impact: medium`, `likelihood: low`)

**Files:**
- Modify: `backend/app/Http/Resources/Api/V1/Public/PublicUserResource.php`
- Modify: `frontend/src/lib/cms-types.ts` (`ApiAuthor` interface)
- Check & update: `backend/tests/Feature/Api/V1/Contract/PublicPostContractTest.php`, `PublicWireShapeSnapshotTest`, and any frontend components reading `author.*`
- Test: `backend/tests/Feature/Api/V1/Public/PublicUserProjectionTest.php` (extend post/page public tests)

**Steps:**
- [x] **Red:** Write failing PHPUnit test requesting signed `GET /api/v1/public/posts`, `GET /api/v1/public/posts/{slug}`, and `GET /api/v1/public/pages/{slug}` and asserting `author` JSON contains only `['id', 'name']` (and lacks `nip`, `role`, `is_active`, `last_login_at`). Confirm current response leaks `nip`, `role`, `is_active`, `last_login_at`.
- [x] **Green:**
  1. Restrict `PublicUserResource::toArray()` (`backend/app/Http/Resources/Api/V1/Public/PublicUserResource.php:23-32`) to `['id' => $this->id, 'name' => $this->name]`.
  2. Verify no public frontend component consumes `author.nip`, `author.role`, `author.is_active`, or `author.last_login_at`, then narrow `ApiAuthor` in `frontend/src/lib/cms-types.ts`.
  3. Update `PublicPostContractTest` / `PublicWireShapeSnapshotTest` snapshots to match the narrowed contract.
- [x] **Verify:** Run backend public + contract tests, frontend `typecheck` + `test`, and commit atomically (`fix(public-api): strip staff nip, role, and login timestamps from PublicUserResource`).

---

### Task 5 [LOW]: Prevent `SetCacheHeaders` from Marking Error Responses (`401`/`4xx`/`5xx`) Cacheable

**Finding:** `public-cache/set-cache-headers-caches-error-responses` (`impact: medium`, `likelihood: low`)

**Files:**
- Modify: `backend/app/Http/Middleware/SetCacheHeaders.php`
- Modify: `backend/routes/api.php` (middleware order on `v1/public` group around line 265)
- Test: `backend/tests/Feature/Api/V1/Public/SetCacheHeadersTest.php` (extend or add)

**Steps:**
- [x] **Red:** Write failing PHPUnit test sending unsigned `GET /api/v1/public/navigation` and `GET /api/v1/public/posts` with `API_SHARED_SECRET` configured, asserting HTTP `401` and `Cache-Control` NOT containing `public` or `s-maxage`. Confirm currently returns `Cache-Control: max-age=60, public, s-maxage=300, stale-while-revalidate=300`.
- [x] **Green:**
  1. In `SetCacheHeaders::handle()` (`backend/app/Http/Middleware/SetCacheHeaders.php:15`), add `$response->isSuccessful()` to the guard (`if ($request->isMethod('GET') && $response->isSuccessful() && ! str_contains($request->path(), 'previews'))`).
  2. In `backend/routes/api.php:265`, ensure `'api.signature'` runs before `'cache.headers'` on the `v1/public` group so unauthenticated rejections never hit public-cache tagging.
- [x] **Verify:** Run `php artisan test --filter=SetCacheHeaders --filter=Signature`, `./vendor/bin/pint --test`, and commit atomically (`fix(cache): skip public cache headers on non-2xx responses`).

---

### Task 6 [LOW]: Enforce `http(s)` / Safe Relative URLs on Public Link Settings End-to-End

**Finding:** `public-settings.unvalidated-link-urls-xss-sink` (`impact: medium`, `likelihood: low`)

**Files:**
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php` (`normalizeValue`)
- Modify: `backend/app/Filament/Pages/SiteSettings.php` (validate link-map & URL fields on form/save)
- Modify: `frontend/src/lib/cms-mappers/chrome.ts` (`mapChromeViewModel`)
- Modify: `frontend/src/lib/cms-mappers/home-sections.ts` (`mapSurveySidebar`)
- Tests: Backend `SettingUrlValidationTest.php`, Frontend Vitest for `mapChromeViewModel` and `mapSurveySidebar`

**Steps:**
- [x] **Red:**
  1. Backend test: send `PUT /api/v1/admin/settings` updating `social_links`, `footer_links`, `footer_aph_links`, `footer_layanan_links`, and `survey_form_url` with `javascript:alert(1)` and `data:text/html,...`; assert HTTP `422` validation rejection.
  2. Frontend test: pass settings containing `javascript:alert(1)` and `data:text/html,...` into `mapChromeViewModel()` and `mapSurveySidebar()` and render `UtilityBar`, `SiteFooter`, and `SurveySidebarWidget`; assert zero `javascript:` or `data:` `<a href>` outputs.
- [x] **Green:**
  1. Reuse `ExternalLink` (or existing URL validator helper in `backend/app/Support/`) inside `SettingController::normalizeValue()` and `SiteSettings` to allow only `http://`, `https://`, or safe single-slash relative `/` paths (no `//`, `javascript:`, `data:`, `vbscript:`) on link-map and URL settings.
  2. Wrap `socialLinks`, `footerLinks`, `footerAphLinks`, `footerLayananLinks`, `sidebarLinks`, and `surveyFormUrl` in `safeRemoteUrl(..., { allowRelative: true })` inside `mapChromeViewModel()` and `mapSurveySidebar()`, matching `mapContactScreenData()`.
- [x] **Verify:** Run backend & frontend regression tests, `pint --test`, `phpstan`, `typecheck`, `lint`, and commit atomically (`fix(settings): validate and sanitize public link URLs against XSS`).

---

## P2: Authenticated CMS Workflows

### Task 7 [MEDIUM]: Reference-Count `PostMedia` Before Deleting Physical Files During Post Edit Cleanup

**Finding:** `admin-posts.cleanup-deletes-media-shared-with-duplicate` (`impact: medium`, `likelihood: medium`)

**Files:**
- Modify: `backend/app/Services/PostMediaCleanupService.php`
- Test: `backend/tests/Feature/Api/V1/Admin/PostDuplicateMediaCleanupTest.php`

**Steps:**
- [x] **Red:** Write failing PHPUnit test that creates a post with embedded `/storage/...` image + `PostMedia` row, calls `POST /api/v1/admin/posts/{id}/duplicate`, updates the duplicate post to remove the embedded image URL via `PUT /api/v1/admin/posts/{duplicate}`, and asserts `Storage::disk($disk)->exists($filePath)` remains `true` for the original published post. Verify current code deletes the physical file (`false`).
- [x] **Green:**
  1. Update `PostMediaCleanupService::deleteMediaAndFile()` (`backend/app/Services/PostMediaCleanupService.php:74-80`) to delete the `$media` record inside or prior to the existence check, then delete `$filePath` from `Storage::disk($disk)` only if no other `PostMedia` row (`where('id', '!=', $mediaId)->where('disk', $disk)->where('file_path', $filePath)`) nor any `MediaFile` / live content still references that `(disk, file_path)`.
  2. Also confirm whether deleting the last `PostMedia` row should avoid deleting a file tracked in `MediaFile` (check `MediaFile::where('disk', $disk)->where('path', $filePath)->whereNull('deleted_at')->exists()`).
- [x] **Verify:** Run `php artisan test --filter=PostMediaCleanup --filter=PostDuplicate`, `./vendor/bin/pint --test`, `./vendor/bin/phpstan analyse --memory-limit=2G`, and commit atomically (`fix(posts): reference-count shared media before cleanup file deletion`).

---

### Task 8 [MEDIUM + 2 LOW]: Align Media Trash Policy, Physical File Lifecycle, and Purge Protection

**Findings:**
- `media/single-trash-bypasses-gallery-trash-policy` (Medium, `likelihood: high`)
- `media/destroy-deletes-bytes-yet-allows-restore` (Low)
- `media/force-delete-trashed-cascades-live-gallery-items` (Low)

**Files:**
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/MediaFileController.php`
- Modify: `backend/app/Services/Media/MediaFileService.php`
- Modify: `backend/app/Services/Media/Actions/MediaTrashAction.php`
- Test: `backend/tests/Feature/Api/V1/Admin/MediaGalleryLifecycleTest.php`

**Steps:**
- [x] **Red:** Write failing PHPUnit tests covering all three lifecycle invariants:
  1. `staff_humas` trashing (`POST /media-files/{id}/trash`) or bulk-trashing (`POST /media-files/bulk-trash`) their own `MediaFile` linked to an active `GalleryItem` is blocked with `403 Forbidden` (mirroring `GalleryItemPolicy::trash()`), and the `GalleryItem` stays live.
  2. Calling `MediaFileService::destroy()` / `bulkDelete()` does not leave a restorable soft-deleted row pointing to deleted disk bytes (either physical bytes are kept until `forceDeleteTrashed()`, or `destroy()`/`bulkDelete()` hard-deletes with `forceDelete()`, AND `restore()`/`bulkRestore()` rejects restoration if `Storage::disk($file->disk)->missing($file->path)`).
  3. Calling `MediaFileService::forceDeleteTrashed()` skips and protects any trashed `MediaFile` still linked to a live (non-trashed) `GalleryItem`, matching `purgeGalleryTrash()`.
- [x] **Green:**
  1. In `MediaFileController::trash()` and `MediaFileService::bulkTrash()`, check `$mediaFile->galleryItems()->exists()`; if caller lacks `Gate::allows('trash', $galleryItem)` (non-`admin_it`), abort `403` / treat item as unauthorized before delegating to `MediaTrashAction::trash()`.
  2. Keep `destroy()` / `bulkDelete()` consistent with soft-delete semantics: remove premature disk deletion from soft-delete paths (let `forceDeleteTrashed()` reap bytes at expiry) OR force-delete immediately when bytes are purged (confirm against existing `MediaFileControllerTest` / `MediaTrashTest` contract!), AND guard `MediaTrashAction::restore()` / `MediaFileService::bulkRestore()` by asserting `Storage::disk($file->disk)->exists($file->path)` before resurrecting.
  3. Update `MediaFileService::forceDeleteTrashed()` (`backend/app/Services/Media/MediaFileService.php:131-154`) to treat `MediaFile` IDs referenced by live `GalleryItem`s (`GalleryItem::whereIn('media_file_id', $ids)->pluck('media_file_id')`) as `protected`, matching `purgeGalleryTrash()`.
- [x] **Verify:** Run all media & gallery tests (`php artisan test --filter=Media --filter=Gallery`), `./vendor/bin/pint --test`, `./vendor/bin/phpstan analyse --memory-limit=2G`, and commit atomically (`fix(media): enforce gallery policy on trash and protect linked files on purge`).

---

## P3: Gated Importers, Sealed Updater, Dependency Hygiene & ADR-004

### Task 9 [MEDIUM + LOW]: Harden WordPress Featured Media Guards and Isolate XML RSS GUIDs

**Findings:**
- `wordpress-import:featured-media-public-disk-guard-gap` (Medium, `impact: high`, `likelihood: low`, gated behind `WORDPRESS_IMPORT_ENABLED=false`)
- `integrations.rss.cross-source-guid-overwrite` (Low)

**Files:**
- Modify: `backend/app/Support/Imports/WordPress/WordPressMediaImporter.php` (`downloadFeaturedMedia`, lines 386-419)
- Modify: `backend/app/Services/Integrations/RssSyncService.php` (`syncSource`, lines 67-90)
- Tests: WordPress featured media security test + RSS cross-source GUID isolation test

**Steps:**
- [x] **Red:**
  1. Write failing PHPUnit test running `WordPressRestImporter` (`WORDPRESS_IMPORT_ENABLED=true`) with mocked featured media returning `.svg` and `.php` URLs or non-image bodies spoofed with `Content-Type: image/jpeg` / `$meta['mime_type']` / cross-host URL; assert zero unsafe files written to `Storage::disk('public')`.
  2. Write failing PHPUnit test syncing two XML RSS sources (`Source A`, `Source B`) that emit identical `<guid>shared-1</guid>` and empty `<guid/>`; assert both sources retain their distinct `RssItem` records (`count === 2` per distinct item).
- [x] **Green:**
  1. Align `WordPressMediaImporter::downloadFeaturedMedia()` with `resolveMediaRef()`: enforce `classifyUrlScope()` host check on `$canonicalUrl`, read `$body = $response->body()`, pass `$body` into `$this->ctx->extractImageMime($response->header('Content-Type'), $body)` (no fallback to untrusted `$meta['mime_type']`), and check `$this->ctx->isSafeStoredExtension($path)` before `Storage::disk('public')->put(...)`.
  2. In `RssSyncService::syncSource()`, extract trimmed `$rawGuid = trim((string) ($item->guid ?? ''))` and fallback to trimmed `(string) ($item->link ?? '')` or deterministic item hash / UUID when both are empty, then store `'guid' => 'rss:'.hash('sha256', $url).':'.sha1($rawGuid)` (matching source isolation in `syncWordPressItems()`). Check existing RSS migrations/tests if `guid` column length (check schema before applying) fits `'rss:'.sha256.':'.sha1` (`110` chars; `rss_items.guid` max length check!).
- [x] **Verify:** Run WordPress importer tests + RSS tests, `pint --test`, `phpstan`, and commit atomically (`fix(integrations): sniff WP featured media and scope XML RSS GUIDs`).

---

### Task 10 [LOW, SEALED SUBSYSTEM]: Prevent Unauthenticated Token Lockout in Bootstrap Recovery

**Finding:** `updater.bootstrap.invalid-token-invalidates-recovery` (`impact: medium`, `likelihood: low`)

> [!IMPORTANT]
> **Sealed Subsystem Gate (`AGENTS.md`):** `packages/updater/src/` and `backend/recovery/bootstrap-v1.php` are part of the sealed Updater subsystem. Do NOT execute Task 10 without explicit operator approval and full updater test verification.

**Files:**
- Modify: `backend/recovery/bootstrap-v1.php`
- Modify: `packages/updater/src/V2/TokenClaim.php`
- Test: `backend/tests/Feature/Updater/` or `BootstrapRecoveryTest`

**Steps:**
- [x] **Red:** Write failing test seeding a high-entropy recovery operation token, sending POST `/bootstrap-v1.php` with an invalid token (`403`), and asserting a subsequent POST with the genuine operator token still claims and succeeds (not permanently locked out `409`), while abusive wrong guesses trigger rate limiting (`429` / cooldown) instead of terminal invalidation.
- [x] **Green:** Remove terminal `$tokenClaim->invalidate(...)` on the first mismatch for unauthenticated callers; enforce high-entropy unguessable `operation_id` checks on seed/claim, log failed claim attempts, and rate-limit per `operation_id` + client IP while keeping uniform `403` responses until threshold lockout.
- [x] **Verify:** Run full updater + recovery PHPUnit suite (`php artisan test --filter=Updater --filter=Bootstrap`), `pint --test`, `phpstan`, and commit atomically (`fix(updater): replace first-guess token invalidation with rate-limited rejection`).

---

### Task 11a [ADVISORY]: Upgrade `league/csv` (`PKSA-kwst-yd6p-pksp` / `GHSA-m9j4-54gj-jvf8`)

**Source:** Phase 0 Composer audit (`league/csv 9.28.0`)

**Files:**
- Modify: `backend/composer.json`, `backend/composer.lock`

**Steps:**
- [x] **Check & Update:** Verify fixed upstream version via `cd backend && composer audit`, then run `composer update league/csv` (and update constraint in `backend/composer.json` if needed) until `composer audit` reports **0 advisories**.
- [x] **Verify:** Run `cd backend && composer audit && php artisan test`, and commit atomically (`chore(deps): upgrade league/csv to resolve PKSA-kwst-yd6p-pksp`).

---

### Task 11b [LOW, ARCHITECTURAL MILESTONE]: Nonce-Based CSP (`ADR-004`) to Drop `'unsafe-inline'`

**Finding:** `frontend.csp.unsafe-inline-script-src` (`SEC-10`, carried from `run-5`, `docs/adr-003-csp-unsafe-inline.md`)

> [!NOTE]
> **Scope Boundary:** Removing `'unsafe-inline'` affects Next.js ISR/static caching semantics because per-request nonces force dynamic header evaluation on routes needing inline bootstrap scripts. Execute in a dedicated branch/PR after reviewing `docs/adr-003-csp-unsafe-inline.md` and drafting `docs/adr-004-csp-nonce.md`.

**Files:**
- Create: `docs/adr-004-csp-nonce.md`
- Modify: `frontend/src/lib/csp-headers.ts`, `frontend/src/proxy.ts`, `frontend/next.config.ts`, `frontend/src/app/layout.tsx`
- Test: `frontend/src/lib/csp-headers.test.ts`, `frontend/src/proxy.test.ts`

**Steps:**
- [x] **Design (`ADR-004`):** Audit all inline scripts on public and `/cms` routes (Next.js hydration, theme switcher, any analytics/widget embeds), verify ISR cache impact (`next.config.ts` static headers vs `proxy.ts` per-request nonce headers), and document chosen trade-off (nonce on credentialed `/cms` + dynamic routes vs strict hashes/`'strict-dynamic'` on static ISR public pages if compatible).
- [x] **Red -> Green -> Verify:** Add tests asserting production `Content-Security-Policy` headers omit `'unsafe-inline'` in `script-src`, implement nonce/hash propagation, run full Vitest + `build:validation` + browser smoke verification, and commit (`feat(security): enforce nonce/hash CSP without unsafe-inline (ADR-004)`).

---

## Final Verification Before PR / Merge

Run across the full repository once Tasks 1-9 and 11a (plus Task 10 if operator-approved) are complete:

```bash
bash ops/scripts/check-tracked-secrets.sh
cd backend && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse --memory-limit=2G && php artisan test && composer audit
cd ../frontend && npm run typecheck && npm run lint && npm run test && npm run check:client-boundary && npm run check:isr-manifest && CI=1 CI_ALLOW_EMPTY_CMS_PRERENDER=1 npm run build:validation
```

## Out-of-Scope / Separate Operator Tracks

1. **16 `needs_validation` leads (`docs/audit-2026-11-24/REPORT.md` Section 4):** Tracked separately (not blocking this remediation plan), notably: non-DB session lifecycle invariants (`h03`), `MediaUsageResolver` post anchor edge cases (`h11`), `PublicCacheInvalidator` DB cache uninitialized key (`h02`), Next ISR unpublish stale window (`60s`), `public-html` staging fallback (`h16`/`h17`), and SIPP/proxy rate-limit hardening.
2. **Operator credential rotation evidence:** Complete the 5 verification rows in `ops/SECURITY-ROTATION-2026-11-20.md`.
3. **Legacy PR ref history (`refs/pull/*/head`):** Coordinate with repo owner if historical PR refs containing old SQL dumps (`78` and `42`) should be pruned on GitHub.
