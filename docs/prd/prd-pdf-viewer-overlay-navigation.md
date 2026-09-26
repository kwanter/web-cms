# Product Requirements Document: PDF Viewer Overlay Page Navigation

**Status:** Approved\
**Version:** 1.2\
**Date:** 2026-09-23\
**Author:** TDD Product Manager\
**Target Technical Spec:** `/spec/spec-feature-pdf-viewer-overlay-navigation.md`\
**Target Quality Gate:** `/tdd-clarify`

---

## 1. Product Overview

### 1.1 Summary

Readers currently need to scroll to reach the PDF viewer's page controls when
reading a long PDF. Add transparent Previous and Next controls on the viewer so
readers can move one PDF page at a time without moving the viewer out of its
current position on the screen. The same experience is required for
CMS-managed PDFs on published content, signed draft preview, the editor canvas,
and the Media Library file detail/preview surface. CMS-only PDF bytes must not
be publicly accessible through either a direct storage URL or the PDF proxy.

This PRD uses the user's approved fast-track brief in place of a Discovery
Draft. Product scope and interaction choices were confirmed on 2026-09-23.

### 1.2 Strategic Goals

- **User goals:** Change PDF pages without scrolling down to the existing page
  controls; keep the viewer in place; continue reading on desktop and mobile.
- **Organizational goals:** Give public readers and authorized CMS users the
  same page-navigation capability without exposing unpublished PDF bytes.
- **Non-goals:** PDF search, thumbnails, arbitrary page selection, automatic
  page advancement, changes to PDF contents or uploads, changes to video/audio
  or non-PDF document presentation or byte access **after cutover**, changes
  to external PDF URL behavior, removal of existing download links or bottom
  page controls, an unscoped public route to CMS-only documents, recall of
  previously downloaded copies, or per-user page-position history. Delivery
  changes needed to protect CMS-managed PDF bytes are explicitly **in scope**.
  During the approved, write-frozen maintenance cutover, public non-PDF assets
  under `/storage/` may be temporarily unavailable while access to that tree
  is denied. If safety checks fail after denial begins, that unavailability
  may continue until access can be restored safely; do not declare the release
  complete while normal non-PDF access remains unavailable.

## 2. Domain Vocabulary (Aligned with `CONTEXT.md`)

- **Editor Block:** A top-level item in the CMS post or page editor. A PDF
  attachment can be an Editor Block; opening its PDF viewer must not change
  the surrounding document's content or editing state.\
  _Avoid_: section, widget, node (in user-facing copy).
- **Attachment-Eligible File:** A non-image Media Library file offered for
  insertion as an attachment, including PDF documents.\
  _Avoid_: document (unqualified), berkas lampiran, pickable file.
- **PDF viewer:** The inline PDF reading experience described in the existing
  attachment specification. This document distinguishes a **PDF page** from
  the surrounding website page.\
  _Avoid_: download card, website page (when referring to a PDF page).
- **Overlay page controls:** The Previous and Next actions available within a
  PDF viewer. This is a local UI term, not a new business term in `CONTEXT.md`.
- **CMS-managed PDF:** A PDF stored by this CMS, including existing PDFs under
  its attachment and Media Library storage areas; excludes external PDF URLs.
- **Published reference:** A published post or page's Attachment Block or
  ordinary link to a CMS-managed PDF. Draft and scheduled content are not
  published references; this is a local access-rule phrase, not a new glossary
  entry in `CONTEXT.md`.

## 3. User Personas & Roles

### 3.1 Personas

- **Public reader:** Opens a published PDF attachment to read a document on
  desktop or mobile without leaving the article or page.
- **Draft-preview reader:** Holds a valid time-limited signed preview link and
  may not have a CMS session; may read only PDFs referenced by that draft.
- **Content editor:** Reads a PDF in the editor canvas while preparing content;
  still needs to edit the surrounding content.
- **Media Library user:** Reviews a PDF on its CMS file detail/preview surface
  before using it in content.
- **Keyboard or assistive-technology reader:** Needs discoverable, named page
  actions and an understandable current-page state without relying on hover.

### 3.2 Role-Based Access Control

- A CMS-managed PDF is publicly readable only while at least one published
  reference to it remains. An ordinary published PDF link counts just as an
  Attachment Block does; a draft or scheduled reference does not.
- Authorized CMS users retain access within their existing editor and Media
  Library permissions. A valid signed draft preview grants its holder access
  to that draft's referenced PDFs only until the link expires, without making
  other draft or Media Library PDFs public.
- A CMS-managed PDF without a published reference or valid scoped access must
  reject unauthenticated byte requests through both direct storage URLs and the
  same-origin PDF proxy, including for PDFs uploaded before this feature.
- Page-navigation controls themselves do not grant access to private files.
  This feature does not change byte-access rules for other file kinds or
  external PDF URLs after cutover; the temporary maintenance interruption
  described in Section 1.2 is an availability exception, not a new access rule.

## 4. Functional Requirements & Feature Scope

- **FEAT-001 (Viewer availability; High):** CMS-managed PDFs have a navigable
  viewer on published Attachment Blocks, signed draft previews, the CMS editor
  canvas, and the Media Library file detail/preview surface. Ordinary PDF links
  count as published references for byte access but need not become inline
  viewers. The editor starts with its
  existing file chip: opening the chip shows the viewer inside the canvas;
  closing it restores the chip without changing content or unsaved edits.
  Media Library viewing happens on file detail/preview, not in the
  single-select attachment picker. A chip or plain link alone does not satisfy
  viewer parity. External PDF URLs keep their existing behavior.
- **FEAT-002 (Overlay navigation; High):** The viewer provides transparent
  Previous and Next controls. They become visually available on pointer hover,
  keyboard focus, or a touch to the viewer. Activating an enabled control moves
  exactly one PDF page in the selected direction and updates the displayed
  current-page state. The existing bottom Previous/Next toolbar and download
  action stay available. Overlay and toolbar use the same displayed-page
  state; an accepted activation advances at most one page even during
  in-flight navigation. Each viewer on a screen has independent page, overlay,
  and error state; its first successfully displayed page is page 1.
- **FEAT-003 (Stable reading position; High):** Changing a PDF page does not
  scroll the surrounding website/CMS page or move the viewer's position in the
  viewport. A successful page change starts at the top of the new PDF page;
  scrolling remains available within a tall PDF page or the surrounding page.
  A failed change leaves the last displayed PDF page's internal scroll
  position unchanged.
- **FEAT-004 (Touch interaction; High):** On touch devices, an initial tap on
  the viewer reveals the controls without changing the PDF page. A subsequent
  tap on an enabled control changes one page. Controls remain visible across
  repeated navigation without a timeout; a tap outside the viewer hides them.
- **FEAT-005 (Boundaries and feedback; High):** Previous is identified as
  unavailable on PDF page 1, Next on the last PDF page, and both on a
  single-page PDF. Unavailable directions cannot wrap or advance. If another
  page cannot render, keep the last successfully rendered page and page number
  visible, with a clear failure message. Keep the existing download action
  visible: it works if only rendering failed and the bytes remain available;
  if the source is unavailable, explain that the download may fail. An initial
  load failure must not claim any page was displayed.
- **FEAT-006 (Preserved experiences; High):** Existing PDF download actions,
  CMS editing actions, non-PDF attachment behavior, media playback, and
  access restrictions remain intact after cutover. The approved maintenance
  interruption may temporarily prevent access to non-PDF assets under
  `/storage/`; normal access must be verified as restored before the release
  is considered complete. Controls have discernible Previous/Next names and
  visible keyboard focus when focused. Announce successful page changes and
  failures to assistive technology without moving focus; if an activation
  reaches an unavailable direction, leave focus on that control, identify
  its unavailable state, and prevent another advance.
- **FEAT-007 (PDF byte access; High):** Publication-based public access applies
  to all CMS-managed PDFs, including those already stored when this feature
  releases. Direct storage and proxy requests obey the same rule. Removing or
  unpublishing the last published reference immediately denies newly initiated
  unauthenticated requests through either path; another published reference
  keeps the PDF public. A valid signed draft preview grants file-specific
  access to PDFs referenced by that draft for the link's lifetime only.

## 5. User Experience & Flows

### 5.1 First-Time User Flow & Entry Points

1. A public reader opens published content with a CMS-managed PDF; a holder of
   a valid signed link opens a draft referencing it; an authorized CMS user
   opens the editor chip or the Media Library file detail/preview surface.
2. The PDF viewer displays page 1 on its first successful load and retains both
   the download action and bottom page toolbar.
3. Hover, focus, or a first tap reveals the transparent page controls. The
   reader does not need to scroll down to find them.

### 5.2 Core Experience & Happy Path

1. On desktop, the reader hovers over or focuses the viewer's Next control.
2. The reader activates Next once; the current PDF page advances by one,
   starts at its top, and the viewer stays in the same viewport position.
3. The reader can activate Previous to return by one PDF page. On touch
   devices, a tap on the viewer reveals the controls before a control tap.

### 5.3 Edge Cases & UI/UX Highlights

- An unavailable direction is visibly identified when the controls are shown;
  selecting it does not change the PDF page or scroll position.
- A one-page PDF still has a readable viewer, but neither direction advances.
- A failed page render keeps the last rendered page visible. A failed source
  load leaves a visible download action but may also prevent downloading; the
  reader must be told so.
- Opening or navigating a PDF within the editor must not modify its Editor
  Block or discard unsaved changes to other content.
- Non-PDF files keep their existing file presentation; overlay page controls
  apply to CMS-managed PDF viewers only. External PDF URLs keep existing link,
  download, and viewer fallback behavior.
- Tapping outside a touch viewer hides revealed controls; repeated navigation
  does not hide them or start a timeout.

## 6. Success Metrics & Performance Budgets

- **User-centric outcome:** A reader can advance or go back one PDF page
  with one control activation after controls are visible. On touch devices,
  reveal plus navigation requires two taps and no scroll to a page toolbar.
- **Reading-position outcome:** In acceptance checks for every supported
  viewer surface, page navigation causes zero involuntary changes to the
  surrounding page's scroll position and the viewer's viewport position.
- **Coverage outcome:** All four viewer surfaces and pointer, keyboard, and
  touch input have observable navigation and boundary checks before release.
  Both direct storage and proxy requests have observable publication,
  revocation, signed-preview, and legacy-file access checks.
- **Quality budget:** Maintain the frontend quality floors in
  `CONSTRAINTS.md` (target at least 80% line and 75% branch coverage, hard
  floor 75% line coverage, zero lint/type errors, and no unexplained
  build-budget growth). Pages without a PDF retain their existing behavior;
  no new product latency target is asserted without a baseline.

## 7. Technical Considerations (Input for Specification Architect)

- **Existing scope conflict:** `spec/spec-feature-editor-attachment-embed.md`
  makes a rich viewer in the editor canvas out of scope and records plain
  links on draft preview pages (the earlier attachment-library-picker spec was
  never checked in; the embed spec is the tracked contract). The new product
  requirement explicitly extends both surfaces; their technical contracts must
  be revised before implementation. Media Library PDF preview behavior must
  also be mapped during specification.
- **Delivery and security boundary:** ADR-0006 and its ADR-0007 amendment
  describe the existing same-origin proxy and publicly served attachment and
  Media Library storage. Neither establishes publication-based byte access.
  The specification must reconcile both direct storage delivery and proxy
  delivery with FEAT-007, including existing PDFs, previously published URLs,
  caches, signed-preview scope, and immediate denial of new requests. This PRD
  selects the required access outcomes, not a transport or storage design.
- **Privacy and retention:** Do not publicly expose CMS-managed PDFs without a
  published reference; authorized CMS access and file-scoped signed preview
  remain available. Existing non-PDF files and external PDFs keep their
  existing access behavior after cutover; public non-PDF `/storage/` assets
  may be temporarily unavailable during the approved write-frozen maintenance
  window or its fail-closed extension. Verify their original access before
  declaring the release complete; the PRD does not promise them new byte
  privacy. Previously downloaded or locally cached copies cannot be recalled.
  Page changes do not store a new user record or the PDF's contents.
- **Scalability risk:** Long PDFs and documents with different page sizes must
  remain navigable without displacing the viewer; no page-count limit is
  introduced by this requirement.

## 8. User Stories & Executable Acceptance Scenarios

### US-001: Navigate a published PDF without scrolling

**As a** public reader,\
**I want to** move between PDF pages from controls on the viewer,\
**So that** I can read the next page without scrolling down to a toolbar.

#### US-001 Acceptance Criteria (Given-When-Then)

- **AC-001 — Happy path:** Given a published PDF viewer showing page 2 of 4,
  When I hover over the viewer and activate Next once, Then page 3 is shown,
  the current-page state reads 3 of 4 in both the overlay and bottom toolbar,
  the PDF starts at the top of page 3, and neither the surrounding page's
  scroll position nor the viewer's viewport position changes.
- **AC-002 — Boundary:** Given the viewer shows page 1 of 4 or page 4 of 4,
  When I reveal the controls and try the unavailable direction, Then the
  corresponding control is identified as unavailable, no wraparound occurs,
  and the displayed page stays the same.
- **AC-003 — Render failure:** Given page 2 is rendered and the PDF bytes
  remain available, When I activate Next and page 3 cannot render, Then page 2
  remains visible with its page number and internal scroll position unchanged,
  a clear failure message appears, and the retained download action works.
- **AC-014 — Shared toolbar and in-flight state:** Given page 2 of 4 is visible
  with overlay and bottom toolbar controls, When I activate Next in one
  location and then activate either location while that change is in flight,
  Then only the first page change is accepted, both control sets show page 3
  after it renders, and the existing download action remains available.
- **AC-015 — Independent viewers:** Given two CMS-managed PDFs are displayed
  on one screen, When I reveal controls, navigate, or encounter a render error
  in one viewer, Then the other viewer retains its own displayed page, control
  visibility, and error state.

### US-002: Reveal and use page controls on a touch device

**As a** reader using a touch device,\
**I want to** reveal and select page controls within the viewer,\
**So that** I do not need hover or a scroll to change PDF pages.

#### US-002 Acceptance Criteria (Given-When-Then)

- **AC-004 — Happy path:** Given a PDF viewer shows page 2 of 4 with its
  controls not yet visible, When I tap the viewer and then tap Next, Then the
  first tap reveals the controls without changing the page, the second tap
  shows page 3 exactly once, the viewer stays in place on the screen, and the
  controls stay visible for another page change without a timeout.
- **AC-005 — Boundary:** Given a single-page PDF on a touch device, When I
  tap the viewer, Then both page controls are identified as unavailable;
  tapping either does not change the PDF or move the surrounding page.
- **AC-006 — Visibility transition:** Given the controls have been revealed
  on a touch device, When I navigate through more pages and then tap outside
  the viewer, Then the controls stay visible during repeated navigation
  without a timeout and hide only after the outside tap; a new reveal tap
  shows them again without changing the PDF page.

### US-003: Navigate with a keyboard or assistive technology

**As a** keyboard or assistive-technology reader,\
**I want to** find and operate the PDF page controls without a pointer,\
**So that** I can read the document without losing my place.

#### US-003 Acceptance Criteria (Given-When-Then)

- **AC-007 — Happy path:** Given page 2 of 4 is displayed, When I focus the
  Next control and activate it from the keyboard, Then the control is visible
  with discernible focus, page 3 is displayed, the new page state is announced
  automatically to assistive technology, and focus does not move.
- **AC-008 — Boundary focus:** Given page 3 of 4 is displayed and a keyboard
  reader has focused Next, When the reader activates Next to reach the last
  page and tries that direction again, Then focus remains on Next, its
  unavailable state is identified to assistive technology, and no further
  page change or wraparound occurs. The same rule applies to Previous at page
  1 and to both directions on a single-page PDF.
- **AC-009 — Announced error:** Given a keyboard reader is viewing page 2
  and requests page 3, When rendering page 3 fails while the PDF bytes remain
  available, Then page 2 stays visible, failure is announced automatically,
  focus and surrounding-page position stay put, and the download action still
  works.

### US-004: Review PDF pages across CMS surfaces

**As an** authorized CMS user or signed draft-preview reader,\
**I want to** use the PDF viewer in draft preview, the editor canvas, or
the Media Library file detail/preview surface as permitted,\
**So that** I can review the permitted PDF pages without leaving my current
work.

#### US-004 Acceptance Criteria (Given-When-Then)

- **AC-010 — Four-surface parity:** Given a CMS-managed PDF is available on
  published content, a valid signed draft preview, an editor canvas, and its
  Media Library file detail/preview surface, When an eligible reader opens
  each viewer and advances from page 2 to page 3, Then each surface displays
  page 3 without moving its viewer in the viewport or changing edited content.
- **AC-011 — Boundary and maintenance exception:** Given normal service after
  cutover and a CMS attachment that is not a PDF, When I open its preview or
  request its existing direct or proxy URL, Then its prior presentation and
  byte access remain unchanged, with no PDF page controls. Given the approved
  write-frozen maintenance cutover is in progress, When I request a public
  non-PDF asset under `/storage/`, Then it may be temporarily unavailable;
  if safety checks fail after denial begins, access stays closed until safe
  restoration. When maintenance ends, Then the same non-PDF URLs return to
  their prior access behavior before the release is declared complete.
- **AC-012 — Source failure:** Given a CMS PDF preview cannot initially load
  because its source is unavailable, When the viewer reports the failure,
  Then it does not claim a page was displayed, the CMS screen and unsaved edits
  remain usable, the existing download action stays visible, and the reader
  is told that downloading may also fail.
- **AC-013 — Unauthenticated byte denial:** Given a CMS-managed PDF has no
  published reference and the requester has neither CMS authorization nor a
  valid file-scoped preview link, When the requester asks for its bytes using
  either a direct storage URL or the PDF proxy URL, Then both requests are
  denied and neither returns the PDF bytes; opening a CMS viewer does not
  bypass this rule.
- **AC-016 — Editor chip transition:** Given an editor has a PDF file chip and
  unsaved changes, When the editor opens the chip, navigates its PDF viewer
  inside the canvas, and closes it, Then the file chip returns with its
  document content and unsaved changes intact.
- **AC-017 — Media Library detail:** Given an authorized user selects a
  CMS-managed PDF's file detail/preview surface, When they open its viewer,
  Then they can navigate its pages there; choosing the same PDF in the
  attachment picker still immediately selects it, without an added
  pre-selection viewer.
- **AC-018 — External PDF exception:** Given an attachment points to an
  external PDF URL, When a reader opens it from any supported surface, Then
  its existing link, download, and viewer fallback behavior is retained; this
  feature does not promise four-surface viewer parity or CMS byte protection
  for that external URL.

### US-005: Share published PDFs while protecting CMS-only files

**As a** public reader, editor, or holder of a signed draft-preview link,\
**I want to** read only CMS-managed PDFs that my access permits,\
**So that** unpublished documents stay private without breaking published
content or a valid draft preview.

#### US-005 Acceptance Criteria (Given-When-Then)

- **AC-019 — Published-reference access:** Given a CMS-managed PDF is
  referenced by a published post or page, either in an Attachment Block or an
  ordinary PDF link, When an unauthenticated reader requests its direct
  storage URL or proxy URL, Then both paths return the PDF bytes. A reference
  in draft or scheduled content alone does not make the PDF publicly readable.
- **AC-020 — Last-reference revocation:** Given two published posts or pages
  refer to the same CMS-managed PDF, When one reference is removed or its
  content is unpublished, Then newly initiated requests still receive the PDF
  through both paths; when the last published reference is removed or
  unpublished, newly initiated unauthenticated requests through both paths
  are denied immediately. Previously downloaded copies cannot be recalled.
- **AC-021 — Existing-file coverage:** Given two CMS-managed PDFs were stored
  before this feature releases, one with a published reference and one only
  referenced by a draft or the Media Library, When unauthenticated readers
  request each PDF's direct storage URL and proxy URL after release, Then the
  first remains readable and neither path returns bytes for the second.
- **AC-022 — Signed-preview scope and expiry:** Given a valid time-limited
  signed preview link to a draft that references PDF A but not CMS-only PDF B,
  When its holder without a CMS session requests bytes for A and B, Then A is
  readable during that link's lifetime without becoming public, B is denied,
  and A is denied through both delivery paths after the link expires unless
  another valid authorization or published reference applies.

## 9. Milestones & Suggested Phasing

- **Phase 1 — Secured published and draft reading:** Deliver navigable
  published CMS-managed PDFs with working bottom toolbar and download actions,
  publication-based direct and proxy byte access including old files, and
  continued file-scoped signed preview and authorized CMS access.
- **Phase 2 — Four-surface viewer parity:** Extend the viewer to signed draft
  preview, editor chip expansion, and Media Library file detail; verify
  authorization, revocation, accessibility, touch, errors, and non-PDF or
  external-URL regressions before release.

## Resolved Clarifications and Specification Handoff

- Touch controls stay visible across navigation without a timeout and hide on
  a tap outside the viewer. Successful navigation starts at the top of the
  next PDF page; failed navigation preserves the last rendered page's
  internal scroll position.
- The specification must evaluate direct storage paths, proxy paths, caching,
  signed preview scope, historical PDFs, and ADR-0006/0007 against the access
  outcomes above. No delivery architecture is selected by this PRD.
- This v1.2 PRD was approved by the user on 2026-09-23 after the maintenance
  exception was recorded and reviewed in audit iteration 3. Design approval
  does not authorize implementation, host changes, or production migration.
