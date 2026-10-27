---
goal: Publish an administrator-managed homepage information slider below the existing banner
version: 1.4
date_created: 2026-10-26
last_updated: 2026-10-26
status: In execution; Step 0 closed, Slice 1 in progress
upstream_spec: spec/spec-feature-homepage-slider.md
target_executor: builder, using /tdd-write-code
implementation_branch: feature/homepage-slider
tags: [feature, tdd, vertical-slice]
---

# Implementation Plan: Homepage Information Slider

## Objective

Let Admin IT publish and manage image/title/description/button slides immediately
below the existing court-building banner on the public homepage. Deliver the
user-selected overlay layout B without replacing that banner or changing other
homepage sections.

## Scope

Implement five sequential, demonstrable vertical slices:

1. Publish the first slide through CMS and display it on the homepage.
2. Manage the collection and navigate multiple published slides.
3. Configure accessible autoplay from CMS.
4. Keep published slides safe through media and network failures.
5. Verify the integrated feature and document its operational boundaries.

Do not add Filament resources, scheduled publication, video, rich text, news
auto-selection, multiple placements, drag-and-drop ordering, or a carousel package.
Do not change Applications/Quick Links, the Updater, importer, authentication
design, deployment configuration, package manifests, or lockfiles.

## Context

### Approved decisions and current baseline

- The user approved the technical specification and the five-slice sequence.
  The specification's original review-status text has not been edited by this
  planning task; approval is recorded in the conversation and agentmemory.
- Backend: PHP 8.3+, Laravel 12, PHPUnit 11, SQLite tests and MySQL 8 production.
- Frontend manifests currently pin Next.js 16.3.8, React 19.2.8, TypeScript 5.9.3,
  and Vitest 5.0.0. Prefer manifests over older version summaries in AGENTS.md.
- `PublicBanner` is shared with article pages. Insert the slider in `HomeScreen`
  only, immediately after `PublicBanner` and before `ServiceGrid`.
- Admin lives in Next.js under `/cms/dashboard`; Filament remains ops-only.
- Admin API calls use existing Sanctum/CSRF, CMS-host checks, and
  `admin.role:admin_it`. Do not extend the staff-area allowlist.
- Public reads remain HMAC-signed, server-side, through `cms-client.ts`.
- API types remain hand-maintained and pinned by backend contract tests, per
  `docs/adr-002-wire-contract-types.md`. Do not introduce code generation.
- Preserve public media origins independently of the CMS API origin, per
  `docs/adr/0010-cms-origin-isolation.md`.
- Existing `useRotatingIndex` lacks persistent pause and motion preferences.
  Keep it unchanged; implement narrowly scoped playback logic for this slider.
- No prefactoring is necessary. Do not split unrelated large files.

### Audit remediation scope and observed policy drift

Revision 1.2 addressed the user's three audit findings: missing OpenAPI export
and drift verification, explicit backend coverage enforcement, and incomplete
security/SLA evidence. No separate slider audit report was supplied or found
under `docs/`; this record does not mark an unseen report as resolved.
Preserve every existing unchecked task and the five sequential vertical slices.

Revision 1.3 incorporates the user's C-01/C-02 decisions from
`docs/audit/clarification-report-homepage-slider-2026-10-26.md`: stop before
Slice 1 on a below-floor coverage baseline, and require confirmed-static
PNG/WebP selection. It also corrects packet impact without removing tasks.
These decisions clarify the specification's coverage and no-animation rules;
the specification itself remains unchanged. No runtime capability is assumed.

Revision 1.4 records two operator decisions that unblock Step 0:

- Dependency audits: resolved through the approved
  `feature/dependency-security-remediation` workstream, merged into this branch
  at `f9b32ecf`. Both audits now pass; see
  `docs/audit/dependency-security-remediation-2026-10-26.md`.
- C-02: the operator approved a bounded pure-PHP chunk-header inspector
  (application code, no new package) that confirms static PNG (no `acTL`) and
  static WebP (no `ANMF`; `VP8X` animation flag clear), rejecting truncated or
  malformed files as indeterminate through the existing 422 envelope. JPEG
  keeps ordinary validation. New files:
  `backend/app/Support/Media/StaticImageInspector.php` and
  `backend/tests/Feature/StaticImageInspectorTest.php`.

- `CONSTRAINTS.md` requires backend line coverage >=75%, with >=85% as the
  target. `.github/workflows/backend.yml` currently uses `--min=71`. A green
  existing CI run is insufficient: run the stricter feature delivery command
  with `--min=75`. Do not lower the contract or silently change CI in this task.
- The existing frontend coverage configuration enforces only 20% lines.
  `CONSTRAINTS.md` still requires a 75% line floor; compare the full coverage
  report against that floor, not just the command's exit code.
- Backend OpenAPI remains documentation and a drift canary under ADR-002.
  Update `backend/storage/api-specs/openapi.json` alongside API changes and
  retain hand-maintained frontend wire types plus HTTP contract tests.
- Actual frontend CI also runs `check:api-types`, and tracked files include
  `frontend/openapi.json` and `frontend/src/lib/generated/api-schema.ts`.
  `frontend/package.json` also includes `openapi-typescript` and generation
  scripts, including `frontend/scripts/sync-api-spec.mjs`. These conflict with
  ADR-002. Run the existing check and record its result,
  but do not introduce generated imports, regenerate frontend code, remove
  that gate, or amend the ADR under this slider plan. If generated-artifact
  changes become necessary for CI, stop for an explicit policy decision before
  those edits. This is not permission to skip a failing gate.
- Minimal option selected: add contract-documentation work to Slice 1 and
  refresh it with later API changes. A separate API workstream would share
  routes/contracts and increase integration risk. A CI/codegen redesign would
  exceed the approved feature and is not selected.

### Self-contained feature contract

Create `HomepageSlide` records in `homepage_slides`. Use existing Media Library
records; never copy, upload directly through slide CRUD, or delete shared files.

| Field | Contract |
| --- | --- |
| `id` | Generated primary key |
| `media_file_id` | Nullable FK to `media_files`, null on hard deletion |
| `image_alt` | Required trimmed text, 1 through 255 characters |
| `title` | Required trimmed text, 1 through 180 characters |
| `description` | Required trimmed text, 1 through 1000 characters |
| `button_label` | Null or trimmed text, 1 through 80 characters |
| `button_url` | Null or allowed destination, maximum 2048 characters |
| `sort_order` | Nonnegative integer, default 0 |
| `is_active` | Boolean, default false |
| timestamps | Existing `created_at` / `updated_at` convention |

Require a valid image on creation, replacement, and activation. An existing
image-less slide remains editable for repair or deactivation. Omitted PATCH/PUT
fields retain current values; explicit paired null button fields clear the CTA.
Validate the merged state before saving anything.

Allow JPEG, PNG, and WebP on the public disk, not trashed, not SVG/GIF/video/PDF.
Use the existing upload limits and picker. Do not introduce animated-image
support. PNG/WebP selection requires inspection confirming a static image;
reject animated or indeterminate status through the existing 422 field-error
envelope without partial persistence. JPEG retains ordinary image validation.
Verify existing inspection capabilities in Step 0 before implementation. Do
not infer static status from MIME type, extension, or absent animation metadata.
If existing capabilities cannot establish static status, stop and escalate;
do not silently allow unknown inputs or add a decoder dependency. Apply this
rule on creation, image replacement, and activation; preserve safe text-only
repair and deactivation of existing image-less records.

CTA fields must both be present or both null. Allow single-leading-slash
same-site paths and absolute HTTP(S) URLs with a host. Reject `//`, backslashes,
control characters, executable schemes, and malformed destinations. Do not fetch
destinations server-side. Render plain text, not HTML.

Public `GET /api/v1/public/homepage` gains `homepage_slider`:

```json
{
  "autoplay": false,
  "interval_ms": 6000,
  "items": [
    {
      "id": 1,
      "image_url": "/storage/media/slide.jpg",
      "image_alt": "Example test image",
      "title": "Example test title",
      "description": "Example test description",
      "button_label": null,
      "button_url": null
    }
  ]
}
```

The example is a test contract, not seed content. Public items contain exactly
the seven displayed keys. Include active slides with eligible, non-trashed
media, ordered by `sort_order`, then `id`, both ascending. Eager-load media.
Do not perform a filesystem existence check per item on every homepage read;
the browser handles missing bytes through image-error recovery.

Client wire types accept a missing Section for old backend compatibility.
The homepage mapper always supplies an empty collection and safe playback
defaults when the Section is missing or the homepage is null. Use optional
`HomeScreenData.homepageSlider` during rollout so unrelated hand-built fixtures
do not require bulk rewrites; `HomeScreen` handles its absence as empty.

Admin resource `/api/v1/admin/homepage-slides` provides index, create, show,
PUT/PATCH update, and delete. Follow existing `data` resource wrapping and
paginated `data`/`links`/`meta` conventions. Missing IDs return 404, invalid
input 422, guests the existing unauthenticated response, wrong roles 403.
Admin resources include persisted fields and nullable resolved `image_url`.
Deletion removes the slide row only and returns 204.

Register these public settings in group `homepage_slider` by additive migration:

- `homepage_slider_autoplay`: false by default, stored using existing settings
  serialization; reject invalid boolean input, including arbitrary strings.
- `homepage_slider_interval_ms`: integer 6000 by default, inclusive range
  5000 through 30000. Reject fractions and out-of-range values with 422.

`adminUpdateSettings` submits strings, so accept canonical `true`/`false` and
decimal integer strings as well as corresponding JSON boolean/integer values.
Do not use PHP truthiness for the string `false`. Do not add these keys to the
existing permissive/clamping normalization paths without dedicated validation.
Validate the entire settings batch before persistence; keep existing keys'
behavior unchanged. New defaults must not overwrite operator values.

### Visual and playback contract

- Follow `DESIGN.md`: warm surfaces, judicial red/gold, existing typography and
  gutters. Use a solid dark-red text panel over the desktop image.
- Below 760px, stack text below the image. At 760px and above, use layout B.
  Allow content to grow; do not truncate long valid titles or descriptions.
- Image guidance: 1600 by 700 landscape, centered cropping, original retained.
  Give the frame an explicit aspect ratio; do not make slide height animate.
- Preserve the existing banner's priority image. Slider imagery is lazy-loaded
  and does not create a second priority image. Changes last at most 300ms.
- Zero usable slides: render nothing. One usable slide: static, no controls or
  timers. Multiple slides: previous/next wrapping and labelled indicators.
- Optional CTA opens the configured destination in the same tab.
- Autoplay requires enabled settings, at least two usable items, hydration,
  neither reduced-motion preference, visibility, no hover/focus blocker, and
  no explicit pause. No server render or pre-preference timer starts.
- Temporary blockers are tracked independently. Resume only after all clear.
  Manual navigation sets explicit pause until Resume is activated.
- Activating Resume while focus remains inside records intent but does not
  start the timer until focus leaves. Use `relatedTarget`/containment so moving
  focus between internal controls never briefly resumes autoplay.
- Check system `matchMedia('(prefers-reduced-motion: reduce)')` and the live
  `document.body.dataset.motion` value used by `AccessibilityControls`.
  Observe body `data-motion` changes locally; remove listeners/observers on
  unmount. CSS also disables transitions under either reduced-motion setting.
- Reduced-motion disables autoplay and hides pause/resume, not manual controls.
  Autoplay does not move focus or repeatedly announce background changes.
- Inactive content is unmounted or otherwise nonfocusable. Controls have
  accessible names, current-slide state, visible focus, and >=44px targets.
- Image errors exclude the failed item by stable identity. Recompute the
  zero/single rules, cancel timers when necessary, and retain valid controls.
  A replacement image for the same ID must not inherit the old URL's failure.

### Analysis evidence

- Revision evidence: `graphify query "OpenAPI drift check coverage security SLA"
  --budget 1000` returned a truncated, weakly matched graph result. Direct
  inspection, not graph inference, verified the Composer export script,
  backend/frontend CI gates, frontend generation scripts, and coverage config.
  Scramble export syntax was cross-checked against Context7 `/dedoc/scramble`;
  use the repository's installed-version Composer script, not newer optional
  flags from upstream documentation.
- `graphify explain "HomepageService"` identifies `make()` and public
  controllers as the composition seam. Source confirms one `homepage:payload`
  cache with a 55-second backend TTL.
- `graphify query "HomepageController homepage settings Application admin CRUD
  media validation cache invalidation" --budget 1800` locates the existing
  CRUD, mapper, resource, and homepage modules. Output was truncated; direct
  source inspection, not inferred graph edges, established details below.
- `graphify path "MediaFile" "PublicCacheInvalidator"` found no directed path
  and ambiguous matches. Source proves the relationship through observers;
  do not claim the graph established that path.
- `AuditObserver` already invalidates public caches and logs mutations.
  `PublicCacheObserver` currently has create/update/delete but no restore event.
- `MediaUsageResolver` currently counts posts and collections. Both its scalar
  counts and batched used-ID query feed delete/trash/purge protection.
- `MediaFileService::usageData()` exposes post/page/collection lists and computes
  `total_references` locally from posts plus collections. Updating the resolver
  alone does not fix this API total. Delegate the total to the resolver in 4A;
  no new usage-list key is required by this spec.
- Next.js guides to read before implementation:
  `frontend/node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md`
  and `link.md` in the same directory. Check installed cache guidance before
  making any cache-related change. No global caching changes are planned.

### High-impact verification

Planner classification: **high-impact** because this adds a migration, data
model, and public wire field. Jev returned no tier field. Its verify result was
`spec_fit=0.61`, `proceed=0.42`, `needs_human=0.83`, and
`decision_risk=0.78` with the tool's failure-impact/reversibility legend.
These are advisory, not proof of approval. Preserve the selected spec, require
the pre-execution human checkpoint, and obtain separate permission for any
production migration or destructive rollback. No production action is in scope.

## Dependencies

Read before execution: the approved upstream spec, `CONSTITUTION.md`,
`CONSTRAINTS.md`, `CONTEXT.md`, `DESIGN.md`, `frontend/AGENTS.md`, relevant ADRs,
and `docs/ARCHITECTURE.md`. This plan repeats the required feature contract so
it remains usable without the chat or the temporary visual companion.

Dependencies are existing Composer/npm installations and current test tooling.
No new runtime dependency, Redis/cache tags, browser test framework, or service
is required. Use existing browser automation for recorded smoke verification;
do not add Playwright to package manifests solely for this feature.

## Files / Areas Likely Affected

New backend areas:

- `backend/database/migrations/2026_10_26_000001_create_homepage_slides_table.php`
- `backend/database/migrations/2026_10_26_000002_add_homepage_slider_settings.php`
- `backend/app/Models/HomepageSlide.php`
- `backend/database/factories/HomepageSlideFactory.php`
- `backend/app/Http/Requests/Api/V1/Admin/UpsertHomepageSlideRequest.php`
- `backend/app/Http/Controllers/Api/V1/Admin/HomepageSlideController.php`
- `backend/app/Http/Resources/Api/V1/Admin/HomepageSlideResource.php`
- `backend/app/Support/Media/StaticImageInspector.php`
- Tests named in the packets below, including
  `backend/tests/Feature/StaticImageInspectorTest.php`.

Existing backend seams:

- `backend/storage/api-specs/openapi.json`: committed generated documentation;
  regenerate with the canonical Composer script, never patch JSON by hand.
- `backend/routes/api.php`
- `backend/app/Providers/AppServiceProvider.php`
- `backend/app/Services/HomepageService.php`
- `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php`
- `backend/app/Support/Media/MediaUsageResolver.php`
- `backend/app/Services/Media/MediaFileService.php`
- `backend/app/Observers/PublicCacheObserver.php`
- Existing wire and media protection tests, extended without deleting assertions.

New frontend areas:

- `frontend/src/components/public/homepage-slider.tsx`
- `frontend/src/components/public/homepage-slider.module.css`
- `frontend/src/components/public/use-homepage-slider-playback.ts`
- `frontend/src/components/cms/homepage-slide-editor.tsx`
- `frontend/src/components/cms/homepage-slider-settings.tsx`
- `frontend/src/app/cms/dashboard/homepage-slides/page.tsx`
- `frontend/src/app/cms/dashboard/homepage-slides/new/page.tsx`
- `frontend/src/app/cms/dashboard/homepage-slides/[id]/edit/page.tsx`
- `frontend/src/lib/cms-mappers/homepage-slider.ts`
- Co-located tests named in the packets below.

Existing frontend seams:

- `frontend/src/lib/cms-types.ts` and `cms-admin-types.ts`
- `frontend/src/lib/cms-mappers/home.ts`
- `frontend/src/lib/cms-dashboard-nav.ts`
- `frontend/src/components/public/home-screen.tsx`
- `frontend/src/app/cms/dashboard/layout.test.tsx`

Prefer a CSS module over editing the already large `globals.css`. Reuse
`MediaLibraryBrowser`, `useResourceForm`, `usePaginatedList`, `useResourceActions`,
`ResourceDeleteDialog`, `Pagination`, `resolveBrowserMediaUrl`, and
`resolveAdminAssetUrl`. No changes to their public APIs are required.

## Architectural Strategy & Task Graph

```mermaid
graph TD
    S0[0: Preserve baseline] --> S1[1: Publish first slide]
    S1 --> S2[2: Manage multiple slides]
    S2 --> S3[3: Configure autoplay]
    S3 --> S4[4: Recover from media failures]
    S4 --> S5[5: Verify and document]
```

One plan is intentional: all slices share schema, wire types, admin routes, and
the public component. They are not independent workstreams or parallel branches.
Each numbered slice is the releasable unit; its lettered packets are small
implementation/review units, not standalone horizontal releases. Complete all
packets in a slice before its demo and phase-approval gate. Do not build all
backend layers for all features before delivering the first homepage slice.

## Delegation Strategy

| Step | Owner | Parallel batch | Why |
| --- | --- | --- | --- |
| 0 | builder | - | Inline: preserve checkout, establish baseline |
| 1A | builder | - | Inline: additive storage, current schema context |
| 1B | builder | - | Inline: CRUD auth/validation boundary |
| 1C | builder | - | Inline: public payload and wire contract together |
| 1D | builder | - | Inline: small mapper compatibility seam |
| 1E | designer | - | Overlay component, responsive design, accessibility |
| 1F | designer | - | Create form reuses existing CMS UI patterns |
| 1G | designer | - | List, navigation, role visibility |
| 1H | builder | - | Inline: API documentation/export, same contract context |
| 2A | builder | - | Inline: partial update and shared-media safety |
| 2A-doc | builder | - | Inline: update/delete API documentation after 2A |
| 2B | designer | - | Edit/delete/list workflow |
| 2C | designer | - | Public manual carousel interaction |
| 3A | builder | - | Inline: settings validation and atomicity |
| 3B | designer | - | CMS playback settings form |
| 3C | designer | - | Local timing/motion interaction, no shared refactor |
| 4A | builder | - | Inline: media guards and cache events |
| 4B | designer | - | Image-error recovery and repair UX |
| 5A | tester | A | Run final tests/browser checks, no source edits |
| 5B | reviewer | A | Read-only security/spec review, disjoint from tests |
| 5C | documenter | - | Update glossary and architecture after green review |
| 5D | builder | - | Inline: fixes, final checks, commit/integration |

1H depends on 1B/1C and completes before the Slice 1 phase gate. Packet 2A-doc
depends on 2A and completes before 2B; it carries the documentation work split
from 2A. Packet 3A includes its generated artifact as its fifth file. Both repeat
1H export/reproducibility steps after their contract changes. All
OpenAPI regeneration is mechanical work owned by builder inline using the
canonical script, never a mutating specialist or a separate parallel branch.
5A also owns coverage, dependency audit, drift, and timed Unit-suite evidence;
5B independently reviews security boundaries and any unresolved policy drift.

Batch A means builder dispatches 5A and 5B in one message after Slice 4 is green.
5A may write only a new verification report under `plan/`; 5B is read-only.
Neither changes implementation or tests during the batch. Builder owns fixes
and reruns affected checks afterward. 5C starts only after 5A/5B findings are
resolved; it must not modify this plan or the specification.

All RED/GREEN/VERIFY/COMMIT substeps inherit their packet's owner. Builder owns
every phase approval, review of delegated diffs, and Git operation. Mutation
agents are dispatched only by builder, never by planner. Sequential dispatch is
deliberate because frontend packets overlap files. If a specialist is unavailable,
builder completes that packet inline without weakening its acceptance criteria.
Mechanical multi-file changes, if discovered, belong to builder inline through
one bounded script, not multiple subagents.

## Implementation Steps

### Step 0: Preserve the baseline

Owner: builder. Dependencies: approved plan and pre-execution checkpoint.

- [x] Record `git status --short`, current HEAD, and any pre-existing changes.
  Do not stash, reset, clean, or stage unrelated work.
- [x] Start `feature/homepage-slider` from the committed planning base described
  in Git below. Confirm both spec and plan exist in that base.
- [x] Check migration filename collisions before adding the two planned files.
  If another migration now owns a filename, select the next available timestamp
  without renaming any existing migration.
- [x] Read installed Next.js guides and the current test setup. Record the
  current full-suite result before changes; distinguish pre-existing failures.
- [x] Record baseline full coverage, timed backend Unit-suite wall time,
  dependency audits, and existing API drift checks using the commands below.
  Missing coverage drivers or audit registry access are BLOCKED, not PASS.
  Record the observed 71%/20% CI coverage settings and ADR-002/codegen mismatch;
  existing weak gates never replace the stricter delivery requirements.
- [ ] Stop local backend requests before `composer test`, whose preflight clears
  `bootstrap/cache/*.php`. Never use `php artisan optimize:clear`.
- [x] C-01 START GATE: require measured full-suite backend and frontend line
  coverage >=75% before Slice 1. If either is below 75%, stop before 1A and
  obtain separately approved remediation. Resume only after integrating that
  remediation through the approved workflow and rerunning both baseline
  coverage checks successfully. Missing evidence also leaves this gate BLOCKED.
  Do not begin slider implementation while waiting or expand this plan into
  broad coverage work. Exactly 75% meets the floor; targets remain unchanged.
- [x] C-02 CAPABILITY GATE: establish how existing media inspection can confirm
  static PNG/WebP content, using static, animated, and indeterminate examples.
  Record the actual inspection seam and supported formats before 1B. If the
  required capability is unavailable, stop for an explicit feasibility/scope
  decision rather than adding a dependency, weakening validation, or claiming
  unknown metadata proves static content. No decoder availability is asserted
  by this plan revision. RESOLVED 2026-10-26: existing capabilities (GD, exif,
  `finfo`) cannot establish static status and Imagick is unavailable; the
  operator approved the bounded pure-PHP inspector (Revision 1.4).

Step 0 execution status, 2026-10-26 (refreshed): **CLOSED**. Evidence is
recorded in `plan/homepage-slider-verification.md`. The dependency-security
remediation merged at `f9b32ecf`; both audits pass. Post-merge baseline:
backend 1,516 tests / 87.4% lines (`--min=75` enforced), frontend 1,463 tests /
77.72% lines, Unit wall time 2.97s. C-01 and C-02 gates are satisfied. Slice 1
implementation may begin.

### Slice 1: Publish the first slide

Phase: MVP vertical slice. Upstream: spec Sections 1, 4 through 6;
HS-01, HS-02, HS-03, HS-05, HS-06, HS-10, HS-13, HS-14.
Risk: High, carries the approved data/API assumptions.

#### Packet 1A: Keep an image-linked slide record

Owner: builder. Size M, four files:

- Create the first migration, `HomepageSlide.php`, `HomepageSlideFactory.php`.
- Create `backend/tests/Feature/HomepageSlideSchemaTest.php`.

- [x] RED: assert defaults, media relationship, nullable FK, null-on-hard-delete,
  field persistence, and rollback/reapply isolation on a disposable test DB.
  For down/up checks, require the specific anonymous migration class and invoke
  its `down()`/`up()` directly on a disposable testing connection with required
  base tables. Restore the original default connection in `finally`. Do not run
  artisan `migrate:rollback` inside `RefreshDatabase`: its shared migration batch
  also contains unrelated tables. Record the missing-table/model failure before
  adding implementation.
- [x] GREEN: create only the new table, model casts/fillable fields, relationship,
  and factory. The factory uses existing `MediaFile` fixtures with public raster
  media metadata. Do not seed real slides or alter `media_files` columns.
- [x] VERIFY: `cd backend && php artisan test --filter=HomepageSlideSchemaTest` (6 tests / 23 assertions).
- [x] COMMIT: `18bce2db feat(slider): close Step 0 and add homepage_slides storage`.
- [x] COMMIT: `test(slider): guard migration rollback isolation`.

Supplemental assertions now verify persisted slide content and invoke the
anonymous migration directly against a disposable SQLite connection. Rollback
and reapply preserve both the referenced `media_files` table and an unrelated
row. These test-only additions are included in the follow-up commit above.

#### Packet 1B: Create and inspect a slide through authorized HTTP

Owner: builder. Size M, six files:

- Create `UpsertHomepageSlideRequest.php`, `HomepageSlideController.php`, and
  `HomepageSlideResource.php` at the exact backend paths listed above.
- Modify `backend/routes/api.php` and `backend/app/Models/HomepageSlide.php`.
- Create `backend/tests/Feature/Api/V1/Admin/HomepageSlideCrudTest.php`.

- [x] RED: HTTP tests for index/show/create, inactive default, JSON wrapping,
  missing fields, allowed/disallowed media, CTA pairing/URL attacks, pagination,
  guests, wrong roles, public-host rejection, and invalid input without writes.
  Use `actingAs(..., 'sanctum')` and the existing host/auth test helpers.
  Include confirmed-static, animated, and indeterminate PNG/WebP cases; only
  confirmed-static files pass. Invalid selection returns a media field error
  with 422 and no writes. Use existing fixtures or construct test bytes within
  this test file; account for any additional fixture files before execution.
- [x] GREEN: implement index/store/show only, initially with resource routes
  limited to those actions. Validate plain JSON IDs, not uploaded slide files.
  Trim text and normalize paired empty button values to null before validation.
  Keep the common middleware group and add `admin.role:admin_it`.
  A single request class is intentional: creation and partial updates share
  field rules and must validate one merged final state. Branch only the
  creation/image-replacement/activation conditions; do not add a generic request
  abstraction or duplicate the rules across Store/Update classes.
  Enforce C-02 through the inspection seam verified in Step 0, not MIME-only
  checks or client assertions. If this needs additional implementation files,
   stop to split this six-file packet before expanding its impact.
- [x] VERIFY: `cd backend && php artisan test --filter=HomepageSlideCrudTest` (12 tests / 138 assertions); `php artisan test --filter=HomepageSlide` (16 / 150); full backend suite (1,550 / 8,398; 107.54s); Pint; PHPStan with `--memory-limit=1G`.
- [x] COMMIT: `e7519cf1 feat(slider): expose authorized slide management`.

Packet 1B implementation, focused/full backend verification, and read-only
security/spec review are green. Review found that the public disk adapter can
return `null` on read failure while exceptions are disabled; a regression test
proved the prior 500 response, and validation now returns 422. The animated
WebP API fixture uses a valid 10-byte `VP8X` payload. The API default response
test also exposed that database defaults do not populate Eloquent's newly
created in-memory model, so `HomepageSlide` declares matching model defaults.
This required one targeted model change beyond the original five-file impact
estimate; no additional feature surface was added. Final diff review is clean;
commit `e7519cf1` completes Packet 1B. Do not push.

#### Packet 1C: Publish the additive signed homepage contract

Owner: builder. Size M, six files:

- Modify `backend/app/Services/HomepageService.php` and
  `backend/app/Providers/AppServiceProvider.php`.
- Create `backend/tests/Feature/Api/V1/Contract/HomepageSliderContractTest.php`.
- Modify `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php`,
  `frontend/src/lib/cms-types.ts`, and `cms-admin-types.ts`.

- [x] RED: signed HTTP tests pin exact item keys/types, empty/default settings,
  active/eligible filtering, order ties, and no internal metadata. Warm caches,
  create through admin HTTP, then assert refreshed signed output and audit log.
  Include unsigned/tampered signature denial with signing enforcement enabled;
  keep a valid signature as the positive control.
- [x] GREEN: add `homepageSliderSection()` and compose it in `make()`. Read
  playback settings with defaults even before their rows exist. Register
  `HomepageSlide` with `AuditObserver`. Add `ApiHomepageSlide`,
  `ApiHomepageSliderSection`, and `AdminHomepageSlide` matching resource output.
  Use `image_url`, not `image`, on the wire; expose optional
  `ApiHomepageResponse.homepage_slider` and `HomeScreenData.homepageSlider`.
- [x] VERIFY: contract class + `PublicWireShapeSnapshotTest` (22 tests / 472
  assertions); frontend typecheck; full backend suite (1,557 tests / 8,450
  assertions); Pint; PHPStan with `--memory-limit=1G`; `git diff --check`.
- [x] COMMIT: `feat(slider): publish signed homepage slider contract`.

The public query eager-loads eligible, non-trashed `public` JPEG/PNG/WebP media
and retains the model's stable display ordering. Public items contain only the
seven approved fields. The new homepage section is additive and defaults to
autoplay off and a 6,000 ms interval when public setting rows are absent.
Packet 1C is verified and committed locally. No push.

#### Packet 1D: Map old and new homepage responses safely

Owner: builder. Size S/M, three files:

- Create `frontend/src/lib/cms-mappers/homepage-slider.ts` and its `.test.ts`.
- Modify `frontend/src/lib/cms-mappers/home.ts`.

- [x] RED: null homepage, missing Section, empty collection, valid items,
  public-media URL resolution, preserved alt text/CTA, and invalid legacy URLs.
- [x] GREEN: add `mapHomepageSliderSection()` and compose `homepageSlider`.
  Use `resolveBrowserMediaUrl` from `api-config.ts`. Recheck single-leading-slash
  and HTTP(S) CTA restrictions locally before using existing URL helpers;
  `safeRemoteUrl` alone currently accepts protocol-relative URLs and is not
  sufficient. Drop an unsafe CTA rather than dropping valid slide text.
- [x] VERIFY: dedicated mapper tests (40 passed), related mapper checks (72
  passed across four files), full frontend suite (150 files / 1,503 tests),
  typecheck, full lint, validation build, client-boundary/ISR checks, and
  whitespace checks.
- [x] COMMIT: `feat(slider): map homepage slider with rollout-safe defaults`.

The mapper preserves slide order and text while resolving images against the
public media origin, not the CMS API origin. It rejects unsafe or unpaired CTA
fields independently from valid slide content. `docs/ARCHITECTURE.md` records
the new test seam. Packet 1E remains separate UI work.
Packet 1D is verified and committed locally. No push.

#### Packet 1E: Render the selected layout below the unchanged banner

Owner: designer. Size M, five files:

- Create public `homepage-slider.tsx`, `homepage-slider.module.css`, and
  `homepage-slider.test.tsx`.
- Modify `frontend/src/components/public/home-screen.tsx`.
- Create `frontend/src/components/public/home-slider-placement.test.tsx`.

- [x] RED: no data renders no Section; one slide displays escaped text, alt,
  optional same-tab CTA, and no controls. Integration test asserts DOM order
  banner, slider, services, with one existing homepage h1 and no extra banner.
- [x] GREEN: add `HomepageSlider` immediately after `PublicBanner`. Initially
  render the first eligible item statically. Implement layout B and mobile
  stacking with CSS module tokens. Preserve existing banner and service props.
  Keep JSX default rendering escaped; do not add `dangerouslySetInnerHTML`.
- [x] VERIFY: new tests (9 passed), component/placement/frame/home regression set
  (33 passed), full frontend suite (152 files / 1,512 tests), typecheck, lint,
  validation build. Browser checks at 375/1440px cover all four contrast modes,
  same-tab keyboard CTA navigation, no overflow, and text/focus contrast.
  Stress checks at 375/759/760/1440px cover maximum text lengths at 200% scale.
- [x] COMMIT: `feat(slider): render homepage overlay below court banner`.

Browser stress exposed a clipped absolute-positioned panel; grid stacking now
keeps it in-flow and allows growth without losing the overlay layout. A light
focus outline replaces the low-contrast amber-on-red ring. Independent review
returned SHIP for Packet 1E after the fixes. Controls, timers, and image-error
recovery remain deferred to their approved packets. Documentation changes record
the new test seam and optional homepage-only visual section; Next dev also
regenerated `frontend/AGENTS.md` with its expected heading-level adjustment.
Packet 1E is verified and committed locally. No push.

#### Packet 1F: Create the first published slide from CMS

Owner: designer. Size S/M, three files:

- Create `frontend/src/components/cms/homepage-slide-editor.tsx` and its test.
- Create `frontend/src/app/cms/dashboard/homepage-slides/new/page.tsx`.

- [x] RED: picker selection submits `media_file_id`, alt remains independently
  editable, required fields show inline errors, default inactive can be changed,
  request failure retains values, and double submit produces one request.
  A server rejection for animated or indeterminate PNG/WebP shows an inline
  media error, retains unsaved text, and permits choosing another image.
- [x] GREEN: reuse `useResourceForm`, `useFormDirty`, JSON `adminCreate`, and
  `MediaLibraryBrowser filterType="image"`. Restrict selectable MIME types in
  the editor as well as the API; do not change the shared picker. Use
  `resolveAdminAssetUrl` for previews. The editor test asserts a successful save
  requests navigation to `/cms/dashboard/homepage-slides`; that destination is
  created in 1G. Do not claim a live landing-page check before 1G is complete.
  State that PNG/WebP must be confirmed static. Do not treat browser MIME
  filtering as animation verification; server validation remains authoritative.
- [x] VERIFY: editor tests (9 passed), full frontend suite (153 files / 1,521
  tests), typecheck, full lint, validation build, and browser form checks at
  375/1440px. Browser checks cover local validation, real picker/preview, alt
  preservation, CTA clearing, and 44px targets; successful list landing remains
  deferred to 1G as approved.
- [x] COMMIT: `feat(slider): create image-linked slides from CMS`.

Review regressions pin readable multi-message 422 fields and clearing a stale
media rejection after replacement. Browser stress also corrected long-filename
overflow, undersized controls, and low-contrast error text within this editor
only. Shared hooks, picker, transport, API types, and global styles are unchanged.
Independent review returned SHIP at Packet 1F scope. The packet is verified and
committed locally; the live list and integrated smoke test remain Packet 1G.

#### Packet 1G: Reach the new CMS resource and prove the first full path

Owner: designer. Size M, four files:

- Create `frontend/src/app/cms/dashboard/homepage-slides/page.tsx` and its test.
- Modify `frontend/src/lib/cms-dashboard-nav.ts` and
  `frontend/src/app/cms/dashboard/layout.test.tsx`.

- [x] RED: loading/empty/error list, retry, paginated rows, create link,
  `Slider Beranda` navigation visible to Admin IT and absent for staff.
- [x] GREEN: reuse paginated-list/Pagination helpers. Show thumbnail, title,
  order, active status. No edit/delete controls before Slice 2 implements them.
- [x] VERIFY: 13 page/layout tests, full frontend suite (1,528 tests),
  typecheck, lint, and the production-runtime integrated smoke. The first dev
  run proved create-to-public but tripped the console gate on the shared
  dev-mode abort log (StrictMode cancellation, instrumented and explained);
  the strict rerun on `next build --webpack` + standalone `next start` passed
  with zero console errors, real signed reads, and unchanged banner/services.
- [x] COMMIT: `feat(slider): expose Admin IT homepage slider list` (d24876c1).

#### Packet 1H: Publish reproducible API documentation for the first slide

Owner: builder. Blocked by 1B/1C; complete after 1G before Slice 1 approval.
Size S, two required files; at most Size M, five files if documentation
annotations are needed at the existing request/response seams:

- Update `backend/storage/api-specs/openapi.json` through generation only.
- Extend `backend/tests/Feature/Api/V1/Contract/HomepageSliderContractTest.php`.

- [x] RED: add assertions against the exported document at the contract-test
  seam, resolving schema references rather than matching raw JSON text. Pin
  the signed homepage `homepage_slider` object/item fields, types and
  nullability, plus the implemented admin list/create/show paths, pagination,
  resources, request limits, documented security, and 200/201/401/403/404/422
  responses where applicable under the existing transport contract.
  Record failure against the stale export; the document check complements,
  never replaces, real signed/admin HTTP assertions.
- [x] GREEN: export with `composer scramble:export -- --no-interaction` in the
  isolated export environment described below. Inspect the document for the
  actual schemas and envelopes, not just new route names. If inference omits
  required detail, fix narrowly scoped, installed-version-supported Scramble
  documentation at the existing response/request seam before re-exporting.
  Add such a source file explicitly to this packet's impact record; never
  hand-edit generated JSON or replace hand-maintained frontend wire types.
  Count every annotation file toward the five-file cap. If more than three
  annotation files are required in addition to the two listed files, stop and
  split the packet before editing additional files.
- [x] VERIFY: run `HomepageSliderContractTest` and `PublicWireShapeSnapshotTest`.
  Commit the intended export, regenerate from the same clean disposable schema,
  then require `git diff --exit-code -- backend/storage/api-specs/openapi.json`
  from root. Also run the existing frontend `check:api-types` without mutating
  its inputs; escalate ADR conflicts rather than claiming the gate is absent.
- [x] COMMIT: `docs(slider): keep first-slide OpenAPI contract reproducible`
  (`16501506`). Post-commit clean-schema regeneration returned zero diff.
- [x] PHASE GATE: run backend/frontend suites and lint/typecheck, present the
  first-slide demo with passing export drift evidence, and obtain confirmation
  before Slice 2.

#### Packet 1H-auth: Pin the slider admin documentation host and session flow

Operator-approved scope split on 2026-10-26. Blocked by the initial 1H commit and
clean-schema export drift check; blocks Slice 1 approval and Slice 2.
Size S/M, three files:

- `backend/app/Providers/AppServiceProvider.php`: scoped Scramble operation and
  document transforms only. Do not change runtime auth or unrelated operations.
- `backend/tests/Feature/Api/V1/Contract/HomepageSliderContractTest.php`.
- `backend/storage/api-specs/openapi.json`, generated only.

- [x] RED: pin the CMS API server for slide operations, session-cookie security
  instead of mandatory bearer for the SPA flow, Origin and mutation CSRF
  parameters, and unchanged security/server policies for an unrelated operation.
- [x] GREEN: use installed Scramble generator transforms to document the three
  implemented slide operations only. Keep runtime middleware, routes, frontend
  types, and frontend API-codegen inputs unchanged.
- [x] VERIFY: contract/snapshot tests, full suites, Pint, Larastan, frontend
  lint/typecheck and unchanged-input API-type check. Commit, recreate the clean
  disposable schema, re-export, and require zero backend artifact diff.
- [x] COMMIT: `docs(slider): scope OpenAPI auth and server to CMS operations`.
  Commit `7b97c345`; fresh-schema post-commit export returned zero artifact diff.
- [x] PHASE GATE: present Slice 1 evidence and wait for explicit confirmation
  before starting Slice 2. No push, release, or deployment.

The operator explicitly approved Slice 1 ("setuju") on 2026-10-26 after the
final 1H-auth verification summary. Packet 2A may proceed; 2A-doc still blocks 2B.

### Slice 2: Manage and navigate the slide collection

Phase: Core experience. Blocked by Slice 1.
Upstream: spec Sections 4 through 7; HS-01, HS-02, HS-03, HS-07, HS-10.
Risk: High for merged validation and allowed destination assumptions.

#### Packet 2A: Edit, reorder, deactivate, or remove a record safely

Owner: builder. Size M, five existing files:

- `UpsertHomepageSlideRequest.php`, `HomepageSlideController.php`,
  `backend/routes/api.php`, and `HomepageSlideCrudTest.php` from Slice 1.
- `backend/tests/Feature/Api/V1/Contract/HomepageSliderContractTest.php`
  for warmed-cache update/delete HTTP assertions, not OpenAPI refresh.

- [x] RED: PUT/PATCH preserve omitted fields, paired null CTA clears, merged
  validation rejects half-clears, active/order changes persist, missing IDs 404,
  wrong roles cannot mutate, and deleting a slide preserves shared media bytes.
  Image replacement and activation enforce C-02: animated or indeterminate
  PNG/WebP fails 422 without writes; confirmed-static images pass. Safe text
  repair/deactivation of existing image-less records remains possible.
- [x] GREEN: implement update/destroy and enable resource actions. Validate
  final state before a single write. Resource serialization remains identical.
  No direct storage deletion, bulk reorder endpoint, or soft-delete feature.
- [x] VERIFY: run `HomepageSlideCrudTest` and `HomepageSliderContractTest`,
  including warmed-cache update/delete assertions added before the new code.
- [ ] RED/GREEN/VERIFY for documentation: extend 1H document assertions for
  PUT/PATCH/DELETE, merged-state validation, nullable CTA/image repair, and
  200/204/404/422 outcomes before exporting. Regenerate/commit the OpenAPI file
  in dependent packet 2A-doc and repeat the clean-tree export drift check from
  1H. This retained task is executed in 2A-doc, not a sixth file in 2A; neither
  packet is a standalone release and both must pass before 2B or phase approval.
- [x] COMMIT: `feat(slider): manage slide publication without deleting media`.

Independent review returned SHIP. Final focused result: 39 tests / 502 assertions.
Full backend: 1,579 tests / 8,791 assertions; frontend: 1,528 tests. Pint,
Larastan, frontend typecheck, and lint passed. This code packet is not a release;
2A-doc remains required before 2B.

#### Packet 2A-doc: Refresh the collection-management API document

Owner: builder. Blocked by 2A; blocks 2B and the Slice 2 phase gate.
Size S, two required files; at most Size M, five files with annotations:

The 1H-auth generator transform currently permits only `index`, `store`, and
`show`. Explicitly include `update` and `destroy` when documenting their new
operations so they inherit the CMS host and session-security policy, not the
global public-server/bearer defaults. Count the provider change in this packet.

- `backend/tests/Feature/Api/V1/Contract/HomepageSliderContractTest.php`.
- `backend/storage/api-specs/openapi.json`, generated only.
- If inference needs annotations, list at most three exact existing
  request/response source paths before editing them; split before exceeding
  five total files. Do not change behavior in this documentation packet.

- [x] RED: execute the documentation task retained in 2A against the stale
  export. Pin PUT/PATCH/DELETE, merged-state rules, nullable CTA/image repair,
  C-02 rejection, and applicable 200/204/404/422 responses.
- [x] GREEN: add only necessary existing-seam documentation annotations and
  regenerate through the canonical isolated export procedure from 1H.
- [x] VERIFY: run `HomepageSliderContractTest` and
  `PublicWireShapeSnapshotTest`; inspect the generated diff before commit.
- [x] COMMIT: `docs(slider): document collection-management API changes`.
- [x] VERIFY DRIFT: after commit, repeat 1H clean-schema export and require
  zero backend artifact diff plus the existing frontend API-type check. Stop
  before 2B if either required check fails or policy resolution is needed.

Commit `fd6f9a9a`: post-commit export from a recreated disposable schema returned
zero artifact diff; the unchanged-input frontend API-type check passed again.
Independent review returned SHIP. Packet 2B may now proceed.

#### Packet 2B: Expose complete collection management in CMS

Owner: designer. Blocked by 2A and 2A-doc. Size M, five files:

- Modify the slide editor/test and slide list page/test.
- Create `frontend/src/app/cms/dashboard/homepage-slides/[id]/edit/page.tsx`.

- [x] RED: edit link loads the selected ID, immutable omitted values survive,
  order/active inputs submit correctly, failed load disables unsafe save,
  delete confirmation/cancel/error/success work and pagination refetches.
- [x] GREEN: add edit mode with `adminShow`/`adminUpdate`, numeric order input,
  and status. Reuse `useResourceActions` and `ResourceDeleteDialog`; explain
  that the image is retained. Mirror the existing personnel-profile edit route:
  a `'use client'` page reads `useParams<{ id: string }>()`, validates
  `Number(id)` as a positive safe integer, and passes it to the client editor.
  Invalid IDs render a labelled error without fetching or saving. Do not add
  dead controls or permissive staff navigation.
- [x] VERIFY: run editor/page tests and typecheck; browser-edit an active slide,
  reorder two records, deactivate one, cancel then confirm deletion of another.
- [x] COMMIT: `feat(slider): edit and delete homepage slides in CMS`.

Verification passed on 2026-10-26: 26 focused tests, 1,539 frontend tests,
typecheck, lint, production build, and real-API browser smoke. Independent
review returned SHIP. See the Packet 2B evidence in
`plan/homepage-slider-verification.md`. Packet 2C remains unstarted.

#### Packet 2C: Navigate multiple published slides manually

Owner: designer. Size S/M, public component, CSS module, and component test.

- [x] RED: next/previous wrap, each indicator selects the correct stable ID,
  current state is announced only appropriately, hidden links cannot receive
  focus, and one/zero-item transitions remove redundant controls.
- [x] GREEN: add manual navigation without a timer. Reset/clamp active identity
  when props change. Keep text visible for arbitrary valid lengths. Use
  labelled native buttons and >=44px targets; no global keyboard handlers.
- [x] VERIFY: run slider/placement tests; tab through controls and follow each
  valid CTA with keyboard in browser.
- [x] COMMIT: `feat(slider): navigate published homepage information slides`.
- [x] PHASE GATE: run full suites and demonstrate CMS reorder/deactivation
  reflected publicly, then obtain confirmation before Slice 3.

Packet 2C verification passed on 2026-10-26: 18 slider tests, 27 placement/frame
tests, 1,551 frontend tests, and the serial backend rerun (1,580 tests / 8,871
assertions). Independent review returned SHIP. Real-API production browser
verification demonstrated keyboard navigation, both CTA destinations, and CMS
reorder/deactivation reflected through normal ISR. See the verification ledger
for stress, contrast, and the initial unrelated RSS timeouts. The operator
approved Slice 3 with "lanjut" after this demonstration on 2026-10-26.

### Slice 3: Configure accessible autoplay from CMS

Phase: Core experience. Blocked by Slice 2.
Upstream: spec Sections 4 through 7; HS-04, HS-08, HS-09, HS-10, HS-13.
Risk: High for settings validation/default assumptions and timing semantics.

#### Packet 3A: Persist strict playback settings through existing transport

Owner: builder. Size M, five files:

- Create the second migration listed above.
- Modify `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php`.
- Create `backend/tests/Feature/HomepageSliderSettingsTest.php`.
- Extend `HomepageSliderContractTest.php`.
- Regenerate `backend/storage/api-specs/openapi.json` for the documentation
  task below. These five files include both behavior and documentation tests.
  Any additional annotation source file requires splitting a dependent
  documentation packet before edits, not silently exceeding the packet cap.

- [x] RED: default rows appear on an existing-schema installation, pre-existing
  values survive migration up, only new rows are removed by down, canonical
  string/JSON values round-trip, boundaries 5000/30000 pass, 4999/30001/fractions
  and invalid booleans fail 422, and a mixed valid/invalid batch saves nothing.
  Test settings migration down/up through direct invocation of that specific
  migration on a disposable connection, as in 1A, not artisan batch rollback.
  Use separate fixtures for preserving pre-existing feature values on up and
  removing feature-created rows on down; preserve unrelated sentinel settings
  in both cases.
  Assert guest, wrong-role, and wrong-host settings writes are rejected without
  changing either feature key; do not rely solely on CRUD authorization tests.
- [x] GREEN: register public defaults using insert-if-absent behavior. Add
  key-specific validation before the existing permissive normalizer. Persist
  canonical strings and let `Setting::publicMap()` decode them. Existing
  `AuditObserver` on Setting handles cache invalidation.
- [x] VERIFY: run new settings tests, contract tests, and existing settings
  tests. Confirm `false` is boolean false and interval is an integer publicly.
- [x] RED/GREEN/VERIFY for documentation: pin both new settings keys, accepted
  string/JSON transport, defaults, inclusive interval bounds, and 422 atomic
  rejection in OpenAPI contract assertions. Refresh the generated backend
  document and repeat 1H export drift verification in this packet's commit.
- [x] COMMIT: `feat(slider): persist validated homepage playback settings`.

Commit `49c7dced` passed post-commit clean-schema export with zero backend
artifact drift and the unchanged-input frontend API-type check. Independent
review returned SHIP. Packet 3B may now proceed.

#### Packet 3B: Control playback from the slider admin page

Owner: designer. Size S/M, four files, operator-approved expansion on 2026-10-26:

- Create `frontend/src/components/cms/homepage-slider-settings.tsx` and test.
- Modify the homepage-slides list page to render the component.
- Extend the existing list-page test transport mocks with grouped settings.
  Wait for that independent mock load before asserting the list-only loading
  status; retain every existing assertion. No shared helpers change.

- [x] RED: grouped settings load, canonical false is unchecked, interval inputs
  use correct milliseconds, save sends only the two feature keys, error/retry
  retains edits, load failure blocks save, and duplicate submits are disabled.
- [x] GREEN: reuse existing settings read/client and `adminUpdateSettings`;
  offer labelled autoplay switch and bounded interval field. Keep list loading
  independent of settings load errors. Do not alter the generic Settings page
  or accidentally resubmit unrelated settings.
- [x] VERIFY: run settings component and list-page tests; enable/disable and
  change interval in a running CMS, then inspect the signed public payload.
- [x] COMMIT: `feat(slider): configure autoplay from the slider dashboard`.

Verification passed: 53 focused tests, 1,566 frontend tests, typecheck, lint,
live-backend production build, and real-API browser smoke. Signed public reads
confirmed boolean autoplay and integer intervals after both saves. Independent
review returned SHIP. Playback timers remain Packet 3C.

#### Packet 3C: Apply timing without overriding accessibility choices

Owner: designer. Size M, four files:

- Create `frontend/src/components/public/use-homepage-slider-playback.ts`.
- Modify public slider, its CSS module, and component test.

- [x] RED: fake-timer tests assert no movement while disabled or single-item,
  movement after exactly the configured interval, independent hover/focus/
  visibility blockers, explicit pause persistence, manual-navigation pause,
  Resume while focused, both motion preferences and live preference changes,
  timer cleanup after unmount, and no focus changes on autoplay.
- [x] GREEN: implement the playback predicate from Context. Keep explicit pause
  separate from temporary blockers. Initialize motion eligibility conservatively
  until mount. Register and clean up matchMedia, visibility, and local body
  attribute observation. No changes to `useRotatingIndex` or accessibility UI.
- [x] VERIFY: run component/placement tests with fake timers restored after
  each test; browser-check real timers, keyboard focus, and motion toggles.
- [x] COMMIT: `feat(slider): respect pause and motion preferences during autoplay`.
- [x] PHASE GATE: run full suites and demo configured autoplay with persistent
  pause and reduced-motion suppression, then confirm Slice 4.

Implementation and demonstration passed on 2026-10-27: 61 focused tests, 1,582
frontend tests, 1,613 backend tests / 9,043 assertions, full quality gates, and
real production timer/motion/focus verification. Independent review returned
SHIP. The operator approved Slice 4 with "lanjut" on 2026-10-27.

### Slice 4: Recover safely through media and transport failures

Phase: Edge cases and resilience. Blocked by Slice 3.
Upstream: spec Sections 4, 6, 7; HS-02, HS-03, HS-04, HS-10, HS-12.
Risk: High for media ownership and cache lifecycle.

#### Packet 4A: Protect referenced media through all existing delete paths

Owner: builder. Size M, five files:

- Modify `backend/app/Support/Media/MediaUsageResolver.php` and
  `backend/app/Observers/PublicCacheObserver.php`.
- Modify `backend/app/Services/Media/MediaFileService.php`.
- Create `backend/tests/Feature/HomepageSlideMediaLifecycleTest.php`.
- Extend `backend/tests/Feature/Api/V1/Admin/MediaFileDeleteProtectionTest.php`.

- [x] RED: a slide-only media reference increases `total_references` and
  `usage_count`, makes `is_used=true` and `safe_to_delete=false`, protects
  trash/delete/bulk-delete/expired-trash purge, and includes inactive slide
  references. Existing post/collection counts must not change.
  Assert the actual admin `GET /api/v1/admin/media-files/{id}/usage` response
  reports the slide-inclusive total, not merely a direct resolver result.
- [x] RED: simulate exceptional model-level soft deletion/hard deletion outside
  protected admin routes. Warm signed homepage cache, delete media, assert
  exclusion; restore it and assert inclusion; hard delete nulls the slide FK
  while preserving the repairable slide row. Do not weaken route guards to
  manufacture these scenarios.
- [x] GREEN: count slide references in both scalar totals and batched
  `usedMediaFileIds()` with one batched query, not one query per media item.
  Add restore invalidation through the existing cache invalidator. Keep
  public eligibility tied to non-trashed supported media. In
  `MediaFileService::usageData()`, delegate `total_references` to
  `MediaUsageResolver::totalReferences()` so the displayed total agrees with
  `safe_to_delete`. Keep existing usage-list keys; no new list key is needed.
- [ ] VERIFY: run lifecycle and all existing media delete/usage/query-scope
  tests plus the homepage contract class. Prove null-on-delete on SQLite and
  the existing MySQL CI matrix before merge.
- [x] COMMIT: `fix(slider): protect shared images and invalidate restored slides`.

Local verification passed on 2026-10-27: 48 focused tests / 460 assertions,
1,623 backend tests / 9,102 assertions, 1,582 frontend tests, full static/style
gates, and validation build. Review returned SHIP conditional on MySQL CI before
merge. The VERIFY checkbox remains open for that CI result; no push or merge
was performed. Packet 4B may proceed locally without claiming MySQL parity.

#### Packet 4B: Keep public and admin surfaces repairable

Owner: designer. Size M, four files:

- Modify public slider/test and admin editor/test.

- [x] RED: active/inactive image errors remove only the failed item, last-image
  failure hides the Section, one remaining item becomes static, replacing a
  failed URL under the same ID recovers, and unrelated images/CTAs remain.
- [x] RED: editing an image-less slide loads text, reports missing media,
  permits safe text edits/deactivation, rejects activation without replacement,
  and succeeds after picking a valid replacement. Test network errors and retry.
- [x] GREEN: track failure identity by slide ID plus URL, normalize the active
  item after removal, and let the playback predicate cancel timers when count
  falls below two. Keep public API failures under existing homepage error
  policy. Do not invent fallback slides or images.
- [x] VERIFY: component/editor tests and browser interception of one failing
  image request, followed by real CMS image replacement and recovery.
- [x] COMMIT: `fix(slider): recover from failed images without losing slide content`.
- [ ] PHASE GATE: run full suites and demonstrate media guard/repair behavior,
  then confirm final verification.

Local gates and demonstration passed on 2026-10-27: 127 focused tests, 1,591
frontend tests, and 1,623 backend tests / 9,102 assertions. Review returned SHIP.
Real image interception, media-delete protection, CMS replacement, and normal
ISR recovery passed. MySQL CI from 4A remains required before merge. Slice 5
still requires operator confirmation; push timing is separately unresolved.

### Slice 5: Verify the integrated publishing experience

Phase: Optimization and polish. Blocked by Slice 4.
Upstream: HS-01 through HS-14; all requirements and quality constraints.

#### Packets 5A and 5B: Independent verification and read-only review

Owners: tester and reviewer, parallel batch A. No application edits allowed.

- [ ] Tester runs the commands in Verification / Tests, records actual results,
  and exercises the browser matrix below against the real local backend.
  Use `plan/homepage-slider-verification.md` only if a persistent report is
  needed; do not copy tokens, cookies, secrets, or real personal data into it.
- [ ] Tester records backend/frontend full-suite coverage percentages and
  driver, backend >=75% hard-floor result, Unit-suite wall seconds without
  coverage overhead, dependency advisory severities, and OpenAPI regeneration
  diff/exit status. Report target misses separately from floor failures.
- [ ] Reviewer checks changed code against the spec, role/host/CSRF boundaries,
  relative/absolute URL safety, migrations, shared-media lifetime, escaping,
  listener cleanup, pause semantics, and unchanged existing carousel behavior.
- [ ] Reviewer verifies the Security verification matrix below, including
  middleware-enabled CSRF proof, unsigned/tampered HMAC denial, secret-free
  browser artifacts, no server-side CTA fetch, and no leaked admin fields.
  `actingAs` feature tests alone do not establish browser CSRF enforcement.
- [ ] Builder resolves actionable findings inline, using a failing regression
  test for every behavioral fix, and reruns all affected checks.
- [ ] Do not treat a review service verdict, DOM snapshot, or mockup smoke test
  as a passing implementation suite. Report blocked checks explicitly.

#### Packet 5C: Record the new module and domain terms

Owner: documenter. Size S/M, three existing files:

- `CONTEXT.md`: define Homepage Information Slider and Homepage Slide using the
  glossary format. Keep Hero, Quick Links, and Sidebar Slide definitions intact.
- `docs/ARCHITECTURE.md`: add the new resource, composition seam, test paths,
  local playback/motion behavior, and media-usage protection relationship.
- `docs/api.md`: document admin endpoints and additive homepage Section,
  defaults, roles, errors, and existing cache freshness rather than instant
  publication promises. Do not generate new API types or widen other APIs.

The backend OpenAPI artifact is already owned by 1H/2A-doc/3A, not this prose-only
packet. Verify its documented fields and error envelopes agree with these notes.

- [ ] VERIFY documentation links and markdown, then builder reviews this diff.
- [ ] COMMIT: `docs(slider): document publishing contract and test seams`.

#### Packet 5D: Final integration gate

Owner: builder. Inline, no delegated merge.

- [ ] Review complete feature diff and confirm every HS acceptance row is met.
- [ ] Check changed files for added suppressions, skipped tests, assertion
  deletion, unrelated refactors, secret leakage, and package/lockfile churn.
- [ ] Run all final quality commands again after review fixes and docs changes.
- [ ] Enforce backend >=75% lines and frontend >=75% lines, Unit SLA <30.0s,
  zero High/Critical advisories, and no OpenAPI drift. No completion while any
  floor fails or required evidence is BLOCKED, even if existing CI is green.
- [ ] Run `graphify update .` once after completed application changes; do not
  rebuild graphs during planning or after every commit.
- [ ] Commit only named feature files. Follow Integration Notes, then remove
  the completed plan only when every step is verified green and the user has
  approved the appropriate integration workflow.

## Acceptance Criteria

| Spec ID | Covered by | Demonstrable outcome |
| --- | --- | --- |
| HS-01 | 1B, 1F, 1G, 2A, 2B | CRUD persists; slide deletion retains media |
| HS-02 | 1B, 2A, 3A, 4B | Auth/host/validation fail without partial writes |
| HS-03 | 1C, 2A, 4A | Active eligible slides in deterministic order |
| HS-04 | 1C, 2A, 3A, 4A | Cached backend reads reflect every mutation |
| HS-05 | 1D, 1E | Missing/null Section hides slider, banner remains |
| HS-06 | 1E, 2C, 3C, 4B | Single item has no controls or timers |
| HS-07 | 2C | Real controls navigate and wrap safely |
| HS-08 | 3A, 3B, 3C | Configured autoplay and explicit pause work |
| HS-09 | 3C | Motion, hover, focus, and visibility respected |
| HS-10 | 1F, 1G, 2B, 3B, 4B | Loading/error/retry, retained values, one save |
| HS-11 | 1E, 5A | Overlay desktop, stacked phone, zoom and targets |
| HS-12 | 4A, 4B | Missing/restored/replaced images handled safely |
| HS-13 | 1C, 1D, 1H, 2A, 2A-doc, 3A, 5A | HTTP, hand types, OpenAPI agree; no drift |
| HS-14 | 1E, 3C, 5A, 5B | Existing banner/services/carousels unchanged |

Quality acceptance also requires full backend line coverage >=75% (target
>=85%), frontend line coverage >=75% (targets >=80% lines / >=75% branches),
backend Unit-suite wall time <30.0s (target <10.0s), zero High/Critical dependency
advisories, and passing security/drift evidence. These are delivery gates from
`CONSTRAINTS.md`, not new product behavior or an HTTP response-time SLA.
If a baseline already misses a floor, record BLOCKED and seek separate approved
remediation. For backend/frontend line coverage below 75%, C-01 stops work
before Slice 1, not merely before completion. This plan does not authorize
broad coverage work or exempt existing deficits. The frontend config's historical ~26% comment is
not a current measurement; Step 0 establishes the actual baseline.

## Verification / Tests

### RED evidence and incremental verification

Every behavior starts with a named failing test and the expected reason.
Use the public HTTP seam, mapper output, or user interaction; do not assert
private state or copy production calculations into the expected value.
Read fixtures from existing test patterns; no shared fixture rewrite is needed.
For migration tests, use isolated test DBs, never the developer or production DB.

Canonical focused commands, from repository root:

```bash
(cd backend && php artisan test --filter='HomepageSlide|HomepageSlider')
(cd backend && php artisan test --filter='MediaFileDeleteProtection|MediaFileUsage|MediaFileUsageQueryScope')
(cd frontend && npm run test -- src/components/public/homepage-slider.test.tsx)
(cd frontend && npm run test -- src/components/public/home-slider-placement.test.tsx)
(cd frontend && npm run test -- src/components/cms/homepage-slide-editor.test.tsx)
(cd frontend && npm run test -- src/components/cms/homepage-slider-settings.test.tsx)
(cd frontend && npm run test -- src/app/cms/dashboard/homepage-slides/page.test.tsx)
(cd frontend && npm run test -- src/lib/cms-mappers/homepage-slider.test.ts)
```

Run relevant focused commands after each packet, plus frontend typecheck/lint
for changed TS/TSX and targeted Pint/Larastan for PHP. Record command, expected
RED reason, final exit code, and test names in the implementation session.
Full suites run at slice gates and final integration, not in the planner session.

### Final quality commands

Stop active backend requests before the preflight in `composer test`.

```bash
(cd backend && composer test)
(cd backend && php artisan test --coverage --min=75)
(cd backend && /usr/bin/time -p env XDEBUG_MODE=off php artisan test --testsuite=Unit)
(cd backend && composer audit --no-interaction)
(cd backend && ./vendor/bin/pint --test)
(cd backend && ./vendor/bin/phpstan analyse)
(cd frontend && npm run test)
(cd frontend && npm run test -- --coverage)
(cd frontend && npm audit --audit-level=high)
(cd frontend && npm audit --omit=dev --audit-level=high)
(cd frontend && npm run check:api-types)
(cd frontend && npm run typecheck)
(cd frontend && npm run lint)
(cd frontend && npm run check:client-boundary)
(cd frontend && npm run build:validation)
(cd frontend && npm run check:isr-manifest)
(cd frontend && npm run budget:status)
(cd frontend && npm run scan:secrets)
git diff --check
```

Do not run release builds with empty-CMS validation bypasses. A validation
build is not release/deployment approval. If secret scanning or budget inspection
requires a particular build artifact, use its documented build prerequisite;
never reinterpret missing output as PASS.

### Coverage and Unit-suite SLA enforcement

Backend line coverage has a **hard floor of 75%**, with an 85% target. The
full-suite `php artisan test --coverage --min=75` command must exit zero with
an available coverage driver; missing coverage is not success. Do not substitute
the existing CI `--min=71`, changed-files-only coverage, or slider-only tests.
Require the 75% full-suite result on SQLite; separately require all existing
SQLite/MySQL CI tests and migration/FK checks to pass. The existing MySQL CI
coverage gate remains 71% and is not claimed as 75% evidence. Record each leg's
actual coverage and DB/driver/PHP versions. The local command above uses the
SQLite test configuration; do not edit shared test config to simulate a MySQL
pass or pretend SQLite-only evidence proves MySQL behavior.

Frontend targets remain >=80% lines and >=75% branches, with a 75% line floor.
Record the full report and explicitly compare against the contract because the
existing Vitest threshold is only 20%. Do not narrow includes/excludes, lower
thresholds, or introduce alternate coverage tooling. Below-floor baselines must
be escalated for a separately approved remediation scope; they cannot be
grandfathered as feature PASS. Under C-01, stop before Slice 1 if either
backend or frontend baseline is below 75%; resume only after separately approved
remediation and successful remeasurement of both. Missing measurements cannot
satisfy the start gate. Target misses above the floor are recorded as
target misses, not represented as target compliance.

Measure only the backend Unit suite, with coverage disabled, using the timed
command above. Record `/usr/bin/time`'s `real` wall seconds, command exit code,
PHP version, runner/CPU, loaded coverage driver, and comparison to the Step 0
baseline on the same environment. Disable PCOV for timing too if it is loaded.
Require tests to pass and **real <30.0s**, with **real <10.0s** as the target.
Exactly 30.0s fails. Do not use full-suite or coverage-enabled runtime as the
Unit SLA measurement. A slower runner may explain a result but does not waive
the gate. Lint/typecheck/Larastan still require zero errors.

### OpenAPI update and drift verification

Builder runs this at 1H, in 2A-doc after 2A, within 3A, and again at 5D. Prepare a
disposable, file-backed SQLite DB in the approved temporary directory with
`APP_ENV=testing`, `DB_CONNECTION=sqlite`, `DB_DATABASE` pointing to that file,
`DB_URL` empty, and Updater/import execution disabled. Never use `:memory:`:
migrate and export run in separate processes. Stop active backend requests;
clear only cached config with `php artisan config:clear`, as the existing
backend drift job does. Apply migrations to that disposable DB, never to dev or
production. Keep the same environment overrides for every artisan/Composer call.

From backend, export using the committed canonical script:

```bash
composer scramble:export -- --no-interaction
```

Review and commit the intended artifact changes with their owning packet.
The 2A/2A-doc pair must both pass before 2B or any Slice 2 delivery gate.
After committing, recreate the disposable schema and export again with the same
environment. From repository root require:

```bash
git diff --exit-code -- backend/storage/api-specs/openapi.json
```

Any diff is FAIL, not a reason to discard the output. Record export exit status,
schema assertions, and zero-diff evidence; export success alone does not prove
schema completeness. Restore cleared local config only through the normal dev
workflow after verification. Do not run `optimize:clear` or a broad rollback.

Run `npm run check:api-types` from frontend as existing CI requires. It checks
the frontend's own committed spec against generated types, not backend-to-
frontend spec equality. Preserve that distinction and the ADR conflict recorded
in Context. Do not invoke `sync:api-spec` or change generated artifacts without
the separate explicit policy decision; do not delete the check to make CI pass.

### Security verification matrix

| Boundary | Required evidence | Owner / packet |
| --- | --- | --- |
| Admin role and host | Guest/wrong-role/public-host rejection on CRUD and settings; no row or settings changes | builder, 1B/2A/3A; reviewer, 5B |
| Stateful CSRF | Real local cookie-session mutation without valid CSRF fails through enabled middleware; valid CSRF succeeds; record status/no-write proof without cookies | tester, 5A; reviewer, 5B |
| Signed public reads | Valid signed homepage succeeds; unsigned/tampered signatures fail under enforced signing configuration | builder, 1C; tester, 5A |
| Input and output safety | Attack URL variants rejected; plain text escaped in browser; no server-side destination fetch; public keys exclude admin metadata | builder/designer, 1B/1C/1D/1E/2A; reviewer, 5B |
| Media ownership | Invalid/private/trashed media rejected; PNG/WebP must be confirmed static, with animated/unknown status rejected; slide deletion retains bytes; reference guards and exceptional delete/restore scenarios pass | builder, 1B/2A/4A; reviewer, 5B |
| Dependency and secret exposure | Composer plus npm full/production audit reports contain zero High/Critical; browser boundary and artifact secret scans pass after build | tester, 5A; reviewer, 5B |

Use a middleware-enabled local HTTP/browser session for CSRF, not only a test
runner that disables CSRF automatically. Do not disable host, signature, or
CSRF gates for positive tests. Registry/network failure is BLOCKED, never zero
advisories. Record advisory IDs, affected packages, severity, command exit codes,
and source/date without credentials. Composer may return nonzero for lower
severities: record those findings and the existing blocking CI outcome honestly;
zero High/Critical does not authorize bypassing a red Composer gate. Conversely,
PR CI's advisory-only audit behavior cannot waive the contract. Do not run
`npm audit fix`, package updates, or lockfile changes under this plan. Escalate
dependency remediation outside the bounded slider scope before declaring green.

### Browser matrix and evidence

Use `composer dev` for backend orchestration, not an additional artisan server.
Run frontend dev with its established configuration. Use real local auth and
CMS HTTP for the full publish/edit/delete/settings flow. Never record credentials.
Use browser automation's request interception only for image-failure scenarios.

At 375, 759, 760, and 1440px, with 200% zoom and both reduced-motion modes:

1. Create/activate a slide, confirm banner-slider-services DOM order, inspect
   cropped image and full readable text, verify no horizontal overflow.
2. Navigate all controls by keyboard; verify focus, labels, >=44px targets,
   same-tab CTA, and absent inactive links. Check supported contrast modes.
3. Enable autoplay, test actual interval, hover/focus/hidden blockers, explicit
   pause after manual navigation, and Resume requiring temporary blockers clear.
4. Test empty/single/multiple collections, a failing image, replacement under
   the same ID, and the media guard. Verify server cache mutation behavior
   separately from frontend cached-page freshness; never weaken cache policy.
5. Verify admin pagination, validation/transport errors, retained unsaved values,
   delete cancel/confirm, staff denial, and no new console errors.

Record per-control outcome, viewport, command/test evidence, and unresolved
limitations. The earlier visual mockup is not implementation verification.

## Risks & Assumptions

All `[ASSUMPTION]` groups in the approved spec are retained below. Approval
allows planning; it does not justify silently widening their meaning.

| Assumption | Risk | Verified in |
| --- | --- | --- |
| Dedicated slide field limits and defaults | High | 1A, 1B, 1C |
| Public-disk JPEG/PNG/WebP selection, confirmed-static PNG/WebP required by C-02 | High | Step 0, 1B, 1F, 2A, 4A |
| Paired CTA with safe root-relative/HTTP(S) URL | High | 1B, 1D, 2A |
| Autoplay false; integer 6000; range 5000..30000 | High | 1C, 3A, 3B |
| Conventional admin CRUD at `homepage-slides` | High | 1B, 2A |
| Only `admin_it`, including settings writes | High | 1B, 1G, 2A, 3A |
| CMS entry and route `Slider Beranda` | High | 1G, 2B |
| Landscape guidance 1600 by 700 | High | 1E, 1F, 5A |
| Transition <=300ms, no animated height | High | 1E, 3C, 5A |

Other implementation risks:

- A complete first vertical slice necessarily spans more than five files.
  This plan does not disguise it as an S/M ticket: it is a milestone containing
  1A through 1H, each limited to at most five implementation/test/artifact files.
  The user approved the milestone granularity; intermediate packets are not
  independently claimed releases.
- C-01 is a start gate, not only a completion gate: a below-75% backend or
  frontend baseline stops Slice 1 pending separately approved remediation.
- C-02 inspection capability is unverified. Unknown animation status must not
  be accepted because a library, metadata field, or browser check is absent.
  Escalate feasibility gaps before implementation; this plan does not authorize
  a new dependency or broad media-pipeline changes.
- Media guards prevent normal admin deletion of referenced files. Exceptional
  deletion tests must use model-level setup without changing that protection.
- Existing global settings rendering also exposes registered public keys.
  The dedicated slider page is the intended editor, but server validation must
  remain authoritative for writes from either existing client surface.
- Runtime image failure recovery must identify URL changes, not permanently
  blacklist an ID. Index-only timer state can otherwise select a removed item.
- Avoid reading body/matchMedia on the server or starting timers before local
  accessibility defaults hydrate. No shared accessibility rewrite is needed.
- Site and system contrast/motion settings must not be overridden by fixed
  component colors or animation declarations; test their actual computed result.

## Rollback / Recovery Plan

1. Prefer disabling autoplay or deactivating slides to hide a faulty surface.
   These existing admin writes retain content and media and invalidate caches.
2. For application regression, stop the rollout and revert the named feature
   commits using the approved Git workflow. Never reset unrelated user work.
   An older frontend ignores the additive Section; the new frontend tolerates
   an old backend that omits it.
3. On a deployed installation, prefer code rollback while leaving additive
   schema/settings intact. Do not remove a table while code still references it.
4. Migration down is destructive to newly created slides. Require separate
   operator approval and a tested DB backup before production schema rollback.
   Remove new code first, then only these two feature migrations in reverse
   order after checking the actual migration batch. Never issue an unreviewed
   broad `migrate:rollback` that could remove unrelated migrations.
5. Test migration down/up only in disposable SQLite/MySQL environments. Confirm
   shared media, unrelated tables, and unrelated settings survive unchanged.

## Git (branch: feature/homepage-slider)

- Revision 1.3 work is on `feature/homepage-slider`, created from the existing
  local planning base. If already on this branch, reuse it rather than recreate
  it. The clarification report and memory checkpoint were already uncommitted;
  preserve them and stage only explicitly approved paths. No commit or push is
  authorized by this documentation revision alone.
- Revision 1.2 baseline: local `main` at `7de31c64`, clean working tree; the
  approved spec and existing plan are already tracked. Commit only this plan
  revision on `main`; the original branch-creation notes below are historical,
  not instructions to recreate `main` or restage the unchanged specification.
- Planning baseline observed: `master` at `8b502a2b`; no tracked local changes.
  The approved `spec/spec-feature-homepage-slider.md` was untracked. Other
  earlier session edits have already been committed by their owning work.
- Repository remote default and CI target are `master`, not `main`.
  To satisfy the planning workflow's required `main` commit without renaming
  the existing default, create a local `main` branch from the observed baseline
  for the approved spec and this plan. Leave `master` and remote configuration
  unchanged. No push, release, or default-branch migration is authorized.
- Stage only the existing approved spec and this new plan. Include both so a
  fresh builder checkout has the required upstream artifact. Do not rewrite
  the spec's contents or stage unrelated files.
- Before execution, create `feature/homepage-slider` from that committed local
  planning base. Keep all five slices sequential on this single branch.
- Commit each green packet with its named conventional message. Builder reviews
  delegated diffs and stages explicit paths, never `git add -A`.
- Commit plans before execution and verify `git status`. Unrelated changes
  discovered later remain untouched and are not silently stashed or committed.

## Integration Notes

- There are no sibling plans and no parallel implementation branches. Merge
  order inside this plan is Slice 1, 2, 3, 4, then final verification/docs.
- Likely overlap with other work: `HomepageService.php`, `AppServiceProvider.php`,
  `routes/api.php`, both TS wire-type files, `home.ts`, `home-screen.tsx`, admin
  navigation, media resolver/observer, and architecture/glossary/API docs.
- The generated backend OpenAPI document also overlaps every API workstream.
  Regenerate it after integrating route/schema changes; do not resolve JSON
  conflicts manually. Coverage-policy or ADR/codegen reconciliation is outside
  this branch; if separately approved, integrate that decision before any
  affected artifact edits and rerun the complete drift/coverage gates.
- Recheck those files against the latest real mainline before execution. If
  another task modified them, integrate deliberately, retain unrelated changes,
  and rerun the existing regression tests. Do not overwrite with old snapshots.
- Backend migration and Section are additive. Deploy the backend schema before
  the new CRUD UI becomes reachable. The mapper's optional Section protects
  public rendering only; it is not a substitute for backend deployment order.
- After every step is verified green, a single-plan merge may follow the builder
  workflow. Keep local `main` as an artifact/integration base only; do not claim
  it replaced repository `master`. Land the verified feature on canonical
  `master` through the repository's approved review/integration flow. No push
  or remote/default-branch change is included in this plan.
- If execution is later split into parallel branches, they must not self-merge.
  The user runs `/integrate` in the agreed integration checkout after all are
  green, and integration removes completed plan/report artifacts.

## Planning Review Record

Read-only reviewer follow-up verified all five initial findings resolved in
version 1.1 on 2026-10-26. This is a planning review, not passing implementation
tests or permission to run production migrations.

| Finding | Resolution |
| --- | --- |
| Missing slide usage count | 4A: service delegation and HTTP assertion |
| Whole-batch test rollback | 1A/3A: specific migrations, disposable DB |
| Edit route convention | 2B: client `useParams`, validated numeric ID |
| Landing-page dependency | 1F: navigation intent; 1G: live landing |
| Single Upsert request | 1B: bounded merged-validation rationale |

### Revision 1.2: User-supplied audit findings

Planning remediation only; implementation checks below remain unchecked.
No standalone audit report was available to update, and no unseen audit score
or independent approval is claimed.

| Finding | Planned resolution | Required delivery evidence |
| --- | --- | --- |
| Missing OpenAPI update/drift check | 1H plus refresh in 2A/3A and final 5D | Schema assertions, canonical export, committed artifact, reproducible zero diff |
| Backend coverage floor ambiguous | Step 0, 5A, 5D and explicit `--min=75` | Full-suite coverage report >=75%, driver/DB and command exit recorded |
| Security verification incomplete | Security matrix, 5A/5B dependency/secret/boundary checks | Negative/positive HTTP evidence, audit severities, scan exit codes |
| Unit SLA verification absent | Baseline/final timed Unit command without coverage | Passing Unit suite, recorded wall time <30.0s; <10.0s target tracked |

Self-assessment, review iteration 1 for this revision: completeness 38/40,
clarity 28/30, alignment 27/30, projected readiness **93/100**. This rates the
plan's explicit tasks and gates, not passing implementation or resolved
repository policy. The existing ADR/codegen conflict is isolated behind a human
decision before any affected edits; a required unresolved policy change or
below-floor delivery result blocks execution completion regardless of this score.

### Revision 1.3: Clarification decisions and packet impact

Source: `docs/audit/clarification-report-homepage-slider-2026-10-26.md`,
review iteration 1. The user selected A for both C-01 and C-02, then PROCEED
to finalize clarification and subsequently authorized this plan revision.
No application tests or runtime inspection capability were verified here.

| Finding | Resolution in this plan | Remaining execution evidence |
| --- | --- | --- |
| C-01 baseline stop timing | Step 0 start gate and coverage/final gates stop before Slice 1 when either baseline is below 75% | Full-suite reports and successful remeasurement after separately approved remediation |
| C-02 animation uncertainty | Contract, Step 0 capability gate, 1B/1F/2A and security matrix require confirmed-static PNG/WebP; reject animated/unknown with 422 and no writes | Verified inspection seam, real static/animated/indeterminate fixtures, API and editor outcomes |
| 2A understated impact | Five-file behavior packet plus dependent 2A-doc, two required files with a five-file cap; both block 2B | Named file list and passing HTTP/document/drift checks |
| 3A understated impact | Five files including generated backend OpenAPI; split before adding annotation files beyond cap | Named file list and passing settings/document/drift checks |

Projected readiness after document remediation: completeness 38/40, clarity
29/30, alignment 28/30, total **95/100**. This is an author self-assessment,
not independent audit approval, measured coverage, or proof of static-image
inspection. All implementation tasks remain unchecked. Preserve the five
vertical milestones and verify this revised artifact before implementation.

## Final Floor-Guard Gate

- [ ] All focused and full unit, feature, contract, and frontend suites pass.
- [ ] SQLite and MySQL migration/FK behavior are verified; coverage floors hold.
- [ ] Full backend line coverage >=75% (target >=85%) is recorded with passing
  `--min=75`; frontend line coverage >=75% and target results are recorded.
  A below-floor baseline leaves this gate BLOCKED pending separately approved
  remediation, not waived or silently expanded into repo-wide coverage work.
  C-01 also requires stopping before Slice 1 and successful remeasurement of
  both baseline coverage reports before implementation resumes.
- [ ] C-02 inspection capability is evidenced; animated/indeterminate PNG/WebP
  selection fails 422 without writes on creation/replacement/activation, static
  fixtures succeed, and the editor retains inputs and shows media errors.
- [ ] Backend Unit suite passes without coverage overhead and real wall time
  is <30.0s; <10.0s target and baseline comparison are recorded.
- [ ] Backend OpenAPI contains the implemented contracts and re-export produces
  no diff; existing frontend API-type drift check passes or remains BLOCKED
  pending explicit policy resolution, never reported as feature completion.
- [ ] Composer/npm audits show zero High/Critical, existing blocking audit gates
  pass, security matrix evidence is complete, and secrets scans pass.
- [ ] Typecheck, Pint, Larastan, lint, build, ISR, boundary, budget, and secret
  gates pass with recorded evidence, not absent-artifact assumptions.
- [ ] No suppressions, skipped tests, removed assertions, weakened gates, or
  new runtime dependencies are introduced.
- [ ] Every HS acceptance ID has passing tests and required browser evidence.
- [ ] Human pre-execution review and phase approvals are recorded.
- [ ] No unrelated work, production data, media files, or remote branches were
  altered outside approved scope.
