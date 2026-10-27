# Homepage Slider Verification

## Step 0 Baseline: 2026-10-26 (refreshed after remediation integration)

Status at baseline capture: **C-02 approval pending**. C-01 passed on refreshed
evidence, and dependency-audit gates were green after remediation integration.
The operator later approved the bounded inspector under plan revision 1.4;
current implementation and verification status appears below.

### Integration, 2026-10-26

- `feature/dependency-security-remediation` (commits `d4113f4d`, `ec64c955`)
  was merged into `feature/homepage-slider` at merge commit `f9b32ecf`.
- The checkout carried parallel uncommitted slider E2E scaffolding
  (Playwright/Browserbase, plan v1.4 edits). It was preserved by first
  committing it as `da793667`, then merging.
- Post-merge tooling separation: `eslint.config.mjs` ignores `e2e/**` (the
  react-hooks plugin misreads Playwright's fixture `use`), and
  `vitest.config.ts` excludes `e2e/*.spec.ts` (commit `a1d212b8`).
- Backend dependencies were reinstalled from the merged lockfile. At this
  integration checkpoint, no slider application code had been written.

### Refreshed Baseline Evidence (post-merge, this checkout)

| Check | Actual result | Gate |
| --- | --- | --- |
| Frontend full suite with V8 coverage | 149 files, 1,463 tests passed | PASS |
| Frontend line coverage | 77.72% (5,081/6,537) | PASS 75% floor; misses 80% target |
| Frontend branch coverage | 68.85% (4,216/6,123) | Misses 75% target; no branch hard floor |
| Backend full suite with PCOV coverage | 1,516 tests, 8,209 assertions passed; duration 147.13s; `--min=75` gate enforced | PASS |
| Backend Unit suite, coverage disabled | 186 tests passed; wall time 2.97s | PASS |
| npm full and production audits | 0 vulnerabilities, both exit 0 | PASS |
| Composer installed and locked audits | No advisories, both exit 0 | PASS |
| Frontend lint and typecheck | PASS after e2e tooling separation | PASS |

### Checkout and Environment at Baseline Snapshot

- Branch: `feature/homepage-slider`.
- HEAD: `505d5a64da78fd09045cdc706e143dd22dccc296`.
- Plan: version 1.3, uncommitted.
- Existing uncommitted documentation: plan revision, clarification report, and project memory checkpoint. These were preserved.
- PHP: 8.3.35; PCOV: 1.0.12; SQLite in-memory backend tests.
- Machine: Apple M1 Pro, arm64; Node: v24.17.0; npm: 12.0.2.
- No listener was found on local ports 8000 or 3000 before the runs.
- No cached Laravel `bootstrap/cache/config.php` was present. Coverage runs did not invoke the cache-deleting Composer preflight or `optimize:clear`.

### Measured Results

| Check | Actual result | Gate |
| --- | --- | --- |
| Frontend full suite with V8 coverage | 145 files, 1,433 tests passed; exit 0; duration 31.76s | PASS |
| Frontend line coverage | 77.37% (4,963/6,414) | PASS 75% floor; misses 80% target |
| Frontend branch coverage | 68.08% (4,105/6,029) | Misses 75% target; no branch hard floor specified |
| Backend full suite with PCOV coverage | 1,516 tests passed, 8,209 assertions; exit 0; duration 150.89s | PASS |
| Backend line coverage | 87.4%, reported by Collision | PASS 75% floor and 85% target |
| Backend Unit suite, coverage disabled | 186 tests passed, 570 assertions; exit 0; wall time 4.40s | PASS <30.0s floor and <10.0s target |
| Frontend API-type check | Committed frontend spec and generated types match; exit 0 | PASS for this check only |
| Composer audit | Three advisories; exit 1 | FAIL existing audit gate |
| npm full dependency audit | Five moderate, four high, one critical; exit 1 | FAIL |
| npm production dependency audit | One critical, affecting Next.js; exit 1 | FAIL |
| C-02 static PNG/WebP inspection | Existing authoritative inspection seam not established | BLOCKED |
| Backend OpenAPI regeneration/drift | Not executed during this baseline work | NOT VERIFIED |
| MySQL suite, application lint/typecheck/build/browser checks | Not executed during this baseline work | NOT VERIFIED |

### Successful Baseline Commands

From `frontend/`:

```bash
npm run test -- --coverage
npm run check:api-types
npm audit --audit-level=high
npm audit --omit=dev --audit-level=high
```

The audit commands completed but failed their gates; they are not passing checks.

From `backend/`:

```bash
APP_ENV=testing APP_URL=http://localhost DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= CACHE_STORE=array SESSION_DRIVER=array UPDATER_ENABLED=false php -d memory_limit=1G -d pcov.enabled=1 artisan test --coverage --min=75
/usr/bin/time -p env APP_ENV=testing APP_URL=http://localhost DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= CACHE_STORE=array SESSION_DRIVER=array UPDATER_ENABLED=false XDEBUG_MODE=off php -d pcov.enabled=0 artisan test --testsuite=Unit
composer audit --no-interaction
```

Environment overrides applied to these processes only. No `.env`, test
configuration, source include/exclude, threshold, or dependency file changed.

### Coverage Tooling Failures and Recovery

1. Initial backend coverage run exceeded a 120-second tool timeout. It did not produce a usable completion result.
2. Second run allowed 600 seconds: all 1,516 tests passed in 148.89s, but the Artisan coverage report load exhausted its 128 MB memory limit. Exit 255; this run was not a passing coverage gate.
3. Mandatory loop-breaker returned `is_stuck=0.62` and recommended `fresh-approach`. Source inspection of Collision's `Coverage::report()` established that Artisan loads the serialized report after the test process finishes.
4. A fresh full run set the parent PHP process memory limit to 1 GB using `-d memory_limit=1G`. Tests and the unchanged 75% coverage gate passed. No vendor or repository configuration was edited.

### Dependency Audit Findings

Registry-reported findings below are baseline audit evidence, not an independent
exploitability assessment. No automatic dependency fixes were run.

- Production npm audit reports critical advisories against installed Next.js 16.3.8: `GHSA-2464-fhr4-w9xw`, `GHSA-p3m5-59mp-jv5r`, and `GHSA-673q-mjm6-r5xr`.
- Full npm audit also reports high findings for `body-parser`, `undici`, `zod`, and its dependent `shadcn` package. Moderate findings involve Vitest tooling, `fast-uri`, and `ip-address`.
- Composer reports `filament/filament` advisory `PKSA-cnr1-6g7k-bp3d` as medium, plus `symfony/http-foundation` advisory `PKSA-xmwy-rmx5-m7h4` and `symfony/yaml` advisory `PKSA-xz3r-9gp4-4m1z` with empty severity fields. Empty severities are unknown, not evidence of low severity.
- Dependency remediation requires separate approval under this plan. Do not run `npm audit fix`, edit lockfiles, or waive failed gates as slider implementation.

### C-02 Capability Evidence and Stop Condition

- `backend/app/Models/MediaFile.php` stores MIME, size, disk, path, and editable metadata. Its image predicate checks the MIME prefix; it does not establish frame count or static PNG/WebP status.
- `backend/app/Services/Media/Actions/MediaUploadAction.php` sniffs MIME and PDF prefix but does not inspect PNG/WebP animation structure or store authoritative static-image status.
- Searching `backend/app` for animation markers, frame-count inspection, Imagick, and common image inspection calls found no matching inspection seam. The PHP CLI does not load Imagick.
- This evidence does not prove that every possible vendor capability is absent. It establishes that no reusable authoritative application seam has been verified. C-02 remains BLOCKED, not silently satisfied by MIME validation or library presence.
- Stop before application edits. Obtain an explicit feasibility/scope decision for a bounded inspection seam and its tests, or provide evidence of an existing suitable seam. Do not reject all PNG/WebP as a substitute for implementing the approved supported formats.
- Refreshed search after the remediation merge: the only content-sniffing seam
  in `backend/app` remains `finfo` MIME detection inside the gated WordPress
  importer. GD (`gd`) and `exif` are loaded, Imagick is not. Neither GD nor
  `getimagesize` exposes APNG/animated-WebP frame information, so no existing
  capability can confirm static status. C-02 stays BLOCKED pending decision.

### C-02 Feasibility Note (advisory, awaiting decision)

A pure-PHP chunk-header inspector (application code, no new package) can
establish the required evidence deterministically: PNG static = signature plus
chunks with no `acTL`; WebP static = `RIFF/WEBP` with no `ANMF` chunk and, when
`VP8X` is present, its animation flag clear; truncated or malformed structure =
indeterminate = reject with the existing 422 envelope. JPEG keeps ordinary
validation. This is below the 100-LOC scale and unit-testable with byte
fixtures, but it is new inspection code beyond existing capabilities, so it
needs the explicit scope decision the plan requires.

## Current Status: Packet 2A-doc Verified; Packet 2B Ready

The C-02 decision is resolved. Commit `07d941f9` added the approved bounded
PNG/WebP inspector, and commit `c278d97a` hardened malformed-container
rejection. Slice 1A storage is committed as `18bce2db`. Slice 1B API code, tests,
and refreshed plan evidence are committed on `feature/homepage-slider` after
final review (`e7519cf1`). Supplemental Packet 1A regression tests and evidence
are committed in the test-only follow-up changeset. Read-only security/spec
review found no gaps and one low-severity disk-read failure bug, now fixed and
regression-tested.

Slice 1C adds the signed public homepage section, audit/cache observer
registration, and public/admin wire types. Its contract and snapshot tests pass;
final read-only review found no blocking issues. No remote push, release, or
deployment has occurred.

Packet 1C is committed as `05a224ba`. The user-authorized checkpoint is saved in
`instructions/memory.instructions.md` and committed separately as `2e92247`.
Packet 1D now maps the section into the homepage view model with safe legacy
URL handling and rollout defaults. Its code and evidence form the verified local
commit; no push is authorized.

Packet 1D is committed as `be42d53d`. Packet 1E renders the first slide below
the unchanged banner, ahead of services. Its TDD checks, browser verification,
and independent review are complete and recorded in the local changeset.

Packet 1E is committed as `3dc8fdc2`. The user-authorized checkpoint is committed
as `6ee877be`. Packet 1F adds the create-only CMS editor, its test, and new-page
wrapper. Form verification and final review are complete and recorded in the
local changeset. The list/navigation and integrated create-to-public proof remain 1G.

Packet 1F is committed as `ae1fa305`. Packet 1G is committed as `d24876c1`, with
the real create-to-public smoke recorded below. Packet 1H is committed as
`16501506`; its post-commit clean-schema export returned zero artifact diff.
The operator approved a separate documentation-only 1H-auth packet before
Slice 1 approval. No Slice 2 implementation is authorized yet.

### Slice 1B Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| `php artisan test --filter=HomepageSlideCrudTest` | 12 tests / 138 assertions passed | PASS |
| `php artisan test --filter=HomepageSlide` | 16 tests / 150 assertions passed | PASS |
| Full backend suite, coverage disabled | 1,550 tests / 8,398 assertions passed; 107.54s | PASS |
| Pint, dirty files | Passed | PASS |
| PHPStan, default memory | Crashed at configured 128 MB limit | Environment limit; rerun with explicit memory |
| PHPStan, `--memory-limit=1G` | No errors | PASS |
| `php artisan route:list --path=homepage-slides` | Exactly index, store, and show routes | PASS |
| `git diff --check` | No whitespace errors | PASS |

No coverage run was performed for the changed code. The full-suite result above
does not replace the later plan-required coverage gate. No remote push, release,
or deployment has occurred.

### Review Finding and Regression

The reviewer verified Slice 1B against plan packet 1B and spec Sections 4-5.
The public storage disk has `throw=false`, so `get()` may return `null` after
`exists()` succeeds; the old code passed that value to the inspector and
returned HTTP 500. A new HTTP test reproduced 500 before the fix. The request
now returns a `media_file_id` validation error with HTTP 422, and the test passes.
The animated-WebP API fixture now contains a valid 10-byte `VP8X` chunk, so it
proves animation rejection instead of only malformed-container rejection.

The reviewer also noted timestamp formatting differs from one neighboring
resource and an empty CTA URL may use a less-specific error message. Neither
changes endpoint behavior or the agreed wire type; timestamp output will be
pinned by the later OpenAPI contract packet.

### Packet 1A Acceptance Follow-Up

| Check | Actual result | Gate |
| --- | --- | --- |
| `php artisan test --filter=HomepageSlideSchemaTest` | 6 tests / 23 assertions passed | PASS |
| Full backend suite, coverage disabled | 1,552 tests / 8,409 assertions passed; 117.69s | PASS |
| Pint, dirty files | Passed | PASS |
| PHPStan, `--memory-limit=1G` | No errors | PASS |

The test directly requires the anonymous migration and calls `up()` / `down()`
on a disposable SQLite connection. It proves rollback and reapply preserve the
referenced media table and an unrelated row, then restores the original default
connection in `finally`. A separate persisted-field test reloads the slide
from the database and checks all content fields.

### Slice 1C Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| `HomepageSliderContractTest` + `PublicWireShapeSnapshotTest` | 22 tests / 472 assertions passed | PASS |
| Full backend suite, coverage disabled | 1,557 tests / 8,450 assertions passed; 119.96s | PASS |
| Pint, dirty files | Passed | PASS |
| PHPStan, `--memory-limit=1G` | No errors | PASS |
| `cd frontend && npm run typecheck` | Passed | PASS |
| `git diff --check` | No whitespace errors after final review | PASS |

The contract pins default and configured playback settings, exact public item
keys and types, public raster eligibility, soft-deleted media exclusion, stable
ordering, cache refresh after an Admin IT write, audit logging, and required
signature enforcement. No coverage run was performed for changed code; the
plan-required coverage gate remains for the later integrated verification.
Final review confirmed the nullable-relation guard covers a hard-delete race
between slide selection and eager loading. Media-restore cache invalidation is
explicitly deferred to Packet 4A, which already includes the restore scenario.

### Packet 1D Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| RED | Missing mapper import first; minimal defaults-only seam then produced 37 expected failures / 3 passes | Confirmed missing item mapping and composition |
| Dedicated `homepage-slider.test.ts` | 40 tests passed | PASS |
| Mapper regression set | 4 files / 72 tests passed | PASS |
| Full frontend suite | 150 files / 1,503 tests passed; 31.28s | PASS |
| `npm run typecheck` | Passed | PASS |
| Targeted ESLint and `npm run lint` | Passed | PASS |
| `npm run build:validation` | Passed; validation-only prerender fixture gate | PASS, not a release artifact |
| `npm run check:client-boundary` | 160 static files scanned; no transport/HMAC/secret markers | PASS |
| `npm run check:isr-manifest` | Source classification and prerender inventory consistent | PASS |

Tests exercise the real public-media resolver with distinct public and CMS API
origins. They pin null/missing section defaults, empty configured sections,
preserved alt/text/order/CTA, public-media URL shapes, unsafe legacy CTA removal,
invalid image exclusion, and homepage composition without replacing the banner.
Vitest emitted its existing native-config-loader advisory; no suppression or
configuration change was added. No new coverage measurement or browser check
was performed for this data-only packet. Later integrated gates remain required.
Independent review found no scoped defects. A candidate restriction on `..`
path segments was not adopted: the approved CTA contract permits same-site
root-relative paths and does not require a `/storage/` boundary. Existing media
resolver behavior was preserved; shared helper hardening is outside Packet 1D.

### Packet 1E Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| RED | Missing component import; placement failed for absent slider region/heading, while existing services passed | Confirmed missing render and composition |
| Component and placement tests | 9 tests passed | PASS |
| Component/placement/frame/home regression set | 4 files / 33 tests passed | PASS |
| Full frontend suite | 152 files / 1,512 tests passed; 24.08s | PASS |
| `npm run typecheck` and `npm run lint` | Passed after fixes | PASS |
| `npm run build:validation` | Passed on retry after a transient `ENOTEMPTY` in `.next/standalone`; no files manually removed | PASS, not a release artifact |
| Client-boundary and ISR checks | 160 static files scanned; source classification and prerender inventory consistent | PASS |
| Secret scanner with Next production-mode env loading | Two configured local signing values scanned across static/server/standalone output; no matches | PASS for this validation output |
| Browser: 375px and 1440px | Four contrast modes, no horizontal overflow, one h1/banner, banner-slider-services order, no console/runtime errors | PASS |
| Keyboard CTA | Enter navigated to `/hubungi-kami` in the same tab at both widths; target 195.53 by 44 CSS pixels | PASS |
| Text and focus contrast | Minimum description 7.53:1, CTA 10.58:1, focus outline 8.65:1 | PASS |
| Long-content browser stress | 180-character title and 1,000-character description at 200% text scale; 375/759/760/1440px | PASS after grid fix |
| Independent reviewer verdict | SHIP at Packet 1E scope; all listed findings resolved or accepted with evidence | PASS |

The first desktop implementation clipped long content because the text panel
was absolutely positioned inside an overflow-hidden, image-sized frame. The
browser regression reproduced a panel top of -1,132.875px against a slide top
of 383px at 760px width. Grid stacking keeps the panel in normal flow and grows
the image area with it. A light outline replaces amber on the red panel, whose
initial adjacent contrast was only 1.79:1. Yellow-black mode deliberately keeps
the inherited yellow-on-black CTA (17.95:1 text contrast). Controls, timers,
autoplay, and image-error recovery remain with later packets.

Browser checks used a disposable SQLite database, process-only environment
overrides, existing local images, labeled fixture text, and real signed public
reads. No production DB, `.env`, shared banner/service component, or API contract
was modified. The temporary servers were stopped. The fixture harness initially
inherited the cPanel public-disk root; its local process override corrected the
503 without changing backend source. Screenshots and JSON evidence are under
`/private/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/opencode/slider-1e-3JgiY2/`.

Antislop was explicitly selected for implementation-time checks. The local
Impeccable context launcher was not executable; existing `PRODUCT.md`,
`DESIGN.md`, code, and the approved layout B supplied the fallback context.
This was a narrow extension, not a redesign. Next dev regenerated one heading
level in `frontend/AGENTS.md`; the generated block is retained, not hand-edited.
No new coverage measurement was performed; later integrated gates remain open.
The first bare-shell secret scan refused to run because its environment lacked
signing values. Loading the same local environment used by Next via
`@next/env.loadEnvConfig(process.cwd(), false)` and importing the existing
scanner passed without changing the scanner or printing values. This is not
release-package or production-secret verification.

#### UI Delivery Gate: Packet 1E Only

- Hard gate: PASS. Escaped configured content, optional empty omission, no
  fabricated production assets, working same-tab CTA, keyboard focus, minimum
  touch target, and AA text/non-text contrast are covered by tests and browser
  evidence above. Fixture text is visibly labeled and confined to disposable DB.
- Purpose gate: PASS. The solid red panel makes configured text readable over
  arbitrary photos. Grid stacking preserves the approved overlay and long-text
  resilience; the mobile stack preserves reading order.
- Liveliness: PASS. ENERGY 1 / RHYTHM 1 / MOTION 1 inherits the established court
  palette and typography; static presentation matches this packet's scope.
- Craft and quality: PASS. Real signed reads, both viewport classes, all four
  contrast variants, 200% text stress, focus, and actual CTA navigation were
  exercised. The reviewer verified the listed fixes and returned SHIP at this
  packet's scope, not a whole-site accessibility approval.

### Packet 1F Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| Initial RED | Editor test failed to resolve the missing editor module | Confirmed missing feature |
| Review regression RED | Two failures reproduced concatenated 422 messages and stale media rejection after replacement | Confirmed defects |
| CTA-clear regression RED | Stale pairing error remained after clearing both optional fields | Confirmed defect |
| Editor tests | 9 tests passed | PASS |
| Full frontend suite | 153 files / 1,521 tests passed; 25.66s | PASS |
| Typecheck and full ESLint | Passed after fixes | PASS |
| `npm run build:validation` | Passed | PASS, not a release artifact |
| Client-boundary and ISR checks | 162 static files scanned; classification and prerender inventory consistent | PASS |
| Secret scan with Next env loading | Two local signing values scanned across static/server/standalone output; no matches | PASS for this validation output |
| Backend `HomepageSlideCrudTest` | 12 tests / 138 assertions passed | PASS |
| Browser form checks | 375/1440px, real fixture login and media API, no runtime/console errors | PASS at editor scope |
| Browser stress | 250-character filename wraps; form scroll width equals 295px client width | PASS after fix |
| Inline error contrast and touch targets | 9.97:1 error contrast; all editor buttons 44px tall | PASS after fixes |
| Independent verdict pass | SHIP at Packet 1F scope; listed fixes resolved or accepted | PASS |

The editor reuses `useResourceForm`, `useFormDirty`, JSON `adminCreate`, the real
Media Library browser, and the admin asset resolver. Local MIME/disk/trash
eligibility does not replace server PNG/WebP inspection. Tests cover required
fields, numeric media ID/order, inactive default and activation, editable alt,
retained input after transport or 422 failure, replacement and retry, paired CTA
clearing, dirty-state propagation, duplicate submission, and requested success
navigation. Multiple server messages are joined for display rather than rendered
as an array. Replacing media clears its stale field error and summary.
The reviewer accepted the lighter local URL syntax check because server-side
destination validation remains authoritative and rejects unsafe writes. No
shared validator, transport, picker, or API contract was changed.

Browser checks exercised required inline errors without a POST, unsupported SVG
rejection, decoded JPEG preview, independently edited alt, activation, local
unsafe-CTA rejection, clearing both CTA fields/errors, and closing the real
picker with Escape. No valid create or cancel/list landing was attempted: those
destinations are deliberately staged for Packet 1G. This is not the integrated
create-to-public smoke test. The first browser pass exposed a long filename
expanding a 295px form to a 2,910px scroll width, 32-36px buttons, and 3.88:1
error text. Local wrapping, minimum heights, and the existing dark-red token
fixed those findings without changing shared UI components or global CSS.

The disposable fixture initially served relative asset paths on the backend,
then cross-origin HTTP assets blocked by the unchanged CSP. The mandatory Jev
loop-breaker returned `is_stuck.noul=0.37`, action `fresh-approach`; the fixture
was moved to same-origin local assets through a process-only disk URL override.
No CSP relaxation or production configuration change was made. Final screenshots
and JSON evidence are `cms-editor-{1440,375}.png`, `cms-editor-evidence.json`, and
`cms-stress-evidence.json` in the temporary Packet 1E evidence directory above.
The fixture servers were stopped after verification.

#### UI Delivery Gate: Staged Packet 1F

- Editor behavior: PASS. Existing CMS conventions, accessible labels and inline
  feedback, real picker and preview, preserved input, keyboard dialog dismissal,
  44px controls, and measured AA error contrast are verified.
- Purpose and restraint: PASS. No new assets, libraries, shared-component edits,
  API changes, or list/navigation features. ENERGY 1 / RHYTHM 1 / MOTION 1 follows
  the existing operational CMS rather than changing its design.
- Integration boundary: PENDING 1G by the approved plan. Successful navigation
  and the cancel destination are not yet live; only the unit-requested success
  path is asserted. Full feature delivery is not claimed.

No new coverage measurement or production release verification was performed;
later integrated gates remain required.

### Next Action

1. Continue with Packet 2B CMS edit/delete controls. Packet 2A-doc is committed
   and its post-commit export/type gates passed. Do not push.

### Packet 1G Verification Evidence (2026-10-26)

Status at capture: **Packet 1G verified; commit follows in the same changeset.**

| Check | Actual result | Gate |
| --- | --- | --- |
| Initial RED | New list test could not resolve the module; layout test failed on the missing `Slider Beranda` entry | Confirmed missing feature |
| List/navigation tests | 13 passed (6 page + 7 layout) | PASS |
| Full frontend suite | 154 files / 1,528 tests passed | PASS |
| Typecheck and full ESLint | Passed | PASS |
| `check:client-boundary` | 162 static files scanned, clean | PASS |
| Independent review | SHIP at Packet 1G scope; no bug/risk/security findings | PASS |
| Dev-mode integrated smoke | Create → HTTP 201, CMS landing, public title/image/button, unchanged banner/services, screenshots, keyboard CTA; final console assertion recorded 4 `AbortError` log entries | Functional steps PASS; console gate FAILED in dev |
| AbortError root cause | Browser instrumentation: `usePaginatedList` effect cleanup aborts the superseded first fetch (React StrictMode dev double-mount); replacement fetch returned 200 with rendered rows; the shared transport logs every dev-mode error | Explained, not a defect; shared logging intentionally untouched in 1G |
| Production-runtime rerun | `next build --webpack` (real signed prerender reads, no validation fixture) + standalone `next start` behind the loopback proxy; create → 201, ISR-refreshed public homepage within the 60 s revalidation policy, single POST, all admin slide responses 2xx | PASS, console and real-request gates clean |
| Console/failed-request gates (production) | 0 console errors; 0 real failed requests; 129 `net::ERR_ABORTED` RSC prefetch cancellations recorded separately as benign | PASS |
| Screenshots | `integrated-list-{1440,375}.png`, `integrated-public-{1440,375}.png`; no document overflow at either width | PASS |

Notes:

- The dev-only console entries originate in the shared `cms-admin/core.ts`
  error log, which is disabled in production by design. Fixing the log filter is
  a shared-transport change outside Packet 1G; existing list error/retry
  behavior is covered by page tests and still surfaces real failures.
- The local validation build (`build:validation`) bakes validation-fixture
  prerenders by design and is not a release artifact. The production-runtime
  rerun therefore used a webpack build without the validation fixture, matching
  the release-build requirement to reach a live backend.
- A 64-hex runtime signing key was generated for the disposable fixture only;
  the short `testapikey` remains valid exclusively in non-production. Fixture
  servers were stopped after verification; no production configuration changed.

### Packet 1H Verification Evidence (2026-10-26)

Status: committed as `16501506`. Schema tests, quality gates, independent review,
and the post-commit clean-schema zero-diff gate passed. The operator approved a
separate Packet 1H-auth before Slice 1 approval, rather than exceeding 1H's
five-file implementation cap.

#### Impact Record

The five packet files are the generated backend OpenAPI artifact, the existing
`HomepageSliderContractTest`, and exactly three documentation-only source seams:

- `backend/app/Services/HomepageService.php`: an explicit `@scramble-return`
  shape preserves nullable public CTA fields that ordinary inference lost.
- `backend/app/Http/Controllers/Api/V1/Public/HomepageController.php`: required
  signing headers, optional build-key ID, canonical-signing description, and 401.
- `backend/app/Http/Controllers/Api/V1/Admin/HomepageSlideController.php`:
  session/Origin/CSRF descriptions and parameters, plus 403 and 419 responses.

No executable request, response, authorization, or persistence logic changed.
The public/controller runtime remains covered by existing HTTP tests. The
hand-maintained frontend wire types, frontend OpenAPI input, and generated
frontend types were not changed or synchronized.

#### Measured Checks

| Check | Actual result | Gate |
| --- | --- | --- |
| RED against the stale export | Four new document tests failed; all five existing HTTP tests passed with `APP_URL=http://localhost` | Confirmed missing contract |
| First generated export | Admin fields, envelopes, and limits passed; public CTA nullability and signing-header documentation still failed | Inference gaps identified |
| Contract and wire snapshot tests | 26 passed / 578 assertions | PASS |
| Full backend suite | 1,561 passed / 8,556 assertions; 134.51s | PASS |
| Full frontend suite | 154 files / 1,528 tests; 25.08s | PASS |
| Full Pint | Passed | PASS |
| Larastan via `composer analyse -- --no-progress` | No errors using the canonical 1 GB process budget | PASS |
| Frontend lint and strict typecheck | Passed | PASS |
| Existing `check:api-types` | Passed without changing its inputs | PASS for frontend-spec/type consistency only |
| Client-boundary and ISR checks | 163 static files scanned; source/prerender classifications consistent | PASS |
| Bundle ledger | 25 / 200 total attempts, 0 / 240 in the rolling minute | PASS |
| Secret scan | Two locally configured signing values checked across static/server/standalone output, no leakage | PASS for local build output |
| Unit-only SLA, PCOV disabled | 186 tests / 570 assertions; 3.54s real wall time | PASS, under the 10s target |
| Pre-commit clean-schema regeneration | Identical SHA-256 after recreating the disposable SQLite schema | PASS, post-commit git drift gate still required |
| Independent review | SHIP at 1H scope, with the stale-export catch-up and loopback test environment recorded | PASS |
| Post-commit export drift | Fresh SQLite schema, canonical export, `git diff --exit-code -- backend/storage/api-specs/openapi.json` returned 0 | PASS |

Export used `composer scramble:export -- --no-interaction` with `APP_ENV=testing`,
file-backed SQLite, empty `DB_URL`, array caches/sessions, and Updater/import
execution disabled. Only cached config was cleared. The original and recreated
SQLite files live in the approved OpenCode temporary directory, not dev storage.

Scramble reports two pre-existing, non-slider diagnostics: `VR002` on the gallery
update rule's null media-type inference and `JR001` on `MediaFileStatsResource`'s
unknown model. Neither warning was suppressed. The regenerated artifact also
catches up previously stale personnel-profile/password routes and existing
collection/post/SIPP documentation. No hand edits or unrelated source fixes were
made to force a smaller generated diff.

The API-type check compares the frontend's own committed spec to its generated
types. Its success does not assert equality with the newly exported backend
spec, and does not supersede the hand-maintained-wire-types ADR.

All backend test commands above used `APP_URL=http://localhost`: the local
developer APP_URL points to the public API host, which returns 404 for admin
routes. The existing PHPUnit configuration does not force a loopback APP_URL.
No PHPUnit configuration or host gate was weakened to obtain these results.

The inherited bearer security strategy is an existing documentation limitation.
GETs can use a bearer token with the exact CMS Origin, but bearer-only POSTs
still fail CSRF. The SPA's cookie-session flow and CMS host will be pinned in
the separately approved Packet 1H-auth, without altering runtime authentication.

### Packet 1H-auth Verification Evidence (2026-10-26)

Status: committed as `7b97c345`. Implementation, measured gates, independent
review (SHIP), and the post-commit clean-schema zero-diff check passed.

The operator explicitly approved this follow-up through the scope-split question.
It changes exactly three implementation files: `AppServiceProvider.php`, the
existing slider contract test, and the generated backend OpenAPI document.
Scramble transforms are restricted to `HomepageSlideController::index`, `store`,
and `show`. They publish the pinned CMS API server and a cookie security scheme.
GET permits either session cookie or the existing bearer scheme; POST requires
the cookie session and the separately documented CSRF header. Runtime middleware,
routes, controllers, global documentation policy, and frontend inputs are unchanged.

| Check | Actual result | Gate |
| --- | --- | --- |
| RED | New effective-server/session-security test failed against the committed 1H artifact; ten existing tests passed | Confirmed missing documentation |
| GREEN, focused | CRUD, slider contract, public wire snapshots, and existing in-process OpenAPI shape suite: 46 tests / 763 assertions | PASS |
| Final contract/snapshot rerun | 28 tests / 600 assertions; 2.20s | PASS |
| Full backend suite | 1,563 tests / 8,578 assertions; 131.93s | PASS |
| Full frontend suite | 154 files / 1,528 tests; 27.37s | PASS |
| Full Pint and Larastan | Passed, no errors | PASS |
| Frontend lint/typecheck and unchanged-input API-type check | Passed | PASS |
| Semantic export diff | Only `/admin/homepage-slides` and its show path changed; global servers/security unchanged | PASS |
| Independent review | SHIP; vendor APIs, effective server inheritance, and security alternatives verified | PASS |
| Post-commit export drift | Fresh disposable SQLite schema and canonical Composer export; root `git diff --exit-code -- backend/storage/api-specs/openapi.json` returned 0 | PASS |

The generator lifts a server shared by operations to the path level. The test
therefore resolves effective operation/path/document server inheritance, rather
than insisting on one serialization layout. It still rejects the public server
and pins unchanged policy on an unrelated admin operation. The session scheme
uses the standard `web-cms-admin-session` name and documents deployment overrides.

Slice 1 now supports the first complete path: Admin IT selects existing media,
creates an active slide, returns to the CMS list, and sees its actual content
on the public homepage after ordinary cache freshness. Packet 1G records the
real browser proof and unchanged banner/services. Editing/deleting collection
records and interactive playback remain later slices. Their implementation has
not started. The 2A-doc handoff records that its new methods must be added to
the scoped documentation transform. Explicit operator approval is still required
before Slice 2; the operator subsequently provided that approval ("setuju") on
2026-10-26. No remote push, release, or deployment has occurred.

### Packet 2A Verification Evidence (2026-10-26)

Status: implementation and final verification passed; independent review returned
SHIP. The code and this evidence form the local Packet 2A commit. The dependent
2A-doc export remains required before 2B or any Slice 2 delivery gate.

- RED: 14 new CRUD tests returned 405 while all 12 old CRUD tests passed.
  Two new warmed-cache/audit tests returned 405 while all 11 old contract tests
  passed. Routes and controller methods were not implemented at that point.
- GREEN: add `update` and `destroy`, enable the API resource routes, and reuse
  `slideData()` for whitelisted merged state. Deletion touches the slide model
  only. Response serialization and shared media storage are unchanged.
- First implementation exposed the staged validation defect:
  `Validator::validateSometimes|required does not exist`. Split the compound
  rule into separate array entries. A successful activation fixture also needed
  real image bytes, rather than a factory-created media row alone. No media
  eligibility condition was relaxed.
- Focused suite: 39 tests / 492 assertions passed before the final two extra
  single-field-null CTA probes; those probes also passed. Coverage includes
  omitted fields, CTA pairing, order/publication, role/host rejection, missing
  IDs, static-image validation, repair/deactivation with unavailable media,
  shared-byte preservation, warmed-cache invalidation, and audit logs.
- Full backend suite: 1,579 tests / 8,781 assertions passed in 134.21s before
  the extra CTA assertions. Frontend: 154 files / 1,528 tests passed; typecheck
  and lint passed. Full Pint and canonical Larastan passed.
- Final serial backend rerun including single-field-null CTA probes: 1,579
  tests / 8,791 assertions passed in 121.27s. An intervening run failed two
  WordPress importer file-existence assertions. The importer-only suite then
  passed (10 tests / 43 assertions), and the serial full rerun passed without
  source changes. Filesystem-test interference is suspected, not proven; no
  importer changes or assertion suppressions were made.
- Final focused rerun: 39 tests / 502 assertions passed. Full Pint and canonical
  Larastan were rerun clean. Independent review found no Packet 2A defects and
  confirmed the required 2A-doc follow-up. All backend commands used
  `APP_URL=http://localhost`; the pre-existing PHPUnit host override gap was not
  mixed into this packet.

No new UI controls, schema export, provider documentation-policy changes, or
frontend wire changes belong to this packet. 2A-doc owns the export assertions,
new operation documentation, provider method allowlist, and clean-schema drift.

### Packet 2A-doc Verification Evidence (2026-10-26)

Status: committed as `fd6f9a9a`, independently reviewed SHIP, and verified with
zero post-commit export drift. No 2B UI changes have started.

Implementation impact is four files: the existing slider contract test,
generated `backend/storage/api-specs/openapi.json`, and documentation-only
changes in `AppServiceProvider.php` and `HomepageSlideController.php`. There
are no runtime CRUD, validation, middleware, or frontend wire changes.

| Check | Result |
| --- | --- |
| RED | Two export tests failed against the committed artifact; twelve existing tests passed |
| Contract/snapshot tests | 31 passed / 702 assertions |
| Full backend suite | 1,580 passed / 8,871 assertions; 128.86s |
| Full frontend suite | 154 files / 1,528 tests; 27.69s |
| Full Pint and canonical Larastan | Passed, no errors |
| Frontend typecheck/lint | Passed |
| Existing frontend API-type check | Passed without input mutation |
| Pre-commit export repeat | Same SHA-256 after recreating the disposable SQLite schema |
| Semantic export diff | Only `/admin/homepage-slides/{homepageSlide}` changed; global servers/security unchanged |
| Independent review | SHIP; vendor APIs, clone safety, scoped method resolution, and effective transport policy verified |
| Post-commit export drift | Recreated SQLite schema, canonical export, root `git diff --exit-code -- backend/storage/api-specs/openapi.json` returned 0 |
| Post-commit frontend API-type check | Passed again without input mutation |

The provider explicitly documents both PUT and PATCH for the existing update
route, and includes update/destroy in the slider-only CMS server/session policy.
Update and delete descriptions pin merged-state CTA validation, static-image
eligibility, safe repair/deactivation, 422 failures, and shared-media retention.
Origin/CSRF parameters and applicable 200/204/401/403/404/419/422 responses are
documented; the 204 response has no body.

Scramble initially reused the create schema's required fields for update. The
documentation transform clones that schema, preserves all field types/limits,
and removes only the update schema's required list. Create remains unchanged
and separately tested. Two unsuccessful schema-lookup attempts triggered the
mandatory loop-breaker (`is_stuck.noul=0.82`, action `fresh-approach`). Runtime
generator inspection showed that the internal registry uses the fully qualified
FormRequest class name, not the serialized short name. Using the verified class
key corrected the export without modifying runtime validation or hand-editing JSON.

The export procedure reuses 1H's isolated environment and a separate disposable
file-backed SQLite schema. Existing non-slider Gallery `VR002` and
MediaFileStatsResource `JR001` warnings remain recorded and unsuppressed.

### Packet 2B Verification Evidence (2026-10-26)

Status: implementation and verification passed; independent review returned
SHIP. This evidence accompanies the local Packet 2B commit. Packet 2C has not
started. No push, release, or deployment occurred.

The implementation changes exactly five source files: the editor and its test,
the list page and its test, and the new `[id]/edit/page.tsx` route. Shared hooks,
media picker, transport, and dialog components remain unchanged.

- RED: 10 new behavior tests failed while 14 existing tests passed. The route
  wrapper test separately failed because its module did not exist.
- GREEN: 26 focused tests passed, including safe load failures, route validation
  and remount, independent alt text, omitted unchanged media, replacement,
  retained failed edits, delete cancellation/retry, and pagination clamp.
- Full frontend suite: 154 files / 1,539 tests passed. Typecheck, full ESLint,
  client-boundary check, ISR-manifest check, API-type check, and secret scan
  passed. The production webpack build used the live signed fixture backend,
  not the empty-CMS validation gate. No backend source changed.
- Real production browser smoke: three creates returned 201, two updates
  returned 200, cancellation sent no DELETE, and confirmed deletion returned
  204. API requests were not mocked. Updated order and inactive state were
  verified through the real API. Unchanged updates omitted `media_file_id`.
- The invalid-ID route rendered an alert without fetching a slide. The mobile
  editor measured 375px client width and 375px scroll width. Post-login console
  and runtime errors were empty. Desktop list, mobile editor, and mobile delete
  screenshots were opened for visual inspection.
- Shared media survived deletion: the backend row remained untrashed and all
  70,092 physical bytes retained the original SHA-256. HTTP image bytes also
  remained unchanged.
- Touch-target RED measured 36px footer buttons and a 16px close button. Scoped
  list-page portal selectors raised all three to at least 44px without changing
  the shared dialog. Production destructive-label contrast measured
  4.7698900124065196:1, exceeding AA's 4.5:1 threshold.
- Independent read-only review returned SHIP with no blockers. The pre-existing
  shared hook comments incorrectly claim admin-client error handling; they were
  not changed. The new list-page comment correctly explains local feedback.

Browser evidence lives in the disposable `slider-1e-3JgiY2` fixture directory:
`packet-2b-evidence.json`, `packet-2b-dialog-a11y.json`, and `packet-2b-*.png`.
The optional screenshot-only harness adjustment to close the inherited sidebar
after resizing was not rerun; it does not alter the recorded passing smoke.

Antislop delivery gate for this bounded CMS addition:

- Hard gate PASS: working edit/delete controls, real API responses, clean
  console, no mobile overflow, measured AA contrast, and 44px dialog targets.
- Purpose gate PASS: existing CMS colors, typography, table, and form layout
  preserve operational consistency; destructive styling identifies deletion.
- Liveliness PASS: ENERGY 1 / RHYTHM 1 / MOTION 1 suits the established court
  administration UI. No new decorative assets, animations, or invented claims.
- Craftsmanship PASS: automated loading/empty/error/retry coverage, guarded
  failed loads, media-preservation evidence, and retained user edits.

### Packet 2C and Slice 2 Verification Evidence (2026-10-26)

Status: implementation, quality gates, real-API browser verification, and
independent review passed. This evidence accompanies the local Packet 2C
commit. Slice 3 still requires explicit operator confirmation. No push, release,
or deployment occurred.

Implementation remains three source files: `homepage-slider.tsx`, its CSS
module, and its existing test file. No dependencies, assets, timers, global
keyboard handlers, or shared-component changes were added.

| Check | Result |
| --- | --- |
| RED | 12 new slider behavior tests failed; six prior tests passed |
| Focused GREEN | 18 slider tests and 27 placement/frame tests passed |
| Full frontend | 154 files / 1,551 tests passed |
| Frontend quality | All checks listed below passed |
| Production build | Live-backend webpack build passed |
| Backend full rerun | 1,580 tests / 8,871 assertions passed in 126.18s |
| Backend quality | Full Pint and canonical Larastan passed |
| Independent review | SHIP, no blocking findings |

Frontend checks included typecheck, full ESLint, client-boundary, ISR manifest,
API-type check, and secret scan. The production webpack build used the live
signed fixture backend, without the empty-CMS validation gate.

The new evidence section passes markdownlint with zero issues. Whole-document
lint retains 114 existing findings across the historical plan and ledger,
matching the committed baseline. No suppressions or unrelated cleanup were
added; the existing architecture-file lint directive remains unchanged.

The first full backend run passed 1,578 tests but two existing
`IntegrationSyncHeartbeatTest` tests timed out fetching the unmocked Badilum
RSS URL. Their HTTP fake covers only `rss.pt-yogyakarta.go.id`, whereas the
expanded defaults include Badilum and PT Samarinda. The focused heartbeat suite
then passed (five tests / 11 assertions) without edits, and the serial full
rerun passed unchanged. Why the source set differed between runs was not
established. No assertions, mocks, migrations, or RSS production code were
changed or suppressed to obtain the passing rerun.

Manual navigation retains the selected ID across reorder and clamps a missing
ID to the first visible item. The remembered ID is cleared on an empty
collection. A nonempty removal followed by reintroduction of the same ID can
restore the earlier choice; independent review accepted this identity-based
behavior. Once manual navigation begins, a changed current position/title can
produce one concise polite status update, including a content-changing refetch;
identical refetches and focus moves do not change the status. No whole-content
live region or hidden focusable CTA exists.

Browser verification used the copied production runtime and the real signed
backend, with no API mocks or cache bypass:

- Previous/next activated with Space/Enter and wrapped at both ends. Focus
  remained on the persistent navigation control after a slide change.
- Both fixture CTAs opened their configured destinations in the same tab using
  Enter: `/hubungi-kami` and `/kebijakan-privasi`. Only the active CTA existed.
- Tab/Enter visited all ten stress indicators in native DOM order. Each selected
  its matching content and `aria-current` state. Computed keyboard focus outlines
  measured 3px; final Next wrapped from slide ten to slide one.
- All controls measured at least 44px in both dimensions. Document width equaled
  scroll width at 375px and 1440px. Opened desktop/mobile screenshots confirmed
  the approved desktop overlay and mobile stacked layout.
- Two CMS edits returned 200. Changing A's order made B the first public slide;
  deactivating B then left A alone and removed navigation controls. Both changes
  appeared through normal requests under the existing 60-second ISR policy.
- Banner image and service link destinations stayed unchanged. Post-login CMS
  and public console/runtime errors were empty.

Stress verification used ten real disposable fixture rows, a 250-character
title, and a 2,000-character description. At widths 375, 760, and 1440px, both
100% and 150% text scale retained all content inside the slide without document
overflow or clipped text. The ten indicators wrapped and remained operable.
Computed navigation-label contrast passed AA in every supported mode:

| Mode | Ratio |
| --- | --- |
| Default | 7.295896191258713:1 |
| Dark | 17.761578821081777:1 |
| High contrast | 10.977502629025384:1 |
| Yellow/black | 17.952852278183645:1 |

Temporary evidence in `slider-1e-3JgiY2` includes `packet-2c-evidence.json`,
`packet-2c-stress-evidence.json`, `packet-2c-tab-evidence.json`, screenshots, and
the production build log. No temporary fixture data is repository content.

Antislop delivery gate:

- Hard gate PASS: real manual controls/CTA navigation, visible keyboard focus,
  measured AA contrast, 44px targets, clean console, and responsive stress checks.
- Purpose gate PASS: judicial-red ghost controls on court paper separate actions
  from content; filled versus outlined indicators identify selection beyond color.
- Liveliness PASS: ENERGY 1 / RHYTHM 1 / MOTION 1 preserves the established court
  presentation. No decorative assets, invented claims, or new animation.
- Craftsmanship PASS: stable-ID selection, zero/one-item transitions, escaped
  content, long-text resilience, and unchanged banner/service composition.

### Packet 3A Verification Evidence (2026-10-26)

The operator approved Slice 3 with "lanjut" after the Slice 2 demonstration.
Packet 3A implements persistence/validation only. Settings controls and public
playback remain in Packets 3B and 3C. No push, release, or deployment occurred.

The implementation changes exactly five files: the additive settings migration,
`SettingController.php`, the new `HomepageSliderSettingsTest.php`, the existing
slider contract test, and the generated backend OpenAPI artifact. No provider,
shared transport, frontend wire types, or authorization policy changed.

- RED: 28 settings cases failed while four passed. Missing defaults/migration,
  permissive invalid values, and noncanonical JSON persistence caused failures.
  A separate export test failed against the committed artifact's missing
  playback documentation before annotations or export changes were made.
- GREEN: 32 settings tests passed, including canonical JSON/string transport,
  inclusive bounds, rejected fractions and invalid booleans, missing values,
  whole-batch rejection, typed public output, warmed-cache invalidation, audit,
  guest/staff denial, and public-host rejection.
- Migration tests invoke only this specific migration on an isolated disposable
  connection. Separate fixtures verify preservation of pre-existing operator
  values on repeated up and removal/recreation of feature keys on down/up.
  Unrelated sentinel rows remain unchanged. No batch rollback runs.
- Strict validation precedes the existing normalizer's permissive branches and
  all database writes. Autoplay stores `true`/`false`; interval stores a decimal
  integer string. Existing `Setting::publicMap()` produces boolean/integer
  values. Other setting keys retain their existing behavior.
- Float rejection tests use `JSON_PRESERVE_ZERO_FRACTION`, ensuring `5000.0`
  reaches the HTTP seam as a JSON float instead of silently becoming `5000`.

| Check | Result |
| --- | --- |
| Focused settings/contract/snapshot suite | 70 tests / 896 assertions passed |
| Full backend | 1,613 tests / 9,043 assertions; 142.81s |
| Full frontend | 154 files / 1,551 tests passed |
| Backend quality | Full Pint and canonical Larastan passed |
| Frontend quality | Typecheck, full ESLint, boundary, API types passed |
| Validation build | Passed; no live browser claim for this backend packet |
| ISR manifest and secret scan | Passed |
| Pre-commit clean-schema export | Identical SHA-256 on a fresh disposable DB |
| Independent review | SHIP, no bugs or security findings |

Contract tests retain rolling-deployment fallback coverage by explicitly
removing the new keys before asserting absence and fallback values. The public
setting-value fixture now updates the migrated defaults rather than attempting
duplicate inserts. Existing wire assertions remain intact.

OpenAPI changes only `/admin/settings`; root servers, security, components, and
all other paths remain unchanged. The controller description pins both keys,
defaults, accepted string/JSON values, interval bounds, and whole-batch 422
rejection. The key-dependent value schema is now unconstrained instead of
incorrectly string-only: existing structured setting values and new JSON
booleans/integers share this generic transport. Runtime validation still enforces
the actual per-key contract.

Exports use the canonical Composer script against fresh file-backed SQLite in
the approved temporary directory, with testing environment, empty `DB_URL`,
array cache/session stores, and Updater/import execution disabled. No dev or
production database is migrated. Pre-commit SHA-256:

```text
56f0a7f83591137ac1b2a908f01cd3b4cc10d26543eb13e1c95fd283bd37e610
```

The two existing non-slider Scramble warnings remain unsuppressed. Independent
review returned SHIP. The new evidence section passes Markdown lint with zero
issues.

Implementation commit `49c7dced` passed the post-commit gate: the canonical
export against another fresh disposable SQLite schema retained the SHA-256
above, and root `git diff --exit-code -- backend/storage/api-specs/openapi.json`
returned zero. The frontend API-type check passed again with unchanged inputs.
Packet 3B may now proceed. No settings UI or autoplay timer is part of 3A.

### Packet 3B Verification Evidence (2026-10-26)

Status: implementation, frontend gates, independent review, and real-API browser
verification passed. This packet adds CMS configuration only, not public timers
or pause controls. No push, release, or deployment occurred.

The operator explicitly approved expanding the original three-file packet to
four source files: the new settings component and test, the list-page insertion,
and its existing test fixture. Shared hooks, clients, switch/dialog components,
generic Settings page, backend code, and public playback remain unchanged.

- RED: all 15 new tests failed before the settings module existed. GREEN caught
  controls remaining enabled during a save; the component now disables the
  whole fieldset while loading, on failed load, and during a pending save.
- Existing list tests exposed missing settings transport mocks. The operator
  approved adding `adminRequest`/`adminUpdateSettings` mocks and a grouped default
  response. One list-loading test now waits for that independent settings mock
  to settle before its original status assertion. All old assertions remain.
- The component reuses `useSettingsForm`, compares autoplay against the literal
  string `true`, validates integer milliseconds within 5000..30000, and submits
  only the two feature keys. A local ref prevents same-tick duplicate saves;
  the unchanged hook guards failed or incomplete loads.
- Tests cover failed load/retry, failed save/retry with edits retained, canonical
  false, both interval boundaries, rejected fractions/range errors, only-two-key
  payloads, pending controls, duplicate submission, and independent list CRUD.

| Check | Result |
| --- | --- |
| New settings tests | 15 passed |
| Focused settings/list/editor/generic-settings | 53 passed |
| Full frontend | 155 files / 1,566 tests passed |
| Typecheck and full ESLint | Passed |
| Client boundary, ISR manifest, API types | Passed |
| Live-backend webpack production build | Passed |
| Secret scan | Passed across static/server/standalone outputs |
| Independent review | SHIP, no bugs, security findings, or spec gaps |

No backend suite was rerun for this frontend-only packet. The immediately
preceding Packet 3A full backend evidence remains 1,613 tests / 9,043 assertions.

Production browser verification used actual API calls and signed public reads:

- Initial canonical false loaded unchecked with interval 6000. Keyboard Enter
  saved true/8500, then false/6000. Both PUTs returned 200 and carried exactly
  `homepage_slider_autoplay` and `homepage_slider_interval_ms` as strings.
- Fresh signed homepage responses returned corresponding JSON booleans and
  integers immediately after each save. Reload retained both configurations.
- Unrelated site-name, TTS, and accessibility settings stayed unchanged.
- Fresh browser contexts at 375px and 1440px had equal document/scroll widths.
  Screenshots were opened to inspect the new settings card. Post-login console
  and runtime errors were empty. No API response was mocked.
- Clicking the switch label toggled it; Space toggled it back. Tab reached the
  interval field and save button. The clickable label measured 245x44px, input
  128x44px, and save button approximately 204x44px.
- A fractional interval stayed visible after validation failure and sent no PUT.
  Correcting it allowed a successful real save. Error-text contrast measured
  4.6349805213254625:1; success-text contrast measured 4.805582249378938:1.

Two initial harness runs timed out trying to close the inherited sidebar during
viewport resizing. The mandatory loop-breaker chose `fresh-approach` with
`is_stuck.noul=0.69`. Independent contexts per viewport removed that unrelated
transition race; the full smoke then passed without production-source changes.
A separate accessibility probe was scoped to the component alert rather than
Next.js's route announcer before its passing rerun.

Evidence in the disposable `slider-1e-3JgiY2` directory includes
`packet-3b-evidence.json`, `packet-3b-a11y.json`, desktop/mobile screenshots, and
the production build log. Fixture credentials and signing values are not logged.

Antislop delivery gate:

- Hard gate PASS: actual saves and reloads, keyboard toggle/save, measured AA
  feedback contrast, 44px click targets, clean console, and no card overflow.
- Purpose gate PASS: existing operational CMS card, labels, switch, and colors
  group the two playback settings without changing generic settings behavior.
- Liveliness PASS: ENERGY 1 / RHYTHM 1 / MOTION 1 preserves the court workspace
  presentation, with no new assets, decoration, or invented claims.
- Craftsmanship PASS: loading/error/retry states, guarded saves, retained edits,
  duplicate protection, independent list behavior, and real public-wire evidence.

### Packet 3C Verification Evidence (2026-10-27)

Implementation, parent quality/browser gates, and independent review passed.
This evidence accompanies the local commit. Slice 4 requires confirmation
after the Slice 3 demonstration. No push, release, or deployment occurred.

Exactly four source files implement this packet: the new playback hook and the
existing public slider, CSS module, and component test. No settings UI, backend,
shared rotating hook, accessibility UI, dependency, or asset changed. Runtime
image-failure filtering remains Packet 4B.

- RED: 15 failed / 19 passed across 34 slider tests. Failures proved missing
  advance, pause controls, and motion gating. Existing disabled/single-item
  guards already passed and remain regression checks.
- GREEN: all 34 slider tests and 27 placement/home-screen/frame tests passed.
  The prior no-autoplay assertion was updated for this approved packet; all
  other manual navigation coverage remains. Fake timers and globals restore
  after each test. No tests were skipped or assertions suppressed.
- A single playback predicate combines configuration, two-or-more items,
  hydrated preferences, both motion sources, visibility, hover, focus, and
  explicit pause. Temporary blockers remain independent. Resume clears only
  explicit intent, so focus/hover still block until they leave.
- `useSyncExternalStore` integrates media-query, body-attribute, and visibility
  subscriptions with conservative server motion/visibility snapshots. Listeners,
  observers, and intervals clean up on unmount. The tick callback reads current
  item identity through a ref rather than closing over stale collections.
- Automatic changes clear manual status output and never move keyboard focus.
  Pause/resume labels reflect explicit state, not temporary blockers. Reduced
  motion hides playback controls while preserving manual navigation. CSS
  explicitly disables transitions under either reduced-motion source.

| Check | Result |
| --- | --- |
| Focused slider/placement/frame | 61 passed |
| Full frontend | 155 files / 1,582 tests passed |
| Full backend | 1,613 tests / 9,043 assertions; 139.92s |
| Backend quality | Full Pint and canonical Larastan passed |
| Frontend quality | Typecheck, full ESLint, boundary, ISR, API types passed |
| Live-backend webpack build | Passed |
| Secret scan | Passed across static/server/standalone output |
| Independent review | SHIP, no blocking defects |

Real production browser smoke used two disposable slides and a 5000ms interval:

- Automatic advance occurred with ordinary motion preferences; focus stayed on
  the external service link and the status region remained empty.
- Hover blocked advance. After focus entered the slide and hover left, focus
  independently continued blocking. Internal focused controls remained usable.
- Explicit Pause survived leaving focus and cycling hover. Resume activated by
  Enter retained focus, recorded intent, and did not advance during a 5600ms
  observation. After focus left, the next interval advanced silently.
- Keyboard Next selected another slide and set explicit pause. Clearing focus
  did not resume; activating Resume did.
- Live system reduced motion removed pause controls and prevented advance.
  Changing the actual body `data-motion` preference to `reduce` did the same.
  Clearing both preferences restored autoplay. These were real browser preference
  inputs, not mocked API responses or simulated interval callbacks.
- A fresh 375px browser with initial system reduced motion kept manual Next
  working without playback controls or document overflow. Desktop and mobile
  screenshots were opened for visual inspection. Every measured control had a
  44px minimum target; pause measured approximately 79x44px.
- Console/runtime errors were empty. No API responses were mocked. Visibility
  transitions, interval boundaries, prop changes, and subscription cleanup are
  covered by the automated fake-timer tests, not claimed as real-tab tests.

Temporary evidence lives in `slider-1e-3JgiY2`: `packet-3c-evidence.json`,
`packet-3c-public-*.png`, and build/backend-suite logs. Timer waits observe real
elapsed time; no production timer or accessibility mechanism was bypassed.

Review accepted the guarded server rendering and independent playback gates.
Nonblocking observations remain unchanged: the mounted snapshot is redundant
under the other conservative gates; a null document body does not match the
hook comment's conservative fallback but is unreachable during normal mounted
browser rendering; synthetic mouse hover after touch can remain blocked until
the pointer leaves. No speculative hardening was mixed into this packet.

Antislop delivery gate:

- Hard gate PASS: working keyboard Pause/Resume/manual navigation, real timer
  evidence, focus protection, reduced-motion suppression, 44px targets, and clean
  console. Controls reuse the previously measured AA court color pairing.
- Purpose gate PASS: one playback button next to existing navigation expresses
  explicit user intent, without extra decoration or unrelated controls.
- Liveliness PASS: ENERGY 1 / RHYTHM 1 / MOTION 1 preserves the established court
  presentation; no animation was introduced or required to communicate state.
- Craftsmanship PASS: independent blockers, persistent explicit pause, silent
  automatic changes, preference updates, cleanup, and retained manual behavior.

### Packet 4A Verification Evidence (2026-10-27)

The operator approved Slice 4 after the Slice 3 demonstration. Implementation
and local quality gates passed; independent review returned SHIP, conditional
on MySQL CI before merge. This evidence accompanies the local commit. No push,
or deployment occurred.

Exactly five implementation files changed: `MediaUsageResolver.php`,
`PublicCacheObserver.php`, `MediaFileService.php`, the new lifecycle test, and
the existing media-delete-protection test. No routes, authorization guards,
schemas, frontend source, wire keys, or generated API documents changed.

- Initial RED: nine failed / one passed. Eight failures exposed missing slide
  usage/protection. One fixture mistakenly used the collection-side relation,
  which attempts timestamp columns absent from the pivot. The fixture now uses
  the same media-side relation as existing usage tests. With the scalar addition
  temporarily removed, the corrected mixed-reference test failed on 2 versus 4;
  restoring the addition passed. No existing assertions were weakened.
- The model delete/restore/hard-delete regression already passed before changes:
  restore currently also fires an update event. The explicit restored observer
  callback adds the named lifecycle invalidation path without claiming a prior
  user-visible restore failure.
- Scalar counts now include active and inactive slides alongside existing post
  and collection references. Batched usage adds exactly one slide query for all
  requested IDs, not a per-file query.
- The actual admin usage endpoint reports slide-inclusive totals and safety
  without introducing new usage-list keys. Tests retain the existing post and
  collection count semantics and assert media accessors agree with the totals.
- Slide-only references prevent destroy, trash, bulk delete, bulk trash,
  empty-trash, and scheduled expired-trash purge. Inactive slides remain protected.
  Tests verify the media row and shared bytes survive every path.
- Exceptional model-level soft deletion excludes the slide from a warmed signed
  homepage; restoration includes it again. Hard deletion nulls its FK while
  retaining the repairable slide row. These tests do not bypass route guards by
  changing production authorization or deletion policy.

| Check | Result |
| --- | --- |
| Focused lifecycle/media/usage/purge/contracts | 48 tests, 460 assertions |
| Full backend on SQLite | 1,623 tests / 9,102 assertions; 163.81s |
| Full Pint and canonical Larastan | Passed |
| Full frontend | 155 files / 1,582 tests passed |
| Frontend typecheck/full lint/boundary/API types | Passed |
| Frontend validation build | Passed |
| ISR manifest and secret scan | Passed |
| MySQL local execution | Not run; Docker daemon unavailable |
| Independent review | SHIP, conditional on MySQL CI before merge |

The existing backend CI matrix covers SQLite and MySQL 8.0. Local SQLite proves
the null-on-delete behavior, but does not substitute for the MySQL matrix result.
No remote workflow was triggered and no merge is authorized by local evidence.
The verification checklist stays open for that pre-merge gate.

Full-suite logs live in the disposable `slider-1e-3JgiY2` directory under the
`packet-4a-` prefix. This backend-only packet makes no new browser-interaction
claim. Runtime failed-image recovery remains Packet 4B.

Review reconciliation: a suggested missing slider cache observer was a false
positive. `AppServiceProvider` already registers `HomepageSlide` with
`AuditObserver`, whose mutation callbacks invalidate public caches; the existing
slider contracts exercise create/update/delete against warmed responses. No
provider change was made. A stray closing parenthesis introduced in the edited
resolver comment was removed. Pre-existing deletion-message wording and per-file
purge query behavior remain outside this bounded packet.

### Packet 4B Verification Evidence (2026-10-27)

Implementation, quality gates, browser demonstration, and independent review
passed. This evidence accompanies the local commit. Slice 5 still requires
operator confirmation. The operator requested commit/push during implementation;
push timing was queried and remains unanswered. No remote push, release, or
deployment occurred. The MySQL CI gate from 4A remains open before merge.

Exactly four source files changed: public slider/test and CMS editor/test.
Shared playback hook, CSS, API clients, backend, and media picker remain intact.

- Public RED: seven failed / 34 passed; editor RED: two failed / 17 passed.
  Missing image-error handling caused the expected failures. Final GREEN:
  41 public tests, 19 editor tests, and 127 combined focused tests passed.
- Failure keys combine stable slide ID and URL. Current props prune old keys,
  and keyed images prevent a stale element from blacklisting a replacement URL.
  Only active images mount; no hidden preload/probe architecture was introduced.
- Usable items drive navigation and playback count. One survivor has no controls
  or timer; final failure removes the section. Tests cover stale callbacks,
  replacement under the same ID, reorder/removal, and surviving CTA content.
- Editor preview errors remove the broken frame and show a replacement prompt
  in edit mode. Text edits/deactivation remain possible without replacement;
  updates omit unchanged media IDs. Real picker selection resets preview failure
  while retaining independent alt text. Existing missing-media/422/load-failure
  and network-save retry coverage remains.

| Check | Result |
| --- | --- |
| Focused public/editor/list/settings/mapper | 127 passed |
| Full frontend | 155 files / 1,591 tests passed |
| Full backend | 1,623 tests / 9,102 assertions; 122.93s |
| Full Pint and canonical Larastan | Passed |
| Frontend typecheck/full lint/boundary | Passed |
| Live-backend webpack production build | Passed |
| ISR manifest, API types, secret scan | Passed |
| Independent review | SHIP, no blockers |

Production browser smoke used distinct failure/replacement fixture URLs and
actual API requests:

- Aborting only A's image left B and its CTA visible. Navigation and playback
  controls disappeared; B remained unchanged across a 5600ms observation.
- Admin usage reported one reference and `safe_to_delete=false`; an authenticated
  CSRF-protected DELETE returned 422 without removing the media.
- Selecting a real replacement through the CMS picker preserved A's independent
  alt text. PUT returned 200 and contained the replacement media ID.
- Normal public reloads under the existing ISR policy eventually served the new
  replacement URL for the same slide. Image decoding succeeded and navigation
  returned. Screenshots of the survivor and recovered states were opened.
- The successful run intentionally aborted 19 image requests across normal ISR
  reloads; all 19 browser resource errors matched those requests. Unexpected
  network failures and other console/runtime errors were empty. API responses
  were not mocked.

Harness corrections did not change application source. A title-only poll first
matched stale SSR before the failed image was removed; recovery now requires
the replacement URL. Console classification originally compared `/storage/`
against the actual public `/assets/` mapping. Read-only request/console evidence
identified that mismatch, and exact failure-filename correlation corrected it.
Mandatory loop-breakers ran during failed harness iterations; no application
behavior or assertion was suppressed to claim success.

Review noted two generated fixture images under `frontend/public/assets/`, not
source. They must not be staged and are moved back to temporary evidence storage
before commit. The create-mode failed-preview notice remains a nonblocking polish
item outside the edit-mode repair scope; no speculative UI work was added.

Temporary evidence in `slider-1e-3JgiY2` includes `packet-4b-evidence.json`,
survivor/recovery screenshots, and suite/build logs. No credentials are recorded.

Antislop delivery gate:

- Hard gate PASS: real image-failure recovery, protected deletion, working CMS
  replacement, retained CTA, and no unexpected browser errors.
- Purpose gate PASS: hide failed imagery and provide an honest edit prompt;
  preserve established layout, controls, and existing AA/touch-target styles.
- Liveliness PASS: ENERGY 1 / RHYTHM 1 / MOTION 1 remains unchanged, with no new
  assets or animation introduced as application content.
- Craftsmanship PASS: stable failure identity, zero/one-item rules, timer cleanup,
  retained form values, and real replacement recovery through existing transport.
