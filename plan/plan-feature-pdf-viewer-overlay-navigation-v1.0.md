---
goal: Protected PDF byte delivery and four-surface overlay navigation
version: 1.0
date_created: 2026-09-23
status: Approved for isolated TDD execution
approved_on: 2026-09-23
upstream_prd: docs/prd/prd-pdf-viewer-overlay-navigation.md
upstream_spec: spec/spec-feature-pdf-viewer-overlay-navigation.md
target_executor: /tdd-write-code
tags: [feature, tdd, vertical-slice, pdf, security]
---

<!-- markdownlint-disable -->

# Implementation Plan: Protected PDF Viewer and Private Delivery

## 1. Architectural Strategy and Task Graph

This plan was approved by the user on 2026-09-23 **for isolated TDD execution
only**, after the three-artifact re-audit scored 92/100. PRD v1.2, spec v1.2,
and ADR-0009 were separately approved as design documents. These approvals
do not authorize production access, host changes, migration, deployment, or
changes to the sealed Updater subsystem.

**No early production deployment (user-selected option A):** T01–T15 may be
implemented and tested on this feature branch and controlled fixture hosts.
Do not merge, package for a production release, deploy, or activate **any**
PDF-private delivery or viewer change independently. No feature flag or
partial production release substitutes for the cutover gate in Section 6.

The operator will prove static-file denial and missing-file routing on
controlled hosts before release; local TDD does not claim that proof.
Build a published PDF's authorized direct path using private fixtures before
switching new uploads to private storage. Extend that working path through the
same-origin proxy, revocation, signed preview, CMS credentials, and the four
viewer surfaces. Reconcile all write/delete/import paths before considering
the existing-file cutover. Never move old files merely because app tests pass:
the final phase requires separate live-host evidence and operator approval.

```mermaid
graph TD
    G[Approved isolated TDD only] --> T01[01 Published direct PDF]
    G --> T00[00 Operator host feasibility]
    T01 --> T02[02 New private PDF upload]
    T01 --> T03[03 Published same-origin proxy]
    T03 --> T04[04 Reference revocation]
    T04 --> T05[05 Scoped signed preview]
    T02 --> T06[06 Authenticated CMS PDF read]
    T03 --> T07[07 Public overlay navigation]
    T05 --> T08[08 Signed-preview viewer]
    T06 --> T09[09 Editor chip viewer]
    T06 --> T10[10 Media Library detail viewer]
    T02 --> T11[11 Replacement and removal]
    T11 --> T12[12 Private PDF import]
    T12 --> T12B[12B Managed file lifecycle]
    T04 --> T13[13 Legacy inventory and journal]
    T05 --> T13
    T12B --> T13
    T13 --> T14[14 Host cutover rehearsal]
    T00 --> T14
    T08 --> T15[15 Cross-surface acceptance]
    T09 --> T15
    T10 --> T15
    T14 --> T15
```

**Sizing rule:** Every ticket targets at most five primary source/test files;
split it during execution if discovery exceeds that limit. Tasks describe a
user- or operator-observable outcome, not a horizontal layer. Updating an
existing contract test alongside a changed wire shape is mandatory.

## 2. Requirements and Execution Gates

- **Access:** PRD FEAT-007, AC-013/019–022; spec REQ-001–007 and SEC-001.
  Current publication state, exact persisted link identity, and scoped preview
  must govern *every* newly initiated direct/proxy GET, HEAD, and Range request.
- **Viewer:** PRD FEAT-001–006, AC-001–012/014–018; spec REQ-008–011. Preserve
  bottom controls/download, one rendered page, editor state, and non-PDF media.
- **Cutover:** PRD AC-011/021; spec REQ-012–014 and ADR-0009. All CMS-managed
  PDFs, including unindexed/mislabelled legacy bytes, move off web roots only
  after a real host denies still-physical files. Temporary non-PDF outage may
  extend on failure; original access must return before completion.
- **Approval before code:** PRD/spec links, glossary, and ADR are aligned
  and PRD/spec/ADR document approvals recorded. The PRD ↔ spec ↔ revised-plan
  audit and explicit user approval are recorded. Only isolated test-first
  implementation is authorized; no document approval authorizes host or
  production actions.
- **Approval before host changes:** Operator explicitly authorizes each
  rehearsal on a controlled host and later any separate production cutover.
  A passing CI suite is not authorization for either action.
- **Production release hold:** An isolated test or passing ticket gate never
  enables private delivery in production. Before any production promotion,
  reconcile T13's **actual production** read-only inventory across all public
  roots and aliases, obtain T00/T14 evidence on both cPanel layouts, and
  obtain separate operator authorization. At cutover, prove denial while
  physical PDFs still exist, deploy the authorization-capable release **only
  while the proven guard remains active**, use its T13 command to relocate and
  verify all public copies, then lift the guard. Deployment behind a verified
  guard during the separately authorized cutover is not early public
  activation. A missing proof or unsafe state blocks promotion; Section 6
  defines the negative preflight.
- **Quality:** Respect `CONSTRAINTS.md` coverage, lint, Larastan, typecheck,
  build, secret-scan, and anti-suppression floors. Do not skip tests, edit the
  sealed Updater, or change existing non-PDF steady-state behavior.

## 3. Risks and Assumptions

- **High — private disk:** Spec assumes `local` at `storage/app/private`, a
  stable logical path, and `MediaFile.disk` ownership. T02 may use isolated
  local fixture roots outside fixture web roots only; confirm the real private
  root is outside *every* web root and alias for both cPanel layouts before
  host rehearsal, packaging, merge, or deployment. The documented all-in
  layout currently places `src/storage/` inside `public_html/`; an `.htaccess`
  deny is not equivalent to an outside-web-root private root. If the operator
  cannot supply an external root, redesign the all-in layout before release.
- **High — reference formats:** Spec assumes published references can be
  extracted from persisted post/page `content`. Reconcile inventory formats;
  exact normalized path match is required, not `MediaUsageResolver::isUsed`.
- **High — host routing:** `backend/public/.htaccess` skips existing files.
  A Laravel-only deny cannot protect them. If a real host cannot deny the
  whole storage tree while still-public PDF bytes exist or cannot route
  missing legacy URLs to Laravel, block cutover; do not relax authorization.
- **High — shared feature dependencies:** ADR-0007/0008 and the shared glossary
  were copied as relevant planning context from an uncommitted workspace.
  Reconcile these shared artifacts in integration without pulling the picker
  plan or unrelated dirty changes into this branch.
- **Medium — browser oracle:** Establish fixed desktop 1280×800 and mobile
  390×844 viewports, and a checked-in three-page PDF fixture with portrait,
  landscape, and viewport-taller pages. At the same device-pixel ratio,
  compare rounded CSS-pixel `window.scrollY` and viewer rectangle top/left;
  each delta must equal zero. Confirm fixture dimensions and renderer-settled
  timing during T07 rather than accepting jsdom geometry as proof.
- **Medium — historic bytes:** Already downloaded copies cannot be revoked;
  invalidate controllable CDN caches and record this limit in host evidence.

## 4. Tracer-Bullet Implementation Slices

### Phase 0: Operator-Owned Host Feasibility (Before Release, Not Local TDD)

#### Ticket-00: Operator can prove a still-physical PDF is blocked

- **Owner and gate:** The operator performs this later via cPanel and a
  browser; the agent must not probe either named domain or change host files.
  T01–T13 may be coded and tested on isolated local fixtures without T00,
  but T14, merge, production packaging, deployment, and migration remain
  blocked until T00 evidence is reviewed. **Size:** S/M. **Seam:** Fresh
  external direct/proxy GET/HEAD/Range on each cPanel layout actually used;
  the other documented layout must be rehearsed before claiming support for it.
  The supplied `test.pn-tanahgrogot.go.id` / `api.pn-tanahgrogot.go.id`
  pair identifies a split-domain candidate only, not proof of either layout.
  If an all-in fixture host is unavailable, dual-layout release verification
  stays open; do not mark T00 or T14 complete from split-domain results alone.
- **Files:** `ops/CPANEL_DEPLOYMENT.md` and the browser/cPanel manual rehearsal
  checklist `ops/PDF_HOST_REHEARSAL.md`, with an optional local probe harness
  under `ops/scripts/`; no
  server terminal is required. Read `backend/public/.htaccess` as baseline
  evidence; do not change or ship a host rule in this ticket. Do not edit
  the Updater.
- **RED:** On an isolated fixture host, show that an existing physical PDF
  escapes Laravel's normal `!-f` front-controller rewrite; record baseline
  direct/proxy non-PDF status, content type, Range headers, and body digest.
- **GREEN:** Rehearse a temporary storage-wide host deny including discovered
  aliases. Before moving any fixture, external GET/HEAD/Range to normal- and
  misleading-extension PDF paths must return **no PDF bytes**. Assert the
  non-PDF fixture is also unavailable while the guard is active. Rehearse
  missing-file routing to Laravel after the fixture is moved off web root.
- **VERIFY:** Save timestamp, layout, URL class, method, status, relevant
  headers, body digest/zero-byte proof, and host rule identity without tokens
  or signed proof in logs. Failure blocks T14 and production migration.
- **COMMIT:** `test(pdf): prove isolated host denial boundary`.

### Phase 1: Published Private PDF End-to-End

#### Ticket-01: A published private PDF is readable at its legacy direct URL

- **Blocked by:** Approved isolated-TDD scope only. Phase 0 host proof is
  deferred to the operator and still blocks T14 and every release; no
  production relocation or host access is permitted in this ticket.
  **Size:** M. **Seam:** `GET/HEAD /storage/{path}` with real test DB and
  independent public/private file roots.
- **Files:** `backend/routes/web.php`, a narrowly scoped PDF delivery
  controller and authorization service under `backend/app/`, and a new
  `backend/tests/Feature/PdfDeliveryTest.php` (up to five primary files).
- **RED:** Store a PDF on the private fake disk at the historic logical path;
  persist one published Attachment Block reference. Direct GET/HEAD/Range
  currently cannot read it. Test no-body 404 for draft-only, unknown, or
  deleted paths, and 400 for malformed paths; retain non-PDF static routing.
- **GREEN:** Add the Laravel legacy-path seam, exact root/segment validation,
  per-request `Post::published()` lookup, private disk resolution, status
  200/206 and correct HEAD/range/cache headers. One published reference alone
  grants the named PDF; missing/denied cases return no PDF bytes.
- **VERIFY:** Focused `cd backend && php artisan test --filter=PdfDeliveryTest`;
  `./vendor/bin/pint --test` and `./vendor/bin/phpstan analyse` from backend.
- **COMMIT:** `feat(pdf): authorize legacy direct reads`.

#### Ticket-02: A newly uploaded PDF uses private bytes and a stable URL

- **Blocked by:** Ticket-01; local fixture-only implementation is authorized,
  but real host writes and release stay blocked by the private-root proof in
  Section 3. **Size:** M. **Seam:** Admin upload HTTP endpoint
  followed by published direct PDF read through its returned logical URL.
- **Files:** `backend/app/Services/Media/Actions/MediaUploadAction.php`,
  `backend/app/Models/MediaFile.php`,
  `backend/app/Http/Resources/Api/V1/Admin/MediaFileResource.php`, and
  `backend/tests/Feature/UploadAttachmentTest.php` (extend or add focused cases).
- **RED:** Upload attachment and Media Library PDF fixtures and assert bytes
  never reach the public disk; an authorized published reference must retain
  `/storage/{path}`. A non-PDF upload keeps its existing public disk/URL. Force
  a generated logical-path collision with an existing legacy public file and
  assert a successful upload chooses a distinct logical path; if no safe path
  can be allocated, it fails without changing either file. Neither outcome
  may shadow or overwrite the legacy URL before cutover.
- **GREEN:** Select the private disk for verified PDFs, keep stable logical
  URLs in admin responses, allocate a collision-free logical path or fail
  without modifying either file, and clean up failed private writes. Do not return
  `Storage::disk('local')->url(...)` as a permanent public PDF URL.
- **VERIFY:** Focused upload/direct tests, `pint --test`, and Larastan; verify
  public non-PDF upload behavior and contract response shape.
- **COMMIT:** `feat(pdf): store new uploads privately`.

#### Ticket-03: A published PDF loads through the same-origin viewer proxy

- **Blocked by:** Tickets 01–02. **Size:** M. **Seam:** `GET/HEAD
  /api/attachment/{path}` and an actual public Attachment Block source URL.
- **Files:** `frontend/src/app/api/attachment/[...path]/route.ts` and its
  `route.test.ts`, `frontend/src/lib/attachment.ts` and `attachment.test.ts`.
- **RED:** Test approved PDF GET/HEAD/Range forwarding; an upstream 403/404
  returns bodyless/non-PDF 404 rather than 502. Transport errors remain 502.
  Existing video/audio Range, `attachments|media` allowlist, and non-PDF
  responses remain unchanged; an external URL stays external.
- **GREEN:** Proxy only validated logical paths/Range with no privileged
  server-side signing for anonymous PDF requests. Forward approved upstream
  PDF headers and `private, no-store`; preserve existing non-PDF transport.
- **VERIFY:** `cd frontend && npm run test -- src/app/api/attachment/[...path]/route.test.ts src/lib/attachment.test.ts`,
  then `npm run typecheck` and `npm run lint`.
- **COMMIT:** `feat(pdf): proxy authorized published bytes`.

- [ ] **Phase 1 gate:** Demo a new, privately stored, published PDF at both
  direct and proxy URLs; an unreferenced private PDF denies both; non-PDF
  direct/proxy access remains unchanged. Run focused backend/frontend tests
  in isolation only; do not promote or enable any Phase 1 code in production.

### Phase 2: Revocation, Preview, and Authenticated Access

#### Ticket-04: Removing the last published reference revokes both reads

- **Blocked by:** Tickets 01 and 03. **Size:** S/M. **Seam:** Newly initiated
  direct and proxy GET/HEAD/Range before and after a persisted post update.
- **Files:** PDF authorization service from Ticket-01,
  `backend/tests/Feature/PdfDeliveryTest.php`, and
  `frontend/src/app/api/attachment/[...path]/route.test.ts`.
- **RED:** Two published references grant PDF A; removing one keeps both
  paths readable, removing/unpublishing the last denies the next new request.
  Test scheduled/deleted content, an ordinary anchor with `#page=2`, a
  lookalike path, a foreign host, query-bearing stored anchors, and traversal.
  Concurrent request started before commit may finish; after commit must deny.
- **GREEN:** Compare only canonical persisted link paths with the current
  published scope on each request; strip only presentation fragments. Do not
  use cached grant flags or `MediaUsageResolver::isUsed` for publication.
- **VERIFY:** Focused `PdfDeliveryTest` and proxy route test. Check denial
  bodies/headers and original non-PDF Range behavior.
- **COMMIT:** `feat(pdf): revoke access with last reference`.

#### Ticket-05: A signed draft preview reads only its referenced PDF

- **Blocked by:** Tickets 03–04. **Size:** M. **Seam:** Existing signed preview
  URL → direct and same-origin PDF byte reads for the exact post/page.
- **Files:** `backend/app/Support/PreviewUrl.php`, the PDF authorization
  service, `backend/tests/Feature/PreviewApiTest.php`,
  `frontend/src/app/api/attachment/[...path]/route.ts`, and its route test.
- **RED:** A real 15-minute `PreviewUrl::for()` proof permits draft PDF A
  only. B, another post/page, changed content, an altered ID/signature,
  duplicate or unknown query keys, and expiry deny via both routes; a
  separately published A remains readable after preview expiry.
- **GREEN:** Verify the original preview route's signed parameters and
  current persisted reference. The exact proof query is `kind=posts|pages`,
  `id`, `expires`, and `signature`; reject duplicate or unknown keys. Forward
  only that proof and an optional single Range header. Do not treat the server
  API shared secret or possession of a PDF path as end-user proof.
- **VERIFY:** Focused preview/PDF delivery/route tests with frozen time and
  real Laravel signature validation; check no-store and no signed-proof leaks.
- **COMMIT:** `feat(pdf): scope signed preview bytes`.

#### Ticket-06: An authorized CMS user can read a private PDF by media ID

- **Blocked by:** Tickets 02 and 04. **Size:** S/M. **Seam:** Existing Sanctum
  admin media download plus an authorized path-scoped lookup if needed by an
  older editor anchor.
- **Files:** `backend/app/Http/Controllers/Api/V1/Admin/MediaFileController.php`,
  `backend/app/Services/Media/MediaFileService.php`,
  `backend/tests/Feature/Api/V1/Admin/MediaFileDownloadTest.php`, and,
  only if necessary, `backend/routes/api.php`.
- **RED:** An authenticated admin permitted by the existing single-file
  media policy reads a private PDF; anonymous callers cannot. An editor
  anchor lookup must respect the existing post/page editor permission without
  silently narrowing the existing single-file media download policy. Current
  public media download must still work, and a media ID alone never grants
  unauthenticated public access.
- **GREEN:** Reuse existing Sanctum/admin transport and media-read policy;
  resolve the private disk per stored MediaFile. Limit any new path-scoped
  admin seam to an authorized, existing file; do not expose a new public
  listing or permanent URL.
- **VERIFY:** Focused admin download/policy tests, PHPStan, and Pint. Record
  current single-file-vs-bulk authorization semantics rather than widening
  bulk access silently.
- **COMMIT:** `feat(pdf): read private PDFs in CMS`.

- [ ] **Phase 2 gate:** Direct and proxy published/revoked/preview cases pass
  with real DB and signatures; editor credentials work only via the admin
  seam. Re-run all backend API contract tests touched by wire changes.

### Phase 3: Four-Surface Viewer Parity

#### Ticket-07: A public reader advances one PDF page without losing place

- **Blocked by:** Ticket-03. **Size:** M. **Seam:** Published viewer controls
  in `frontend/src/lib/attachment.ts` plus actual-browser geometry.
- **Files:** `frontend/src/lib/attachment.ts`, `attachment.test.ts`, the
  existing attachment-viewer stylesheet. Use the available Playwright browser
  MCP for the real-browser geometry check; do not add a repo runner or browser
  dependency in this ticket. Defer the checked-in automated E2E spec/fixture to
  Ticket-15, which already owns cross-surface browser fixtures.
- **RED:** Assert one accepted activation, shared overlay/bottom page state,
  in-flight lock, focusable unavailable boundaries, touch reveal/outside tap,
  independent two-viewer state, successful/failed announcements, retained
  canvas/scroll on failed render, and truthful download feedback in Vitest.
  Separately use the real-browser MCP with varied page sizes to verify zero
  rounded CSS-pixel movement of `window.scrollY` and viewer top/left after
  Next/Previous.
- **GREEN:** Reuse pdf.js and the worker; render into a detached canvas, swap
  only on success, reset PDF-container `scrollTop` to 0 after success, and
  retain bottom toolbar/download. Keep tall-page internal scrolling separate
  from surrounding-page scroll; load no worker on pages without a PDF.
- **VERIFY:** Focused Vitest and manual real-browser desktop/mobile checks
  using the session browser MCP and a runtime-generated three-page PDF fixture
  (portrait, landscape, viewport-taller); record geometry deltas and internal
  page scroll results in the ticket handoff. Run `npm run typecheck`,
  `npm run lint`, and client-boundary check.
- **Browser handoff (2026-09-24):** Chromium used the compiled application
  stylesheet, PDF.js, and a runtime-generated three-page fixture (portrait
  `918×1188`, landscape `1188×750`, tall `918×3000` canvas pixels at scale 1.5).
  At `1280×800`, viewer origin was `(top 120, left 214)` with `scrollY=776`;
  at `390×844`, it was `(top 120, left 24)` with `scrollY=817`. Previous/Next
  transitions among all three page sizes had rounded deltas of `0px` for
  `scrollY`, viewer top, and viewer left at both viewports. Tall-page internal
  scrolling reached `scrollTop=140` without moving the outer page: desktop
  `560/2729px` client/scroll height; mobile `591/1126px`.
- The local Next route did not hydrate in the browser session, so geometry used
  a static harness with DOM structure matching the renderer, not an end-to-end
  run of `renderPdfViewers`. The harness loaded the compiled app stylesheet and
  real PDF.js; Vitest covers the actual renderer and interaction state. Browser
  hit-testing confirmed hidden overlay buttons pass through to the page and
  revealed/focused overlay buttons receive pointer hits. Touch state, including
  first-toolbar activation and outside-tap dismissal, is covered by Vitest.
  Checked-in browser E2E remains deferred to Ticket-15.
- **Local verification:** `npm test` passed (85 files, 721 tests);
  `npm run typecheck`, `npm run lint`, `npm run check:client-boundary`, and
  `git diff --check` passed.
- **COMMIT:** `feat(pdf): add stable overlay navigation`.

#### Ticket-08: A signed-preview reader navigates only a permitted PDF

- **Blocked by:** Tickets 05 and 07. **Size:** S/M. **Seam:** Published-viewer
  reuse on `/preview/{posts,pages}/{id}` with file-scoped PDF proof.
- **Files:** Existing frontend preview routes/screens,
  `frontend/src/lib/attachment.ts`, and focused tests. Do not guess a new
  public URL shape. A checked-in browser acceptance spec and fixture are
  deferred to Ticket-15; T08 uses local manual browser checks only.
- **RED:** A preview holder without CMS credentials can navigate A, cannot
  read B, and loses new reads on expiry; a proof is never attached to external
  or unrelated links. A failed PDF load leaves the preview page usable.
- **GREEN:** Derive the PDF source from the canonical preview context and
  forward only its exact proof to the same-origin proxy. Reuse the viewer
  state/controls from Ticket-07, not a second implementation.
- **VERIFY:** Focused Vitest/preview integration; run the existing backend
  signed-preview/PDF authorization tests for file scope and expiry; perform
  local manual browser checks for preview viewer geometry and proof-scoped
  PDF navigation. Do not add an E2E runner or committed browser fixture here;
  Ticket-15 owns automated cross-surface acceptance.
- **Implementation:** Both signed-preview routes derive the proof tuple from
  their canonical route context and pass it through the shared public screens.
  The attachment helper forwards only the four proof fields for allowlisted
  local PDFs; external, queried/fragmented, disallowed-root, and non-PDF links
  remain unmodified or proof-free. The proxy treats a structurally valid proof
  as protected-PDF intent so MIME-marked PDFs with extensionless paths retain
  PDF no-store, Range, response-type, and bodyless-denial handling; Laravel
  remains authoritative for the exact local PDF record and preview permission.
- **Browser handoff (2026-09-24):** A loopback-only Next dev server and mock API
  rendered a runtime-generated two-page draft PDF. On desktop (`1280×800`),
  Next/Previous transitions kept page scroll and viewer position unchanged. At
  mobile (`390×844`), the viewer measured `370px` wide with no horizontal body
  overflow; toolbar navigation kept `scrollY`, viewer position, and internal
  scroll unchanged once the toolbar was visible. The mock received one request
  with the exact `kind=posts`, `id=123`, `expires`, and `signature` tuple. No
  production host or credentials were used; the generated worker and local
  servers were removed afterward.
- **Local verification:** Frontend `npm test` passed (87 files, 735 tests),
  typecheck, lint, client-boundary, and `git diff --check` passed. Backend
  `PreviewApiTest`, `PdfDeliveryTest`, and `MediaFileDownloadTest` passed (55
  tests, 234 assertions). Focused tests cover route proof context, shared-screen
  wiring, external/non-PDF/allowlist boundaries, expiry and file-scoped backend
  authorization, and extensionless MIME-PDF delivery through the proxy.
- **COMMIT:** `feat(pdf): navigate scoped draft previews`.

#### Ticket-09: An editor opens a private PDF without modifying content

- **Blocked by:** Tickets 06 and 07. **Size:** M. **Seam:** PDF Editor Block
  chip → viewer inside `WpBlockCanvas` → same unchanged chip on close.
- **Files:** `frontend/src/components/cms/wp-editor/wp-attachment-node.ts`,
  `wp-block-canvas.tsx`, their existing tests, and existing
  `frontend/src/lib/cms-admin-client.ts` transport (at most five files;
  split if a separate shared component is required).
- **RED:** Open/navigate/close with unsaved edits, then assert TipTap content,
  dirty state, and sibling Editor Blocks are unchanged. Anonymous/public
  transport cannot replay the admin PDF read; PDF source failure cannot
  discard edited content. The attachment picker still selects immediately.
- **GREEN:** Expand only a PDF chip inside the canvas; fetch bytes through
  existing credentialed admin transport and feed the shared pdf.js viewer.
  Do not write PDF UI state into TipTap content.
- **VERIFY:** Focused editor component tests, typecheck/lint, and actual
  editor browser position test with an authorized CMS session.
- **Approach (2026-09-24, operator-confirmed):** The chip is a TipTap React
  NodeView registered by extending `WpAttachmentNode` inside
  `wp-block-canvas.tsx`; the chip component and its tests live in
  `frontend/src/components/cms/wp-editor/wp-attachment-chip.tsx`. Bytes come
  from the credentialed admin transport (`admin/media-files/resolve-pdf` →
  `admin/media-files/{id}/download` through `adminBlobRequest`), then an object
  URL feeds the shared `renderPdfViewers` renderer — one viewer implementation,
  no second iframe path and no public-proxy reuse for editor reads. Collapse
  unmounts the host and revokes the object URL. This exceeds the ticket's
  five-file sizing note by two bounded additions: the new chip module (with its
  test) and a two-line `document.id`/`document.type` thread through
  `wp-editor-canvas.tsx`; the node file itself stays unchanged.
- **Edge case:** An unsaved post has no id, so no canonical preview/editor
  authorization target exists yet; the chip explains that the draft must be
  saved first and performs no admin read.
- **Implementation:** The chip is a React NodeView registered by extending
  `WpAttachmentNode` in the canvas; it reads the anchor's storage path from the
  node's link mark and only offers a chip for allowlisted local PDFs (non-PDF
  and external links keep their current behaviour). Expanding resolves the
  path to a MediaFile id through `admin/media-files/resolve-pdf` (`post_type`,
  `post_id`, path) and then reads bytes from `admin/media-files/{id}/download`
  through the credentialed admin transport (`adminBytesRequest`, same contract
  as the blob request: credentials, timeout/retry, 401 interceptor). Bytes are
  handed to the shared `renderPdfViewers` through `setPdfViewerBytes`, so the
  published, preview and editor surfaces share one renderer; the download
  control reuses `downloadMediaFile` (no blob anchor).
- **CSP finding (2026-09-24):** The first implementation passed an object URL
  to pdf.js. A loopback browser run showed CSP `connect-src` (dev and
  production: `'self'` plus backend origins, never `blob:`) blocking
  `fetch(blob:…)`, so pdf.js fell back to "PDF tidak dapat ditampilkan" in the
  real editor. Fixed by handing bytes over in memory (`getDocument({ data })`
  for the registered placeholder) instead of loosening CSP. Candidate ADR: keep
  `connect-src` free of `blob:` and treat in-memory bytes as the editor viewer
  contract; the `attachment.ts` registry now encodes that rule.
- **Browser handoff (2026-09-24):** A loopback-only run (mock admin API,
  local Next dev, fake `web-cms-session` cookie) rendered a two-page draft PDF
  through the real editor: chip expanded, `renderState=rendered`, status
  "Halaman 1 dari 2", Next advanced to page 2 with zero delta in page scroll
  (260), viewer top/left (373/193), and viewer internal scroll; Next reported
  unavailable at the last page. No `blob:` appeared anywhere in the DOM, the
  fixture paragraphs and the sibling attachment block were untouched, the
  editor showed no dirty indicator, and the download control was present
  (`Unduh SOP.pdf`). Upstream calls observed with the exact canonical params
  (`path=attachments/SOP.pdf&post_type=post&post_id=42`). No production host or
  real credentials were used; the generated PDF worker and both loopback
  servers were removed afterwards.
- **Local verification:** Frontend `npm test` passed (88 files, 746 tests),
  `npm run typecheck`, `npm run lint`, `npm run check:client-boundary`, and
  `git diff --check` passed. New coverage: chip transport/no-chip cases,
  content-safety, denied reads at both stages, fresh authorization per expand,
  credentialed download, and the renderer's byte-source path.
- **COMMIT:** `feat(pdf): view private PDFs in editor`.

#### Ticket-10: Media Library detail shows the same navigable PDF viewer

- **Blocked by:** Tickets 06–07. **Size:** S/M. **Seam:** Authenticated
  `FilePreview` dialog; attachment picker selection remains immediate.
- **Files:** `frontend/src/components/cms/file-preview.tsx`, a colocated
  `file-preview.test.tsx`, and the shared viewer boundary from Ticket-07
  (reuse, not a separate iframe implementation).
- **RED:** A permitted PDF can navigate in file detail, an unauthorized PDF
  yields no bytes, and non-PDF image/video/document previews remain the same.
  PDF selection in the picker does not open a pre-selection viewer.
- **GREEN:** Replace only the PDF iframe branch with the shared viewer using
  the authenticated admin byte source; leave metadata/actions and non-PDF
  branches unchanged.
- **VERIFY:** Focused component test and authenticated real-browser geometry
  check, plus `npm run typecheck` and `npm run lint`.
- **Implementation:** The dialog's PDF branch now renders a `PdfFilePreview`
  body that fetches bytes for the MediaFile id through the credentialed admin
  transport (`fetchMediaFileBytes` → `adminBytesRequest`) and hands them to the
  shared renderer via `setPdfViewerBytes` — the same in-memory contract as the
  editor chip (CSP `connect-src` never allows `blob:`). Loading shows
  "Memuat PDF…"; denial shows "PDF tidak dapat dibuka. <message>" with the
  dialog and metadata intact; the effect uses a cancelled flag and the body is
  keyed by `file.id` so each open re-authorizes. Image, video, unsupported, and
  sidebar-download branches are untouched; the dialog only opens from explicit
  preview actions in the grid, so picker selection stays immediate.
- **Browser handoff (2026-09-24):** A loopback-only run (mock admin list/stats/
  download endpoints, local Next dev, fake session cookie) opened the Files
  page, launched `FilePreview` for the fixture PDF, and rendered
  `renderState=rendered` with status "Halaman 1 dari 2"; Next advanced to page
  2 with zero delta in page scroll (0), viewer top/left/width (133/33/434),
  and internal scroll; Next reported unavailable at the last page. Zero
  iframes and no `blob:` in the DOM; metadata inputs stayed present; upstream
  observed `media-files/7/download [200]` and the same-origin worker `[200]`.
  The generated worker and both loopback servers were removed afterwards.
- **Local verification:** `npm run typecheck`, `npm run lint`,
  `npm run check:client-boundary`, `git diff --check`, and `npm test` (88
  files, 746 tests) passed with the new `file-preview.test.tsx` (5 tests:
  viewer-from-admin-bytes with no iframe/blob, image/video/unsupported
  branches unchanged, honest denial state).
- **COMMIT:** `feat(pdf): navigate media detail PDFs`.

- [ ] **Phase 3 gate:** AC-001–012/014–018 pass on published, signed preview,
  editor canvas, and Media Library detail at desktop/mobile viewports; render
  failure does not replace a completed canvas or shift surrounding content.

### Phase 4: Complete the New-File Lifecycle

#### Ticket-11: Replacing a PDF never leaves public PDF bytes behind

- **Blocked by:** Tickets 02 and 06. **Size:** S/M. **Seam:** Existing admin
  `POST /api/v1/admin/media-files/{mediaFile}/replace`.
- **Files:** `backend/app/Services/Media/Actions/MediaReplaceAction.php`,
  `backend/tests/Feature/Api/V1/Admin/MediaFileReplaceAuthzTest.php`, and
  `MediaFileReplaceDataLossTest.php`.
- **RED:** PDF→PDF and non-PDF→PDF keep new PDF bytes private; PDF→non-PDF
  restores the prior public-file behavior only after the old private PDF is
  safely removed. Failed writes/DB updates leave no leaked public PDF, lost
  original, or incorrectly switched `disk`/`path`; unauthorized replacement
  remains forbidden.
- **GREEN:** Choose the target disk from verified replacement content, update
  logical path/disk consistently, and delete old bytes only when safe. Keep
  the existing single-operation authorization boundary.
- **VERIFY:** Focused replacement tests on independent fake disks, PHPStan,
  and Pint; rerun direct PDF access and non-PDF upload tests.
- **Implementation:** `MediaReplaceAction` now derives the target disk from
  verified replacement content (sniffed `application/pdf` MIME or a `%PDF-`
  magic prefix — fail-closed: either signal means private `local`), stores
  PDFs with MediaUploadAction's collision-safe cross-disk naming, records
  `disk`+`path`+`mime` atomically in the existing transaction, deletes old
  bytes from their ORIGINAL disk only after the update, and removes the stored
  replacement on any failure. Controller authorization is unchanged.
- **Local verification:** New tests in `MediaFileReplaceDataLossTest` (any→PDF
  private-only with a public-disk `%PDF-` sweep, PDF→PDF both private,
  PDF→non-PDF restores public delivery, both failed-swap directions leave no
  orphan and keep the original) plus the two legacy data-loss tests: 7/7.
  Combined reruns `MediaFileReplace|MediaFileDownload|PdfDelivery|PreviewApi`:
  65 passed ×3. Full backend suite: 1130 passed, 0 failed (1 pre-existing
  skip). PHPStan clean on the action (needed `--memory-limit=1G` locally; the
  default 128M ini limit crashed the worker, not a project gate). Pint clean.
- **Watch item:** One unreproducible flaky run early on (combined filter,
  strict empty-disk assertions hit stray files from other suites sharing the
  fixed fake-disk roots) did not recur after the new tests purge both fake
  disks up front; the purge helper also guards future reruns. CI should keep
  an eye on this class.
- **Flagged, out of scope:** `MediaUploadAction` still picks the disk from the
  sniffed MIME only (no `%PDF-` magic), so a MIME-defying polyglot could be
  uploaded public where replace would keep it private — recommend backporting
  the magic check in a follow-up.
- **COMMIT:** `feat(pdf): preserve storage safety on replace`.

#### Ticket-12: A gated import stores verified PDFs privately

- **Blocked by:** Ticket-11. **Size:** S/M. **Seam:** Gated WordPress media
  import producing a MediaFile and its stable logical URL.
- **Files:** `backend/app/Support/Imports/WordPress/WordPressMediaImporter.php`,
  `backend/tests/Feature/WordPressImporterStorageGuardTest.php`, and one
  existing importer regression fixture in
  `backend/tests/Feature/WordPressRestImportTest.php`.
- **RED:** Import a verified PDF; assert private disk, stable logical URL,
  published direct read, and no public copy. Non-PDF import stays public;
  failure leaves no orphan PDF in either disk.
- **GREEN:** Select disk by verified content in the gated importer; preserve
  the existing `WORDPRESS_IMPORT_ENABLED` default-off boundary and non-PDF
  public path. Verified PDF bytes move from the legacy `imports/wordpress`
  source-derived path to `media/wordpress/{year}/{month}/{name}.pdf` so the
  stable `/storage/{path}` reference uses the already-authorized backend and
  frontend `media` roots without widening either allowlist. A misleading
  source suffix is normalized to `.pdf`; collisions are checked against both
  disks and all `MediaFile` paths before selecting a deterministic hash/random
  fallback. Failed `put`, row creation, or mapping persistence cleans bytes
  from the selected disk.
- **VERIFY:** Focused importer/PDF delivery tests, PHPStan, and Pint. Never
  run the importer against production data in this ticket.
- **Implementation:** `WordPressMediaImporter` accepts PDF only when bytes
  start with `%PDF-` (a remote `application/pdf` header alone is rejected).
  Verified PDFs use `disk=local`, `mime_type=application/pdf`, and rewrite
  their in-content anchor to the private MediaFile's stable logical URL. Images
  keep their legacy public disk/path and content rewrite. Storage-failure
  cleanup uses the actual target disk, including a partial `put` that returns
  false.
- **Local verification:** `WordPressImporterStorageGuardTest`,
  `WordPressRestImportTest`, and `PdfDeliveryTest`: **74 passed / 375
  assertions**. Full backend suite: **1137 passed, 0 failed, 1 skipped**.
  PHPStan on `WordPressMediaImporter` passed with `--memory-limit=1G` (the local
  configured 128M limit crashed its worker); Pint passed. Tests cover private
  bytes, rewritten anchor + published delivery, misleading source extension,
  header-only spoof rejection, partial-write cleanup, DB failure cleanup, and
  unchanged public-image import/idempotence.
- **Reviewer/tester:** Final security review had no blockers; independent tester
  reran the focused suite (74/375). Non-blocking follow-ups: remote response
  body buffering has no explicit byte cap; `featured_media` PDFs remain outside
  the in-content PDF import seam; sized-variant PDF canonical probing still
  reports `canonical_probe_failed` while importing the variant successfully.
- **COMMIT:** `feat(pdf): import PDF bytes privately`.

#### Ticket-12B: Managing a private PDF respects existing permissions

- **Blocked by:** Ticket-12. **Size:** M. **Seam:** Admin trash, restore,
  single-file download, bulk export, empty-trash, and permanent delete.
- **Files:** `backend/app/Services/Media/MediaFileService.php`,
  `backend/app/Services/Media/Actions/MediaTrashAction.php`,
  `backend/tests/Feature/Api/V1/Admin/MediaFileDownloadTest.php`, and
  `MediaFileBulkAuthorizationTest.php`, plus
  `backend/tests/Feature/Api/V1/Admin/MediaFileDeleteProtectionTest.php`.
- **RED:** Download/export a private PDF with current permissions; trash,
  restore, force-delete, bulk-delete, and empty-trash resolve the correct
  disk. A deleted PDF denies public reads, old private bytes are removed only
  as allowed, and no public copy appears. Preserve existing owner/admin bulk
  authorization and non-PDF lifecycle behavior.
- **GREEN:** Resolve existing service/action disk ownership consistently;
  do not widen bulk permissions or turn `MediaFile::url` into a private URL.
- **VERIFY:** Focused media download, deletion, bulk, and PDF delivery tests
  plus PHPStan/Pint; update both sides of any changed wire contract.
- **Implementation:** Audit found the existing service/actions already use
  each record's `disk` for download path, ZIP export, destroy, bulk-delete, and
  expired-trash cleanup; trash/restore are record-only transitions and leave
  bytes in place. No production code or authorization policy changed. Added
  private-local-PDF integration tests for single and bulk download, trash then
  restore, destroy, bulk-delete, expired empty-trash, unexpired retention,
  bulk-trash/restore, and the existing role-based restore rule (both content
  roles may restore; update remains owner-or-admin and delete remains
  admin_it-only).
- **Local verification:** Focused
  `MediaFileDownloadTest|MediaFileBulkAuthorizationTest|MediaFileDeleteProtectionTest`:
  **39 passed / 138 assertions**. Full backend suite: **1145 passed, 0 failed,
  1 skipped**. PHPStan on `MediaFileService` and `MediaTrashAction` passed with
  `--memory-limit=1G`; Pint passed. Independent review found no findings.
- **COMMIT:** `feat(pdf): preserve private media lifecycle`.

- [ ] **Phase 4 gate:** All supported new writes and transitions retain the
  private-PDF invariant; non-PDF admin/file behavior and wire contracts pass.
  Keep the entire feature branch out of production until Section 6 passes.

### Phase 5: Legacy File Protection and Controlled Rehearsal

#### Ticket-13: An operator can inventory and migrate legacy PDFs idempotently

- **Blocked by:** Tickets 04–05 and 11–12B. **Size:** M; split inventory and
  move only if each split remains independently demonstrable on an isolated
  fixture tree. **Seam:** Dry-run and apply command in a test environment,
  followed by historic direct/proxy access assertions.
- **Files:** New migration command under `backend/app/Console/Commands/`, a
  small inventory/journal service under `backend/app/Support/Media/`, and a
  focused feature test under `backend/tests/Feature/`; split the misleading-
  extension proxy seam into a separately verifiable T13A slice so neither
  implementation slice exceeds five files.
- **RED:** Inventory extension, stored MIME, and verified bytes across every
  web-served root; include unindexed PDFs, misleading extensions, aliases,
  duplicates, collisions, and imported media. A published old URL must stay
  readable after safe relocation; a draft-only URL must deny. Simulate crash
  after copy but before DB update and rerun without data loss. A PDF in an
  unexpected root cannot silently pass the inventory or become readable via
  an untested proxy root.
- **Misleading-extension gate:** For a verified private PDF whose path does not
  end in `.pdf`, prove both the successful proxy read is `private, no-store`
  **and** an upstream 403/404 becomes a bodyless, no-store proxy 404 after its
  last published reference is removed. Do not infer PDF identity from an error
  body or change ordinary non-PDF error handling. If the distinction cannot
  be implemented safely, block release for that path instead of exposing it.
- **T13A — Proxy classification for a verified PDF hint (4 files):** The
  attachment helper marks only a locally allowlisted PDF whose path lacks the
  `.pdf` suffix with one `pdf=1` query hint. The proxy validates and consumes
  this non-authorizing hint without forwarding it upstream, then applies the
  existing protected-PDF no-store, Range, content-type, and bodyless-denial
  behavior. Preview proofs stay the exact four-key contract; non-PDF and
  external URLs stay unchanged. Tests cover successful reads, bodyless denial
  after revocation, malformed hints, and ordinary non-PDF errors.
- **T13A verification (2026-09-24):** Route/helper focus passed (**48 + 57
  tests**); full frontend suite passed (**89 files / 762 tests**), plus
  typecheck, lint, client-boundary, and `git diff --check`. Reviewer pass found
  no security findings; tester confirmed the hint is stripped upstream and
  permission remains backend-authoritative. **Security sign-off is provisional:
  the automated Jev verifier was unavailable (fail-open LLM judgment), so
  T13A stays open until a fail-closed verifier run is recorded.**
- **T13B — Local inventory and journaled migration (3 files):** Implement the
  dry-run-default command, migration/inventory service, and isolated feature
  test. Production host invocation remains separately operator-authorized and
  blocked until T00 evidence is reviewed; no host inventory is performed in
  this ticket session.
- **T13B implementation (2026-09-24):** `media:migrate-legacy-pdfs` defaults to
  a read-only dry run; `--apply` additionally requires `--deny-gate-verified`
  and `--operator-approved`. Inventory scans the configured public disk root
  plus every supplied web root/alias, classifies each candidate by verified
  `%PDF-` magic, extension, and stored MIME, records SHA-256/size/duplicates,
  and fails closed on blockers (symlink escape, symlink directory, unreadable
  candidate, overlapping roots, indexed source missing). Apply journals each
  item inside the private root, copies with an exclusive create, re-verifies
  hash+size, updates the inventoried `MediaFile` under a row lock, removes the
  verified public copies last, and quarantines unindexed/unroutable/unverified
  items under `quarantine/legacy-pdfs/`. A collision at the private destination
  is refused before any journal write, leaving both copies untouched. Reruns
  resume from the journal or an identical private copy; public bytes are never
  restored as rollback.
- **T13B verification:** `PdfMigrationCommandTest` **7 passed / 70 assertions**
  (dry-run no-write with alias/duplicate/unverified classification; apply with
  alias removal, stable logical URL read, idempotent rerun; private quarantine
  plus denied old root; destination-collision refusal; resume after
  copy-before-database-update; symlink escape veto; symlinked journal refusal).
  Full backend suite **1152 passed, 0 failed, 1 skipped**; PHPStan and Pint
  clean. Two early full-suite flake failures (one test each, in shared
  fake-disk suites) did not reproduce and remain a CI watch item.
- **Deliberate fail-closed choice:** any blocker vetoes the whole apply rather
  than skipping individual items, so one stray symlink or missing indexed file
  cannot be silently passed during a destructive migration; the operator
  reconciles blockers and reruns. Reviewer suggested per-item skip as an
  alternative; not adopted here.
- **Reviewer follow-ups (non-blocking):** redact absolute host paths if the
  report is shared beyond the operator; consider streaming instead of buffering
  very large remote bodies (unchanged importer behavior); production-scale
  `MediaFile` scan now uses `chunkById`.
- **GREEN:** Dry-run with no file writes; then journal each file, verify
  checksum/metadata on the private copy, change disk record where indexed,
  remove every public copy, and quarantine unresolved files privately. Repeat
  apply safely after interruption; never restore public PDF files as rollback.
  For a verified legacy root outside `attachments|media`, assign this ticket
  ownership of the exact necessary direct/proxy allowlist addition and a
  hostile-path test; if this exceeds the five-file limit, split it into a
  separately verifiable T13 follow-up. Until that test passes, deny the root;
  rerun T03's proxy authorization, Range, and non-PDF regression tests for
  any newly allowed root.
- **VERIFY:** Focused migration/HTTP tests with independent real temporary
  directories; assert zero public PDF bytes after a successful rehearsal and
  no symlink/alias escape. Before any feature deployment, a separately
  authorized operator runs T13's `--dry-run` **only after reviewing T00 host
  evidence**, from an isolated tool artifact
  with read-only access to the actual production file roots and database;
  reconcile its report and aliases without installing the PDF routes/uploads
  or moving bytes. Redact tokens and signed-preview parameters from its
  report. Fixture data cannot replace this production inventory.
  This test does **not** prove host-level denial.
- **COMMIT:** `feat(pdf): journal safe legacy relocation`.

#### Ticket-14: A rehearsal proves denial and non-PDF restoration on each host

- **Blocked by:** Tickets 00 and 13; explicit operator approval for the
  controlled rehearsal. **Size:** M. **Seam:** Actual cPanel layouts with
  existing physical files before migration, then missing-file Laravel routing.
- **Files:** `ops/CPANEL_DEPLOYMENT.md`, a focused runbook under `ops/`, and
  the Ticket-00 rehearsal harness/test. Only this ticket may propose a
  deployable host-rule change after per-layout proof and operator approval;
  do not change the sealed Updater.
- **RED:** On both layouts, document that Laravel-only maintenance still
  exposes a physical PDF; capture non-PDF direct/proxy baseline status, MIME,
  Range headers, and byte digest. Probe a failed move *after* a proven deny;
  restoring public service at this point must fail the rehearsal. A release
  preflight with an unreconciled inventory, missing deny or routing proof on
  either layout, absent operator authorization, residual public PDF bytes,
  unknown paths, or an untested proxy root must refuse production activation
  without lifting the guard.
- **GREEN:** With PDF writes frozen, install and externally verify a host
  storage-wide deny (normal PDF, atypical extension, aliases, non-PDF). Only
  after fresh direct/proxy GET/HEAD/Range prove no PDF bytes, apply Ticket-13
  to fixtures. Verify no public copies, remove the deny, and immediately
  check published/private/preview/expired-preview PDF reads and non-PDF
  baseline behavior on both URLs. If any check fails, re-enable the deny and
  keep the release in maintenance until safe restoration. Rehearse the
  no-early-deploy preflight with denied and complete evidence sets; keep host
  rules as rehearsal fixtures until a separately approved production cutover.
- **VERIFY:** Save redacted per-layout evidence: fixture identifier and hash,
  time, URL class, method, status, content type, content length/range, body
  digest or denial, cache/CDN setting, guard state, journal reconciliation,
  and before/after non-PDF comparison. Never save signed preview secrets in
  artifacts. Record a failed-cutover injection, prove the release can be
  deployed behind the active guard before T13 moves fixtures, and rehearse
  recovery without exposing old public PDF bytes.
- **COMMIT:** `docs(pdf): record host cutover rehearsal contract` (only the
  reusable harness/runbook; do not commit host secrets or production logs).
- **Local slice delivered (2026-09-24):** The host rehearsal itself remains
  blocked by T00 evidence and a separate operator approval, so only the
  reusable, locally verifiable parts landed: a fail-closed release gate
  (`backend/app/Support/Media/PdfCutoverPreflight.php` plus the
  `media:pdf-cutover-preflight --manifest=` command) and the rehearsal
  contract (`ops/PDF_CUTOVER_REHEARSAL.md`, linked from `ops/README.md` and
  `ops/CPANEL_DEPLOYMENT.md` §3.12).
- **Gate behaviour:** The gate refuses activation unless the redacted evidence
  manifest proves, for both `split-domain` and `public_html-all-in`: operator
  authorization, a non-blank capture timestamp, reconciled inventory with no
  unresolved paths and known required proxy roots, deny proof covering normal /
  atypical-extension / alias PDF classes, proxy deny proof, routing proof that
  actually reaches Laravel, restored non-PDF baseline, zero residual public PDF
  bytes, no unknown paths, no duplicate layout entries, and every required proxy
  root exercised. There is no warn-only path; missing or invalid manifests
  refuse. The gate never contacts a host and never installs a host rule.
- **Local verification:** `PdfCutoverPreflightTest` **20 passed / 32
  assertions**; full backend suite **1172 passed, 0 failed, 1 skipped**;
  PHPStan and Pint clean on the new files. Reviewer found no blockers; its
  follow-ups (static `layout_failed` reason, duplicate-layout refusal, explicit
  tests per refusal branch, timestamp presence) were implemented, and evidence
  freshness is documented as an operator control the gate cannot verify.
- **Still blocked (operator-owned):** the actual host rehearsal, the per-layout
  deny/routing proof capture, the failed-move injection, the Ticket-13 fixture
  apply, and any production cutover. Do not install a storage-wide deny from the
  repository docs; host rules stay rehearsal fixtures until a separately
  approved production cutover, and the sealed Updater is untouched.

#### Ticket-15: A reader can navigate on all surfaces after secure cutover

- **Blocked by:** Tickets 08–10 and 14. **Size:** S/M, acceptance-focused.
  **Seam:** Published, signed preview, editor, and Media Library workflows in
  a real browser plus direct/proxy HTTP probes on a controlled host.
- **Files:** Browser E2E specs/fixtures, relevant existing contract tests, and
  `docs/ARCHITECTURE.md` **only if** new directories/modules/public seams were
  added by earlier tickets; avoid unrelated rewrites.
- **RED:** Add any missing cross-surface AC-001–022 regression first using a
  multi-page variable-size fixture and an expired preview. An unpublished old
  PDF must never yield bytes; a non-PDF asset retains its old behavior after
  rehearsal. Include failure recovery, keyboard/touch boundaries, two
  independent viewers, editing state, and download behavior. If all these
  assertions already pass from earlier slices, this ticket is a verification
  gate only; do not manufacture a failure or add unnecessary production code.
- **GREEN:** Address only observable missing behavior at its owning seam;
  do not insert a new abstraction or relax the access contract to pass E2E.
- **VERIFY:** Run browser acceptance on desktop/mobile with authenticated
  editor/Media Library sessions, then the full floor-guard suite below.
- **COMMIT:** `test(pdf): verify protected four-surface reading`.
- **Implementation (2026-09-24):** Added one cross-surface acceptance spec
  (`frontend/src/components/public/pdf-four-surface-acceptance.test.tsx`) with a
  shared three-page variable-size fixture (600×800, 900×600, 600×3200) and one
  denied-preview case. No production code changed, so this ticket is the
  verification gate the plan allows. Operator decision: Vitest cross-surface
  acceptance rather than a new Playwright dependency (repo has no E2E runner;
  adding one would change the lockfile and CI, and prior tickets recorded manual
  browser evidence instead).
- **Covered by the new spec:** published viewer navigation with boundary
  honesty and a canvas size change proving the variable-size fixture is real;
  signed preview forwarding the exact four-key proof through the same viewer;
  denied/failed preview never yielding a canvas while keeping the page and the
  proof-scoped download link usable; editor chip opening the same viewer with
  `onChange` never called on open or close; Media Library detail rendering the
  same viewer with metadata intact and the credentialed download transport; two
  independent viewers navigating separately; non-PDF blocks keeping their proxy
  URL, card presentation, image preview, and no pdf.js call; and the published
  download affordance.
- **Coverage split (unchanged owners):** real-browser geometry stays with the
  recorded T07–T10 manual checks; touch reveal, in-flight lock, and page-failure
  retention stay pinned by `lib/attachment.test.ts`; draft-only/unpublished byte
  denial, expired and tampered preview proof, revocation, and non-PDF HTTP
  baselines stay with the backend/proxy suites (T03–T05, T08, T13–T14). This
  spec is jsdom-based and cannot replace the operator host rehearsal.
- **Local verification:** new spec **8 passed**; full frontend suite **90 files
  / 770 tests**; `npm run typecheck`, `npm run lint`, `npm run
  check:client-boundary`, and `git diff --check` all pass. Reviewer found no
  blockers (fixture-size assertion and the over-claiming test name were fixed);
  tester confirmed 8/8 and listed the owners above.

- [ ] **Phase 5 gate:** Reconcile the complete inventory and rehearsal logs
  for both layouts. Production migration remains a **separate** explicitly
  authorized operation; plan completion does not run it.

## 5. Traceability Matrix

| PRD outcomes | Spec contract | Tickets | Demonstration |
| --- | --- | --- | --- |
| AC-013/019–021, FEAT-007 | REQ-001–004/007, SEC-001 | 01–04, 13–14 | Published/private/new/legacy reads and immediate revocation through both URLs |
| AC-022 | REQ-005/007 | 05, 08, 14 | Draft-only PDF A, not B; expired and tampered proof denied |
| AC-010/016–017 | REQ-005/006/008 | 05–06, 08–10, 15 | Signed preview and authenticated editor/detail viewers preserve authoring and picker behavior |
| AC-001–009/012/014–015 | REQ-009–011 | 07–10, 15 | Stable browser geometry, accessible navigation, error retention, two viewers |
| AC-011/018 | REQ-007/008/013–014 | 00, 03, 10, 14–15 | Non-PDF/external behavior after cutover; observed maintenance exception |
| AC-021 and existing file safety | REQ-002/012–014 | 11–12B, 13–14 | Idempotent move, zero public PDF copies, host denial before movement |

## 6. Rollback and Recovery

### 6.1 Production release preflight (fail closed)

Do not treat T01/T02 acceptance, a successful CI build, or approval of this
plan as permission to ship any PDF change. Keep the whole feature branch out
of production until the operator separately authorizes the cutover. Before
promotion, reconcile a read-only inventory of the **actual production** roots
and aliases (T13), verify T00/T14 rehearsal evidence of physical-file denial
and missing-file routing on both cPanel layouts, and prepare recoverable
backups outside all web roots.
An authorized production cutover then freezes PDF writes, proves external
GET/HEAD/Range denial while public PDFs are still physical, deploys the
authorization-capable release **behind that active guard**, runs T13's
journaled move, and confirms zero public PDF copies before the temporary
guard is removed. If deployment or migration fails, retain the guard and
write freeze rather than falling back to public files. Only after removal
may direct, proxy, scoped-preview, and non-PDF restoration checks declare
the release complete. An operator must approve host rehearsal, production
cutover, and production deployment separately; approval of one is not
approval of another.

| Negative preflight input | Required result |
| --- | --- |
| Inventory missing, stale, unmatched, or not reconciled with actual production roots and aliases | Refuse production promotion and migration; do not assert old PDFs are private. |
| No fresh external deny proof for a still-physical PDF or no missing-file routing proof on either layout | Refuse cutover before moving any PDF; keep production PDF changes undeployed. |
| Operator has not authorized the specific rehearsal, cutover, or deployment | Do not perform that operation or reuse an earlier approval. |
| Deny was proven but migration/journal rescan found a public PDF copy, an unknown path, or an untested proxy root | Retain the deny and write freeze; block activation and guard removal. |
| Post-guard PDF or non-PDF direct/proxy checks fail | Immediately restore the deny and keep release incomplete until safe restoration. |

The T14 rehearsal harness/runbook must exercise each missing-evidence case;
fixture-only success never marks the production inventory complete. No new
feature flag or partial PDF production rollout is part of this option.

### 6.2 Rollback and recovery

1. **Before any PDF moves:** If real-host storage-wide denial cannot be
   proven, abort without claiming privacy; no fixture or production file is
   moved. Existing public deployment is not represented as private.
2. **After proven denial:** Preserve the guard and the write freeze on any
   journal, checksum, route, or authorization failure. Restore from backups
   stored outside all web roots and resume the private-only journal; never
   roll back to a release that serves PDF bytes from the public disk.
3. **After guard removal:** If post-removal PDF or non-PDF direct/proxy checks
   fail, re-enable the guard immediately. Non-PDF availability may remain
   interrupted until correction and repeated verification. Do not declare
   cutover or release complete until original non-PDF access is restored.
4. **Previously cached bytes:** Invalidate controllable CDN responses;
   document that previously downloaded reader copies cannot be recalled.
   No operator runs production cutover without separate explicit approval.

## 7. Final Floor-Guard and Handoff

- [ ] Focused RED evidence exists before each GREEN change; no passing tests
  claimed from a document-only plan.
- [ ] `cd backend && composer test` (preflight clears cache; do not run during
  active dev requests), `./vendor/bin/phpstan analyse`, `./vendor/bin/pint --test`.
- [ ] `cd frontend && npm run test`, `npm run typecheck`, `npm run lint`,
  `npm run check:client-boundary`, `npm run build:validation`, and the relevant
  ISR/budget/secret gates in `CONSTRAINTS.md`.
- [ ] No skipped tests, removed assertions, suppressions, contract drift, or
  unexplained build-budget growth; backend/frontend coverage meets floors.
- [ ] Real browser and both host layouts supply independently reviewable
  evidence; mocked web-server or jsdom geometry alone cannot pass.
- [ ] Section 6.1 preflight rejects missing production inventory, layout
  proof, operator approval, residual public copies, and failed restoration;
  no T01–T15 production deployment or activation occurred early.
- [x] PRD target-spec and spec target-plan links are corrected by their
  owning authoring phases; glossary integration and approvals are recorded.
- [x] Audit **PRD ↔ spec ↔ plan** in
  `docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23-v4.md`.
- [x] Explicit revised-plan approval and execution-risk clarification are
  recorded in the v3 clarification and v5 consistency audit. Any production
  migration remains behind its own operator confirmation.
