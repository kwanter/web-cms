---
title: PDF Viewer Toggle (Per-Document Flag and Per-Block Override)
version: 1.0
date_created: 2026-09-25
last_updated: 2026-09-25
status: Draft
upstream_brief: User request 2026-09-25 (fast-track; PRD bypassed, assumptions tagged)
target_plan: /plan/plan-feature-pdf-viewer-toggle.md
relevant_adrs: docs/adr/0006-pdf-attachment-same-origin-proxy.md, docs/adr/0009-private-pdf-delivery-cutover.md
supersedes_contract: spec-feature-editor-attachment-embed.md CON-002 (data-pdf-embed marker role)
---

# Technical Specification: PDF Viewer Toggle

## 1. Purpose and Scope

Give content authors control over whether published PDF attachment blocks render
through the inline pdf.js viewer or degrade to a download card, at two grains:

1. **Document level** — a boolean `pdf_viewer_enabled` flag on every post and
   page (shared `posts` table), editable from the wp-editor sidebar by both
   admin tiers (`admin_it` and `admin_staff`).
2. **Block level** — a tri-state per-block override, persisted in the existing
   `data-pdf-embed` attribute of `div.wp-attachment` blocks, editable from the
   editor's block settings panel for PDF attachment blocks.

Default state is **enabled everywhere**: existing content keeps today's
behavior (inline viewer) with zero migration required to stay correct. The
toggle is a presentation switch only; PDF byte delivery and its authorization
follow ADR-0009 unchanged.

Current state verified in code: `upgradeAttachmentBlocks()` renders a pdf.js
viewer for every PDF block unconditionally (`frontend/src/lib/attachment.ts`);
the renderer never reads `data-pdf-embed`; the TipTap node `WpAttachmentNode`
round-trips the attribute with default `"1"`; `attachmentHtml()` stamps
`data-pdf-embed="1"` on every inserted PDF; HTMLPurifier already allowlists
`data-pdf-embed` on `div`; public rendering is invoked from
`news-detail-screen.tsx` and `static-page-screen.tsx` only.

### 1.1 Out of Scope

- Any change to PDF byte authorization, storage location, proxy behavior, or
  cache policy (ADR-0009 territory). Hiding the viewer does not hide bytes.
- Media Library `FilePreview` dialog rendering; the editor canvas preview chip
  (an authoring aid, remains available regardless of both toggles); external
  PDF link behavior outside `div.wp-attachment` blocks.
- Non-PDF attachment blocks (documents, video, audio): their rendering never
  consults the flag or the attribute.
- A global site-wide setting (Filament `SiteSettings`); RSS feed presentation.
- Role-gating the toggles: any authenticated admin may use them, matching
  existing route policy for post/page editing.

### 1.2 Open Questions and Assumptions

- **DECISION:** Both grains are implemented (document flag + block override).
  User selected the combined option when offered document-only, block-only,
  and combined.
- > [!WARNING] ASSUMPTION (load-bearing): the attribute becomes tri-state and
  > stops being a marker. `attachmentHtml()` no longer stamps
  > `data-pdf-embed="1"` on insert; `WpAttachmentNode.pdfEmbed` default changes
  > from `"1"` to `null` so absence survives editor round-trips. A one-time
  > idempotent backfill strips redundant ` data-pdf-embed="1"` from persisted
  > `posts.content`. This is safe today because the published renderer ignores
  > the attribute; without the backfill, legacy stamped blocks would override
  > the document flag forever and the toggle would not work on old content.
  > The pinned contract "emits data-pdf-embed only for PDFs" (CON-002,
  > `attachment.test.ts`) is deliberately updated, not skipped.
- **ASSUMPTION:** Disabling the viewer means "render the standard download
  card" (reuse the `.wp-attachment-card` branch); the download link stays
  functional and targets the same URL as before. The expectation "a reader can
  still get the file" is preserved in every branch.
- **ASSUMPTION:** The flag flows through the signed draft-preview payloads too,
  so a previewed draft renders exactly as it will publish.
- **ASSUMPTION:** The WordPress importer and any server-side content producer
  that emits PDF attachment blocks follows the same no-stamp rule going
  forward; their existing output is covered by the backfill.

## 2. Definitions and Domain Model (Aligned with `CONTEXT.md`)

- **PDF Viewer**: The inline pdf.js rendering a published PDF attachment block
  receives today (paginated canvas, Previous/Next, download link).
  _Avoid_: lightbox, embed player.
- **PDF Viewer Toggle**: The document-level boolean (`pdf_viewer_enabled`)
  governing the default presentation of every PDF attachment block in that
  post or page. _Avoid_: global switch, master flag.
- **PDF Embed Override**: The per-block tri-state stored in `data-pdf-embed`:
  absent = inherit the document Toggle, `"1"` = always viewer, `"0"` = always
  download card. _Avoid_: embed flag (the old marker meaning), per-file switch.
- **Download Card**: The existing non-viewer presentation
  (`.wp-attachment-card` / `.wp-attachment-download` link).
- **Editor Block**, **Attachment-Eligible File**: existing CONTEXT.md terms,
  unchanged. `CONTEXT.md` should gain PDF Viewer, PDF Viewer Toggle, and PDF
  Embed Override under its Editor section during implementation (that file has
  uncommitted edits from another session; do not edit it from this spec).
- Relevant ADRs: ADR-0006 (same-origin proxy rationale), ADR-0009 (private
  delivery; byte authorization is explicitly untouched by this spec). No new
  ADR: the tri-state change is reversible and its rationale lives in §9.

## 3. Requirements, Constraints, and Guidelines

### 3.1 Data and API

- **REQ-001:** Add `posts.pdf_viewer_enabled` (`boolean`, default `true`, not
  null) via migration. Because posts and pages share the table, one column
  covers both content types. The default preserves current behavior for every
  existing row without any flag backfill.
- **REQ-002:** Admin store/update endpoints accept `pdf_viewer_enabled` as a
  boolean (mirroring the `sync_to_gallery` prepare pattern in
  `StorePostRequest`/`UpdatePostRequest`), persist it, and return it in admin
  post payloads (single and list shapes). No new role middleware.
- **REQ-003:** Public post and page payloads (including signed draft-preview
  payloads) expose `pdfViewerEnabled`. Wire shapes are pinned by contract
  tests; both sides update together (`cms-types.ts`, `cms-admin-types.ts`,
  OpenAPI docs-only spec where it pins these shapes).
- **SEC-001:** The Toggle and the Override are presentation-only. They must not
  participate in, weaken, or gate PDF byte authorization (ADR-0009 rules:
  published-reference or signed-preview grants decide). The download link in
  every presentation branch targets the same resolved URL as today.

### 3.2 Presentation resolution (the core contract)

- **REQ-004:** For each published PDF attachment block, presentation is
  resolved once, determinatively:
  1. attribute `data-pdf-embed="0"` → Download Card;
  2. attribute `data-pdf-embed="1"` → PDF Viewer;
  3. attribute absent → `pdfViewerEnabled` decides (`true` → Viewer,
     `false` → Download Card).
  The Download Card branch keeps a working download link; the Viewer branch is
  today's `wp-attachment-viewer` upgrade unchanged. Non-PDF blocks skip this
  resolution entirely.
- **REQ-005:** Stored-markup contract change (supersedes CON-002's marker
  role): new PDF inserts carry no `data-pdf-embed`; the TipTap node must not
  resurrect the attribute when absent (`pdfEmbed` default `null`); any
  server-side producer of attachment blocks follows the same rule. The
  renderer resolves presentation from the attribute + flag, never from
  extension sniffing beyond the existing `isPdf` logic.
- **REQ-006:** A one-time, idempotent backfill removes occurrences of
  ` data-pdf-embed="1"` inside `div.wp-attachment` start tags in
  `posts.content` (all rows, both post types), chunked, with a dry-run count
  and tests for hostile content (the literal string inside link text, `"0"`
  values preserved, non-attachment divs untouched). Legacy `"0"` overrides are
  preserved verbatim.
- **REQ-007:** Published pages whose effective presentation is Download Card
  for all PDF blocks must not import pdf.js or request
  `/pdf.worker.min.js` (the lazy-import boundary already exists in
  `renderPdfViewers`; the upgrade path must simply not create viewer
  placeholders).

### 3.3 Editor experience

- **REQ-008:** The wp-editor sidebar (DocumentSettings) gains a small toggle
  panel for both post and page editors, bound to `WpEditorDocument`
  (`pdfViewerEnabled`), participating in existing dirty-state and save flows.
  The panel heading is "PDF Viewer" and the toggle label is
  "Render lampiran PDF secara inline".
- **REQ-009:** When the selected Editor Block is a PDF attachment block, the
  block settings panel offers the tri-state PDF Embed Override (Inherit /
  Always viewer / Always card), writing the attribute through the existing
  canvas-handle pattern. The control shows the effective stored value (absent
  displayed as Inherit) and touches no other block attribute.

### 3.4 Constraints

- **CON-001:** One shared `posts` table; no new table, no per-block rows — the
  override lives in the persisted content markup, as today.
- **CON-002:** HTMLPurifier already allowlists `data-pdf-embed` on `div`
  (`backend/config/purifier.php`); no purifier config change is expected. If
  implementation finds values being rewritten, stop and surface it.
- **CON-003:** Contract tests pin posts shapes on both ends
  (`AdminPostContractTest`, `AdminListEndpointsContractTest`,
  `PublicPostContractTest`, `PublicWireShapeSnapshotTest`); a failing contract
  test means the API changed and BOTH sides must move together.

## 4. Interfaces and Data Contracts

### 4.1 API and service contracts

```typescript
// Wire addition — public payload (cms-types.ts) and admin payload
// (cms-admin-types.ts), request and response:
pdfViewerEnabled: boolean;

// Editor document model (wp-editor-types.ts):
// WpEditorDocument gains: pdfViewerEnabled: boolean;

// Stored attribute domain (attachment.ts):
// absent → inherit document flag; "1" → force viewer; "0" → force card.

// Presentation resolver — the single decision point, unit-tested directly:
export type PdfPresentation = "viewer" | "card";
export function resolvePdfPresentation(
  attr: string | null, // block.getAttribute("data-pdf-embed")
  pdfViewerEnabled: boolean, // document Toggle
): PdfPresentation;
// attr === "0" → "card"; attr === "1" → "viewer"; otherwise pdfViewerEnabled ? "viewer" : "card"

// Upgrade entry points gain the document flag (callers: news-detail-screen,
// static-page-screen):
export function upgradeAttachmentBlocks(
  container: HTMLElement,
  options?: { pdfViewerEnabled?: boolean }, // default true
): void;

// Block-settings canvas handle (wp-block-canvas) gains, name indicative:
setPdfEmbedOverride(pos: number, value: "inherit" | "viewer" | "card"): void;
// "inherit" removes the attribute; "viewer" sets "1"; "card" sets "0".
```

Stored markup examples:

```html
<!-- New insert under a viewer-enabled document (no marker, renders viewer): -->
<div class="wp-attachment" data-file-name="sop.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>
<!-- Same document with the Toggle off: renders as download card, link unchanged -->
<!-- Force one block to the viewer while the Toggle is off: -->
<div class="wp-attachment" data-pdf-embed="1" data-file-name="sop.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>
<!-- Force one block to a card while the Toggle is on: -->
<div class="wp-attachment" data-pdf-embed="0" data-file-name="sop.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>
```

### 4.2 Data storage schema

```sql
-- Laravel migration on the shared posts table (SQLite local/tests, MySQL prod):
ALTER TABLE posts ADD COLUMN pdf_viewer_enabled BOOLEAN NOT NULL DEFAULT 1;
```

No other schema change. The per-block override persists inside
`posts.content` as the `data-pdf-embed` attribute (already purifier-allowed).
The backfill (REQ-006) mutates `posts.content` only by deleting the exact
redundant marker substring; it writes nothing else.

## 5. Acceptance Criteria and Testable Behaviors

- **AC-001:** Given a fresh post with no explicit flag, When published with a
  PDF attachment block, Then the block renders the inline viewer (default
  parity with today).
- **AC-002:** Given a post with `pdfViewerEnabled = false` and a PDF block
  without an override, When published, Then the block renders the download
  card, the download link resolves to the same URL the viewer branch would
  use, and no pdf.js module or worker script is requested by the page.
- **AC-003:** Given the Toggle off and one block overridden to `"1"`, When
  published, Then exactly that block renders the viewer and sibling
  non-overridden PDF blocks render cards.
- **AC-004:** Given the Toggle on and one block overridden to `"0"`, When
  published, Then exactly that block renders the download card with a working
  download link and siblings render viewers.
- **AC-005:** Given legacy content stamped `data-pdf-embed="1"` everywhere,
  When the backfill runs, Then every such marker inside `div.wp-attachment`
  start tags is removed; `"0"` values, link text, and non-attachment markup
  are byte-identical; a second run is a no-op; published rendering before and
  after the backfill is identical while the Toggle sits at its default.
- **AC-006:** Given the Toggle off and a signed draft preview of that draft,
  When the preview renders, Then PDF blocks present as cards exactly as they
  will publish.
- **AC-007:** Given any presentation branch, When a reader activates the
  download action, Then the file downloads (byte authorization per ADR-0009
  is exercised, never the Toggle).
- **AC-008:** Given the editor, When an author flips the sidebar Toggle or a
  block override, Then dirty state triggers, the save payload carries
  `pdf_viewer_enabled` / updated `contentHtml`, and round-tripping the editor
  does not reintroduce the attribute on inherit blocks.
- **AC-009:** Given a page editor (not just posts), When the sidebar renders,
  Then the Toggle panel is present and functions identically.
- **AC-010:** Given video/audio/document blocks in the same content, When the
  Toggle is off, Then their rendering is unchanged in every branch.

## 6. Test Automation Strategy and Pre-Agreed Test Seams

### 6.1 Seam matrix

| Coverage | Public seam | Test level | Real vs mocked |
| --- | --- | --- | --- |
| Column default, flag persistence, admin wire shape | `POST/PATCH /api/v1/admin/posts`, admin index/show | Backend feature (real SQLite) | Real DB, real validation; assert default true and boolean coercion |
| Public + preview payloads expose the flag | `GET /api/v1/public/...` posts/pages, preview routes | Backend contract | Real DB; update `PublicPostContractTest`, `PublicWireShapeSnapshotTest`, admin contract tests, both TS mirrors |
| `resolvePdfPresentation` precedence | Pure function | Frontend unit | Zero mocks; table-driven over attr × flag |
| Marker retirement + tri-state round-trip | `attachmentHtml`, `WpAttachmentNode` serialization | Frontend unit | Real TipTap editor instance; assert absence survives round-trip |
| Upgrade branches incl. idempotency and download links | `upgradeAttachmentBlocks(container, { pdfViewerEnabled })` | Frontend component | jsdom + mocked pdf.js import (established pattern in `attachment.test.ts`); assert card/viewer branches, no viewer placeholder on card, idempotency selectors intact |
| Sidebar Toggle + block tri-state editing | DocumentSettings panel, BlockSettings PDF section, canvas handle | Frontend component | Real components; assert attribute write/remove and document patch; no TipTap content corruption |
| Published + preview surfaces, worker lazy-load | News detail and static page screens in a real browser | Browser E2E | Real pdf.js when the viewer branch is active; assert no `/pdf.worker.min.js` request on card-only pages |

### 6.2 Mocking and isolation boundaries

- **Real:** SQLite persistence and validation rules; the TipTap round-trip;
  the resolver; the upgrade DOM transformations; contract wire shapes.
- **Allowed mocks:** pdf.js module/worker in component tests; signed-preview
  URL signing may use the existing test helpers.
- **Prohibited:** Mocking the resolver inside upgrade tests (it is the seam
  under test); deleting or skipping the retired CON-002 emission test instead
  of updating it to the new no-stamp contract; asserting presentation from CSS
  class alone without the download-link href check.

## 7. Project Structure and Executable Commands

- **Backend targets:** one migration (`pdf_viewer_enabled` column + chunked
  marker backfill following the `2026_08_12_000002_backfill_taxonomy_from_post_json`
  precedent), `StorePostRequest`/`UpdatePostRequest`, `AdminPostController`,
  public post/page controllers and resources, contract tests.
- **Frontend targets:** `lib/attachment.ts` (resolver + upgrade options),
  `lib/cms-types.ts`, `lib/cms-admin-types.ts`, `wp-attachment-node.ts`
  (default `null`), `wp-attachment-insert.ts`, `wp-editor-types.ts`,
  `document-settings.tsx` (+ new toggle panel), `block-settings.tsx` (+ PDF
  override section), `wp-block-canvas` handle, `news-detail-screen.tsx`,
  `static-page-screen.tsx`, preview screens' payload wiring.
- **Backend verification:** `cd backend && composer test`,
  `./vendor/bin/phpstan analyse`, `./vendor/bin/pint --test`.
- **Frontend verification:** `cd frontend && npm run test`, `npm run
  typecheck`, `npm run lint`, `npm run build:validation`.
- Never run backend preflight while a dev server is mid-request.

## 8. Implementation Guardrails (Three-Tier System)

- **Always do:** resolve presentation through `resolvePdfPresentation` only;
  keep the download link functional in every branch; update wire contracts on
  both sides in the same change; make the backfill idempotent and tested
  against hostile content; default new inserts to Inherit.
- **Ask first:** running the backfill against production data; changing
  HTMLPurifier config; touching ADR-0009 delivery code paths; extending the
  Toggle to Media Library `FilePreview` or the editor chip.
- **Never do:** use the Toggle/attribute in any authorization decision;
  resurrect the marker on new inserts; suppress or delete failing contract
  tests instead of updating both sides; gate the Toggle behind a role check
  not present on the underlying post/page routes; add `@ts-ignore` /
  `eslint-disable` to pass CI.

## 9. Rationale, Context, and Architecture Decisions

- Why tri-state rather than reusing the marker: with `WpAttachmentNode`
  defaulting `pdfEmbed` to `"1"` and `attachmentHtml()` stamping it, every
  legacy and new block would be pinned to "viewer" and the document Toggle
  could never take effect — the feature would be dead on arrival for existing
  content. Absence-as-inherit is the only semantics under which both grains
  compose, and it degrades to exactly today's behavior at the default flag.
- Why the backfill is safe: the published renderer (`upgradeAttachmentBlocks`)
  derives `isPdf` from MIME/extension and never reads the attribute, so
  stripping redundant `"1"` markers provably changes no current rendering; it
  only unlocks the Toggle for pre-existing content. The pin tests that still
  assert emission are updated to the new contract with a reference to this
  spec, keeping intent explicit rather than silently weakened.
- Why presentation-only: ADR-0009 makes published-reference and signed-preview
  grants the sole byte-authorization authority. A visibility switch that also
  hid bytes would create a second, cacheable, content-coupled authorization
  path and contradict the signed-reference model. "Disable viewer" therefore
  means presentation, and the download link remains the honest fallback.
- Separate surfaces stay separate: memory confirms the editor PDF chip must
  not hand pdf.js an object URL (CSP) and the Media Library `FilePreview` has
  its own rendering branch — both are authoring/library tools, so the Toggle
  governs published + preview surfaces only.
- No new ADR (triple gate not fully met): the decision is reversible
  (re-stamping is a mechanical migration) and its surprising part — retiring
  the CON-002 marker — is recorded here and in the superseded-spec reference.
