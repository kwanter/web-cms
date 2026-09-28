---
goal: Implement the PDF Viewer Toggle (per-document flag + per-block tri-state override) exactly per spec and clarify decisions DEC-1/DEC-2
version: 1.0
date_created: 2026-09-25
last_updated: 2026-09-25
status: Executed (Phases 1–4 complete; commits 59b3344e..0cf328dd + Ticket-009 live-browser verification)
upstream_spec: /spec/spec-feature-pdf-viewer-toggle.md
clarification_report: docs/audit/clarification-report-pdf-viewer-toggle-2026-09-25.md
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice", "expand-contract"]
---

# Implementation Plan: PDF Viewer Toggle

## 1. Architectural Strategy & Task Graph

Strategy: **Expand–Contract**. Phase 1 makes the change easy with two
behavior-neutral slices (presentation resolver with default parity; insert
marker retirement). Phase 2 wires the document flag end-to-end (admin API →
public/preview payloads → published rendering → editor toggle). Phase 3 adds
authoring granularity (per-block override UI) and unlocks legacy content
(backfill, DEC-1). Phase 4 is the browser-level proof and Floor-Guard gate.
Horizontal layer-slicing is deliberately avoided: every phase ends at a
user-observable or contract-observable seam.

```mermaid
graph TD
    T1["T1: resolver + upgrade options (parity)"] --> T2["T2: column + admin wire"]
    T1 --> T6["T6: marker retirement + node tri-state"]
    T2 --> T3["T3: public + preview wire"]
    T3 --> T4["T4: published rendering end-to-end"]
    T6 --> T4
    T2 --> T5["T5: editor document toggle"]
    T6 --> T7["T7: block override UI"]
    T1 --> T8["T8: backfill migration (DEC-1)"]
    T4 --> T9["T9: browser E2E + Floor-Guard"]
    T5 --> T9
    T7 --> T9
    T8 --> T9
```

## 2. Requirements & Constraints

- **REQ-001** (Spec §3.1): `posts.pdf_viewer_enabled` boolean, default `true`,
  not null; one column covers posts and pages → Ticket-002.
- **REQ-002**: admin store/update accept, persist, and return the flag in
  single and list shapes; no new role middleware → Ticket-002, Ticket-005.
- **REQ-003**: public + preview payloads expose `pdfViewerEnabled`; wire
  contracts move on both sides in the same change → Ticket-003.
- **SEC-001**: toggle/override never participate in byte authorization;
  download link identical in every branch → Ticket-004, Ticket-009 (negative
  assertions).
- **REQ-004**: resolution precedence `"0"` → card, `"1"` → viewer, absent →
  document flag; non-PDF blocks skip resolution → Ticket-001, Ticket-004.
- **REQ-005**: inserts carry no `data-pdf-embed`; TipTap node must not
  resurrect absence (`pdfEmbed` default `null`) → Ticket-006.
- **REQ-006** + **DEC-1**: idempotent backfill migration auto-runs at deploy;
  split into its own migration (two-migration split per clarify) → Ticket-008.
- **REQ-007**: card-only pages must not import pdf.js or request
  `/pdf.worker.min.js` → Ticket-004, Ticket-009.
- **REQ-008**: sidebar toggle panel for both post and page editors, wired into
  dirty/save flows → Ticket-005.
- **REQ-009**: tri-state block override UI writing only `data-pdf-embed` →
  Ticket-007.
- **CON-001** (Spec §3.4): one shared `posts` table; override lives in content
  markup — no new tables.
- **CON-002**: purifier already allowlists `data-pdf-embed`; if values are
  rewritten, stop and surface — do not work around silently.
- **CON-003**: failing contract test ⇒ API changed ⇒ BOTH sides move together
  in the same commit.

## 3. Risks & Assumptions (Extracted from Spec + Clarify Report)

- **ASSUMPTION-001 / DEC-1**: backfill runs as release migration, auto-executed
  by cPanel `migrate --force`; no manual ops gate. (Risk: **High** — production
  content mutation | Verified in Ticket-008.)
- **ASSUMPTION-002 / DEC-2**: presentation-only semantics; download link stays
  functional everywhere; authorization untouched. (Risk: **High** — product
  expectation | Verified in Ticket-004 and Ticket-009.)
- **ASSUMPTION-003**: unknown attribute values (`"true"`, `"2"`, `""`) resolve
  as inherit. (Risk: Medium | Verified in Ticket-001.)
- **ASSUMPTION-004**: backfill is a separate migration from the column DDL
  (MySQL implicit DDL commit). (Risk: Medium | Verified in Ticket-002,
  Ticket-008.)
- **ASSUMPTION-005**: save payloads omitting the flag leave the DB default
  (`true`) intact (`has()` guard, `sync_to_gallery` pattern). (Risk: Medium |
  Verified in Ticket-002.)
- **ASSUMPTION-006**: WordPress importer emits no `data-pdf-embed`; no importer
  change. (Risk: Low | Guardrail note — if implementation finds otherwise,
  STOP and surface; do not silently patch the gated importer.)
- **RISK-001**: contract tests pin posts shapes; every wire change must update
  backend + TS mirrors in one commit (CON-003). Touches Ticket-002/003/005.
- **RISK-002**: `CONTEXT.md` has uncommitted edits from another session —
  glossary additions are deferred to implementation end and must be
  coordinated first.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: Foundation (behavior-neutral, "make the change easy")

#### Ticket-001: Presentation resolver + upgrade options (default parity)
- **Target Seam:** `resolvePdfPresentation()` and
  `upgradeAttachmentBlocks(container, { pdfViewerEnabled })` in
  `frontend/src/lib/attachment.ts`
- **Upstream Ref:** Spec §3.2 REQ-004, §4.1 | AC-001/002/003/004/010
- **File Impact:** `frontend/src/lib/attachment.ts`,
  `frontend/src/lib/attachment.test.ts` (Size S)
- [ ] **Step 1 (RED):** In `attachment.test.ts`, add table-driven unit tests
  for `resolvePdfPresentation`: `"0"`→card, `"1"`→viewer, `null`→flag,
  `"true"`/`"2"`/`""`→inherit (ASSUMPTION-003). Add upgrade tests: PDF block +
  `pdfViewerEnabled:false` renders `.wp-attachment-card` with
  `.wp-attachment-download` href equal to the proxy URL the viewer branch
  would use; attribute `"1"` + flag off → viewer; default call (no options) →
  viewer parity; video/audio/document blocks unchanged in every branch;
  idempotency skip selectors intact.
- [ ] **Step 2 (GREEN):** Implement `resolvePdfPresentation` and the options
  parameter; in the `attachment.isPdf` branch, render the existing download
  card markup when resolution returns `"card"` (reuse the card path, keep
  viewer meta/size only on the viewer branch).
- [ ] **Step 3 (VERIFY):** `cd frontend && npx vitest run src/lib/attachment.test.ts && npm run typecheck && npm run lint`
- [ ] **Step 4 (COMMIT):** `feat(attachment): add pdf presentation resolver with document flag option`

#### Ticket-006: Insert marker retirement + TipTap tri-state node
- **Target Seam:** `attachmentHtml()` and `WpAttachmentNode.addAttributes().pdfEmbed`
- **Upstream Ref:** Spec §3.2 REQ-005, §9 (supersedes CON-002 marker role) |
  AC-008
- **File Impact:** `frontend/src/lib/attachment.ts`,
  `frontend/src/components/cms/wp-editor/wp-attachment-node.ts`,
  `frontend/src/lib/attachment.test.ts`,
  `frontend/src/components/cms/wp-editor/wp-attachment-node.test.ts` (Size M,
  HIGH RISK — stored-markup contract change)
- [ ] **Step 1 (RED):** Update the pin tests deliberately (reference Spec §3.2
  REQ-005 in the test comment; never skip/delete): `attachmentHtml` emits no
  `data-pdf-embed` for PDFs; a stored block without the attribute round-trips
  through a real TipTap editor and serializes without it; explicit `"0"` and
  `"1"` values round-trip verbatim.
- [ ] **Step 2 (GREEN):** Remove the stamp from `attachmentHtml()`; change
  `pdfEmbed` default from `"1"` to `null` (renderHTML already omits falsy).
- [ ] **Step 3 (VERIFY):** `cd frontend && npx vitest run src/lib/attachment.test.ts src/components/cms/wp-editor/wp-attachment-node.test.ts src/components/cms/wp-editor/wp-editor-state.test.ts && npm run typecheck && npm run lint`
- [ ] **Step 4 (COMMIT):** `refactor(editor): retire data-pdf-embed insert marker into tri-state override`

- [ ] **VERIFY PHASE 1:** `cd frontend && npm run test && npm run typecheck && npm run lint` —
  assert zero behavior change at defaults (all prior tests green unmodified
  except the deliberately updated pins).
- [ ] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation before proceeding to Phase 2.

### Phase 2: Document Toggle End-to-End

#### Ticket-002: Column + admin wire
- **Target Seam:** `POST/PATCH /api/v1/admin/posts` + admin index/show shapes
- **Upstream Ref:** Spec §3.1 REQ-001/002, CON-003 | ASSUMPTION-004/005
- **File Impact:** new migration `backend/database/migrations/2026_09_25_000001_add_pdf_viewer_enabled_to_posts_table.php` (column DDL only — no backfill here),
  `backend/app/Http/Requests/Api/V1/Admin/StorePostRequest.php`,
  `backend/app/Http/Requests/Api/V1/Admin/UpdatePostRequest.php`,
  `backend/app/Http/Controllers/Api/V1/Admin/PostController.php`,
  `backend/tests/Feature/Api/V1/Contract/AdminPostContractTest.php`,
  `backend/tests/Feature/Api/V1/Contract/AdminListEndpointsContractTest.php`
  (Size L — single subsystem)
- [ ] **Step 1 (RED):** Extend contract tests: stored post without the field
  defaults to `true`; store/update accept booleans and persist; single and
  list responses include `pdf_viewer_enabled`; non-boolean input fails
  validation.
- [ ] **Step 2 (GREEN):** Migration adds the column (`->default(true)`);
  requests mirror the `sync_to_gallery` `has()` prepare pattern; controller
  persists and returns the flag.
- [ ] **Step 3 (VERIFY):** `cd backend && php artisan test --filter='AdminPostContractTest|AdminListEndpointsContractTest' && ./vendor/bin/phpstan analyse && ./vendor/bin/pint --test`
- [ ] **Step 4 (COMMIT):** `feat(posts-admin): add pdf_viewer_enabled flag with validation and contract coverage`

#### Ticket-003: Public + preview wire
- **Target Seam:** `GET /api/v1/public/...` posts/pages + preview payloads
- **Upstream Ref:** Spec §3.1 REQ-003, §5 AC-006 | CON-003
- **File Impact:** `backend/app/Http/Controllers/Api/V1/Public/PostController.php`,
  `backend/app/Http/Controllers/Api/V1/Public/PageController.php`,
  preview payload shaping (`PreviewPostController`/`PreviewPageController`
  and any resources they use),
  `backend/tests/Feature/Api/V1/Contract/PublicPostContractTest.php`,
  `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php`,
  `frontend/src/lib/cms-types.ts` (Size L — single subsystem)
- [ ] **Step 1 (RED):** Extend public contract test + wire snapshot: post,
  page, and preview payloads expose `pdfViewerEnabled: boolean`; update the
  TS mirror type in the same commit.
- [ ] **Step 2 (GREEN):** Add the field to public and preview payload
  shaping (resource/controller as the code structures it).
- [ ] **Step 3 (VERIFY):** `cd backend && php artisan test --filter='PublicPostContractTest|PublicWireShapeSnapshotTest' && ./vendor/bin/phpstan analyse && ./vendor/bin/pint --test && cd ../frontend && npm run typecheck`
- [ ] **Step 4 (COMMIT):** `feat(posts-public): expose pdfViewerEnabled on public and preview payloads`

#### Ticket-004: Published rendering end-to-end
- **Target Seam:** `NewsDetailScreen` / `StaticPageScreen` upgrade calls +
  `mapPostDetailScreenData`
- **Upstream Ref:** Spec §3.2 REQ-004/007, SEC-001, §5 AC-001/002/006/010 |
  DEC-2, ASSUMPTION-002
- **File Impact:** `frontend/src/lib/cms-mappers.ts`,
  `frontend/src/components/public/news-detail-screen.tsx`,
  `frontend/src/components/public/static-page-screen.tsx`,
  `frontend/src/components/public/news-detail-screen.test.tsx` (extend or
  create) (Size M)
- [ ] **Step 1 (RED):** Component tests: a payload with
  `pdfViewerEnabled:false` renders PDF blocks as download cards (no
  `.wp-attachment-viewer`; download href present); `true` renders the viewer;
  the mapper carries the field through (preview reuses the same screen, so
  AC-006 parity is asserted via the same component test); non-PDF blocks
  unchanged.
- [ ] **Step 2 (GREEN):** Mapper passes `pdfViewerEnabled`; both screens call
  `upgradeAttachmentBlocks(el, { pdfViewerEnabled })`.
- [ ] **Step 3 (VERIFY):** `cd frontend && npx vitest run src/components/public && npm run typecheck && npm run lint`
- [ ] **Step 4 (COMMIT):** `feat(public): honor pdf viewer toggle in published and preview rendering`

#### Ticket-005: Editor document toggle
- **Target Seam:** `WpEditorDocument` + `DocumentSettings` sidebar + admin
  save payload
- **Upstream Ref:** Spec §3.3 REQ-008, §5 AC-008/009 | REQ-002 client side
- **File Impact:** `frontend/src/components/cms/wp-editor/wp-editor-types.ts`,
  `frontend/src/components/cms/wp-editor/sidebar/document-settings.tsx`,
  new `frontend/src/components/cms/wp-editor/sidebar/pdf-viewer-panel.tsx`,
  `frontend/src/components/cms/wp-editor/sidebar/pdf-viewer-panel.test.tsx`,
  `frontend/src/lib/cms-admin-types.ts`, admin posts save module under
  `frontend/src/lib/cms-admin-client/` (exact file as found) (Size L)
- [ ] **Step 1 (RED):** Panel tests: renders for BOTH post and page editors;
  toggling calls `onChange({ pdfViewerEnabled })`; dirty state triggers; save
  payload includes `pdf_viewer_enabled`.
- [ ] **Step 2 (GREEN):** Add `pdfViewerEnabled` to `WpEditorDocument`; build
  the toggle panel (English copy, e.g. "PDF viewer: render inline PDFs by
  default"); include the field in the admin save payload and TS mirror.
- [ ] **Step 3 (VERIFY):** `cd frontend && npx vitest run src/components/cms/wp-editor src/lib/cms-admin-client && npm run typecheck && npm run lint`
- [ ] **Step 4 (COMMIT):** `feat(editor): document-level pdf viewer toggle in sidebar settings`

- [ ] **VERIFY PHASE 2:** `cd backend && composer test && cd ../frontend && npm run test && npm run typecheck && npm run lint`
- [ ] **APPROVAL PHASE 2:** 🛑 Stop and wait for user confirmation before proceeding to Phase 3.

### Phase 3: Authoring Granularity + Legacy Unlock

#### Ticket-007: Per-block tri-state override UI
- **Target Seam:** `BlockSettings` PDF section + `WpBlockCanvasHandle.setPdfEmbedOverride(pos, value)`
- **Upstream Ref:** Spec §3.3 REQ-009, §4.1 | AC-003/004 authoring side
- **File Impact:** `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`,
  `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`,
  `frontend/src/components/cms/wp-editor/wp-editor-state.ts`,
  `frontend/src/components/cms/wp-editor/sidebar/block-settings.test.tsx`
  (Size M)
- [ ] **Step 1 (RED):** Tests: selecting a PDF attachment block shows the
  tri-state control (Inherit/Always viewer/Always card, absent attr displayed
  as Inherit); each choice writes `"1"`/`"0"`/removes the attribute via the
  canvas handle; non-PDF attachment blocks show no control; other block
  attributes untouched.
- [ ] **Step 2 (GREEN):** Implement `setPdfEmbedOverride` on the canvas
  handle and the section UI in `block-settings.tsx`.
- [ ] **Step 3 (VERIFY):** `cd frontend && npx vitest run src/components/cms/wp-editor && npm run typecheck && npm run lint`
- [ ] **Step 4 (COMMIT):** `feat(editor): tri-state pdf embed override in block settings`

#### Ticket-008: Backfill migration (DEC-1)
- **Target Seam:** Migration
  `backend/database/migrations/2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers.php`
- **Upstream Ref:** Spec §3.2 REQ-006, §1.2 DEC-1 | AC-005
- **File Impact:** the migration + `backend/tests/Feature/PdfEmbedBackfillMigrationTest.php`
  (Size S, HIGH RISK — production content mutation, auto-runs at deploy)
- [ ] **Step 1 (RED):** Migration test on seeded fixtures: removes
  ` data-pdf-embed="1"` ONLY inside `div.wp-attachment` start tags across
  both post types; preserves `"0"` values, link text, and non-attachment
  markup byte-identically; second run is a no-op (idempotent); hostile
  fixtures (marker string inside anchor text) untouched.
- [ ] **Step 2 (GREEN):** Implement the chunked update with exact-match
  strategy bounded to attachment start tags.
- [ ] **Step 3 (VERIFY):** `cd backend && php artisan test --filter=PdfEmbedBackfillMigrationTest && composer test && ./vendor/bin/phpstan analyse && ./vendor/bin/pint --test`
- [ ] **Step 4 (COMMIT):** `feat(migrations): strip redundant pdf embed markers to activate document toggle (DEC-1)`

- [ ] **VERIFY PHASE 3:** `cd backend && composer test && cd ../frontend && npm run test && npm run typecheck && npm run lint`
- [ ] **APPROVAL PHASE 3:** 🛑 Stop and wait for user confirmation before proceeding to Phase 4.

### Phase 4: Browser Proof + Final Gate

#### Ticket-009: Browser E2E + Floor-Guard gate
- **Target Seam:** Real-browser published/preview surfaces (repo CDP harness
  precedent: `frontend/.playwright/*.mjs`)
- **Upstream Ref:** Spec §6.1 browser E2E row, §8 guardrails | AC-001/002/003/004/006/007
- **File Impact:** new `frontend/.playwright/pdf-toggle-browser.mjs` harness
  script (+ fixture content via admin API) (Size M)
- [ ] **Step 1 (RED):** Harness asserts on a flagged-off published post: zero
  requests to `/pdf.worker.min.js` and no pdfjs chunk; download link fetch
  succeeds; on a mixed-override post exactly one viewer renders among card
  siblings; preview URL matches published presentation (DEC-2/AC-006).
- [ ] **Step 2 (GREEN):** Fix any surfaced regression; adjust nothing beyond
  spec scope.
- [ ] **Step 3 (VERIFY):** Full gate — `cd backend && composer test && ./vendor/bin/phpstan analyse && ./vendor/bin/pint --test && cd ../frontend && npm run test && npm run typecheck && npm run lint && npm run build:validation` (never run backend preflight while a dev server is mid-request).
- [ ] **Step 4 (COMMIT):** `test(e2e): pdf viewer toggle browser verification and floor-guard gate`

- [ ] **VERIFY PHASE 4:** Full Floor-Guard gate below.
- [ ] **APPROVAL PHASE 4:** 🛑 Final acceptance stop.

## 5. Rollback / Recovery Plan

- **RBCK-001:** Every ticket lands as one atomic commit; `git revert <sha>`
  restores the prior behavior independently (Ticket-001/006 reverts restore
  the marker stamp and node default).
- **RBCK-002:** Column migration `down()` drops `pdf_viewer_enabled` safely —
  no data loss (absence reverts to the `true` default semantics).
- **RBCK-003:** The backfill is cosmetic and NOT auto-reversible: rollback is
  either accepting the stripped markers (published behavior identical either
  way) or a manual restore SQL re-adding ` data-pdf-embed="1"` to PDF
  attachment divs missing the attribute. Document any manual restore in the
  release notes.
- **RBCK-004:** If a deploy fails mid-migration, the two-migration split
  (ASSUMPTION-004) leaves the column present with default `true` and markers
  intact — a safe, functioning state; re-run completes the backfill.
- **RBCK-005:** Never run `composer test`/preflight while a dev server is
  mid-request (repo quirk: preflight deletes `bootstrap/cache/*.php`).

## 6. Final Floor-Guard Gate

- [ ] All backend unit/feature/contract tests pass with 0 failures
      (`composer test`).
- [ ] All frontend tests pass (`npm run test`); typecheck and lint clean.
- [ ] `npm run build:validation` succeeds (CI-equivalent gate).
- [ ] Zero suppressions introduced (`@ts-ignore`, `eslint-disable`,
  `# noqa`); zero skipped or deleted tests — the retired CON-002 pins are
  UPDATED with spec references, never removed.
- [ ] Wire contracts moved on BOTH sides in the same commits (CON-003);
  OpenAPI docs-only spec updated if it pins posts shapes.
- [ ] Negative authorization assertions present (SEC-001): no test or code
  path consults the flag/attribute for byte access.
- [ ] CONTEXT.md glossary additions (PDF Viewer Toggle, PDF Embed Override)
  coordinated with the session holding uncommitted CONTEXT.md edits.
