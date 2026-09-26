# Clarification Report — PDF Viewer Overlay Navigation

> **Historical snapshot (as-of 2026-09-23, Draft v1.1 handoff).** The PRD has
> since reached **Approved v1.2**, the spec and ADR-0009 are accepted, the plan
> was approved for isolated TDD, and T01–T15 were implemented on
> `feature/pdf-viewer-overlay-navigation`. The status language below is a
> historical record; the only remaining gates are operator-owned host items.

> [!SUCCESS] REMEDIATION STATUS: RESOLVED (author self-assessment)
> The findings below have been incorporated into
> `docs/prd/prd-pdf-viewer-overlay-navigation.md` Draft v1.1.
> Projected readiness: 39/40 completeness + 29/30 clarity + 26/30 alignment
> = **94/100**. This closes the PRD revision action only; the original audit
> and scores below describe Draft v1.0. Draft v1.1 still needs independent
> quality-gate review and explicit product approval before technical
> specification or implementation. *(Historical — that review and approval
> were completed on 2026-09-23: PRD v1.2 approved.)*

### Audit Report [Review Iteration 8 — final]

- **Date:** 2026-09-23
- **Target Document:** `docs/prd/prd-pdf-viewer-overlay-navigation.md`
  (Draft v1.0; not amended in this session)
- **Analyst Persona:** TDD Clarification Analyst (`/tdd-clarify`)
- **Method:** Doubt-Driven interrogation; existing specifications, ADRs,
  project memory, and two focused source files checked; one decision question
  per round with options and a recommendation.
- **Quality Gate:** The user chose **PROCEED** after several REFINE rounds.
  This approves finalizing the clarification, not implementing the feature or
  treating the unchanged PRD as an approved technical contract.

---

## Findings & Resolutions

### Finding #1 — CRITICAL: CMS-only PDF bytes are currently public

- **Finding:** PRD FEAT-001/006 and AC-013 require draft and Media Library PDFs
  to remain inaccessible without authorization. However, ADR-0006/0007
  describe publicly served storage under `attachments/` and `media/`.
  `frontend/src/app/api/attachment/[...path]/route.ts:21-62` validates paths
  but does not authenticate callers. Restricting the CMS screen alone cannot
  make the existing direct storage URLs or proxy responses private.
- **Option A (rejected):** protect the CMS UI only and explicitly leave the
  underlying PDF URLs public.
- **Option B (chosen):** protect the PDF bytes, including both direct storage
  URLs and proxy requests, whenever no published reference authorizes public
  access. This requires revisiting the PRD's apparent exclusion of changes to
  delivery or storage; it is not an overlay-only implementation.
- **Resolution:** **User decision: B.** AC-013 must test unauthenticated byte
  requests, not just the inability to open a CMS page. Any change to the
  delivery architecture and the accepted ADRs belongs to the specification
  phase, not this report.

### Finding #2 — HIGH: publication, revocation, and legacy files need one rule

- **Finding:** A PDF can be shared between draft and published content, can
  appear as either an Attachment Block or a normal link, and can already exist
  on the public disk before this feature. Merely checking whether a file is in
  the Media Library cannot express its effective access state.
- **Option A (chosen):** the PDF is publicly readable while at least one
  published post or page refers to it, whether through an Attachment Block or
  a normal PDF link. Draft and scheduled content do not count. When the last
  published reference is removed or unpublished, newly initiated requests to
  both direct storage and proxy URLs are denied immediately. The same rule
  applies to existing PDFs from release day.
- **Option B (rejected):** protect only newly uploaded files, count only
  Attachment Blocks, or allow old URLs to continue serving for a grace period.
- **Resolution:** **User decisions: A** for publication-based access,
  immediate revocation, retroactive coverage, and both published link forms.
  Already downloaded copies cannot be recalled. Preserve any public PDF with
  another remaining published reference; test removal of the last reference
  separately.

### Finding #3 — HIGH: signed draft preview must have scoped PDF access

- **Finding:** The project already supports time-limited signed draft-preview
  URLs. A person holding a valid preview link may lack a CMS session. An
  unconditional CMS-login requirement for PDF bytes would make that preview
  incomplete; an unscoped public PDF URL would break the privacy decision.
- **Option A (chosen):** a valid signed preview link grants access to the PDF
  referenced by that draft for the link's lifetime, without separately making
  the PDF URL public.
- **Option B (rejected):** require a CMS login to read the PDF even when its
  containing draft can be opened using a valid signed preview link.
- **Resolution:** **User decision: A.** The specification must define and
  verify file-specific scope and expiration without widening access to other
  draft or Media Library files.

### Finding #4 — HIGH: the PDF-only scope has external-URL exceptions

- **Finding:** The existing attachment dialog accepts manually entered URLs;
  the existing proxy only rewrites allowlisted CMS storage paths. FEAT-001
  otherwise reads as a promise of a navigable viewer for every PDF URL. The
  PRD also says non-PDF attachments are unchanged while its privacy wording
  can be read as applying to every Media Library file.
- **Option A (chosen):** byte-level publication rules and four-surface viewer
  parity apply to CMS-managed PDFs only. External PDF URLs retain their
  existing link, download, and viewer fallback behavior. Other file kinds
  retain existing access and presentation behavior.
- **Option B (rejected):** bring external URLs or all CMS file kinds under the
  same new storage and authorization rules in this feature.
- **Resolution:** The user first answered B, then A, and explicitly confirmed
  **A as the final decision** for non-PDF files; the user separately selected
  **A** for external PDF URLs. Revise the PRD's absolute viewer and privacy
  language accordingly. Do not silently claim byte privacy for non-PDF files.

### Finding #5 — CMS viewer entry points and existing authoring behavior

- **Finding:** `spec/spec-feature-editor-attachment-embed.md:35-52,81-83`
  describes an editor file chip, not an inline PDF viewer. The later picker
  specification records plain draft-preview links. The current
  `MediaLibraryBrowser` selects a file immediately on click
  (`media-library-browser.tsx:107-110,183-205`), rather than opening a PDF
  preview. FEAT-001 explicitly extends these existing surfaces.
- **Editor option B (chosen):** keep the file chip initially; opening it shows
  the real viewer inside the editor canvas, and closing it restores the chip.
  Neither transition changes document content or unsaved editing state.
- **Media Library option A (chosen):** put the viewer on the Media Library file
  detail/preview surface. Keep the attachment picker single-select; it does
  not gain a separate pre-selection viewer.
- **Resolution:** **User decisions: editor B; Media Library A.** Published
  content, signed draft preview, editor canvas, and Media Library file detail
  are the four viewer surfaces to trace in the revised PRD and specification.

### Finding #6 — Touch controls and the established page toolbar

- **Finding:** FEAT-004 and AC-004/006 require touch controls to survive the
  reveal tap, but do not specify when they disappear. The PRD also does not
  say whether its new overlay replaces the existing bottom page controls.
- **Touch option A (chosen):** controls remain visible after repeated page
  navigation, without a timeout; tapping outside the viewer hides them.
- **Toolbar option A (chosen):** retain working Previous/Next controls in the
  bottom toolbar. The overlay adds another way to navigate; the page state,
  existing download action, and toolbar remain available.
- **Resolution:** **User decisions: A and A.** The first touch on the viewer
  only reveals controls; the subsequent enabled-control tap navigates once.

### Finding #7 — Internal scroll, rendering failures, and honest downloads

- **Finding:** FEAT-003 guarantees stable surrounding-page and viewer
  positions but leaves the PDF's internal scroll position undefined. FEAT-005
  and AC-003/009 prohibit reporting an unrendered page as displayed, without
  stating whether the previously rendered page remains visible. A missing
  source file cannot be guaranteed downloadable through the same delivery
  path that just failed.
- **Scroll option A (chosen):** a successful page change starts at the top of
  the new PDF page. The surrounding page scroll and the viewer's viewport
  position do not change.
- **Render-failure option A (chosen):** preserve the last successfully
  rendered page and its page number, and show a clear failure message.
- **Download option A (chosen):** keep the download action visible. If bytes
  remain available and only rendering failed, downloading works. If the
  source is unavailable, communicate that the download may fail rather than
  promising unavailable bytes.
- **Resolution:** **User decisions: A, A, and A.** Separate render-only
  failures from missing-file or upstream failures in acceptance checks.

### Finding #8 — Assistive-technology feedback and keyboard focus

- **Finding:** AC-007/009 say current-page and failure feedback must be
  accessible, but do not say whether a screen reader hears results after an
  action. Reaching a boundary can also cause an activated control to become
  unavailable while it owns keyboard focus.
- **Announcement option A (chosen):** announce success with the new page state
  and announce navigation failure automatically, without moving focus.
- **Boundary-focus option A (chosen):** leave focus on the activated control
  when it reaches an unavailable direction; identify its unavailable state
  and do not advance again.
- **Resolution:** **User decisions: A and A.** The technical specification
  should select appropriate accessible control semantics and observable tests;
  this report does not prescribe a particular component implementation.

## Assumptions Auto-Resolved Under PROCEED

- **[Assumed / Auto-Resolved]** Each viewer keeps independent page, overlay,
  and error state when multiple PDFs appear on the same screen.
- **[Assumed / Auto-Resolved]** The overlay and retained bottom toolbar read
  the same displayed-page state; one accepted activation moves at most one
  page. Existing in-flight navigation locking remains in effect.
- **[Assumed / Auto-Resolved]** A failed page change leaves the internal
  scroll position of the last successfully rendered PDF page unchanged.
- **[Assumed / Auto-Resolved]** The first successfully displayed PDF page is
  page 1, matching the existing paginated viewer; no per-user page-position
  record is introduced.

These are minor clarifications, not approval for additional product features.
If technical exploration invalidates any of them, return to the product owner
instead of silently changing the contract.

## Verified Context & Outstanding Risks

- ADR-0006 establishes the same-origin PDF proxy; ADR-0007 expands its
  allowlist to `media/`. Neither currently supplies publication-based byte
  authorization. The proxy handler checks paths and streams upstream bytes,
  without checking a CMS login or published-content reference.
- `spec/spec-feature-editor-attachment-embed.md` excludes an editor-canvas
  rich preview and notes plain draft-preview links. These older technical
  contracts must be revised after the product PRD is updated, not treated as
  evidence that CMS viewers already exist. *(The attachment-embed spec is the
  tracked contract; the earlier picker-spec reference was never checked in.)*
- Retroactive protection and immediate denial require tracing every direct
  storage path and proxy entry point, including previously published links.
  This is a security and migration blast-radius item for `/tdd-spec` and
  `/tdd-analyze`; the overlay alone cannot satisfy it.
- Review ADR-0006/0007 during specification. A revised ADR is appropriate
  only if its decision passes the project's hard-to-reverse, surprising, and
  real-trade-off gates. No architecture or delivery strategy was selected in
  this clarification phase.
- Previously downloaded or locally cached copies cannot be recalled. The
  immediate-revocation decision concerns newly initiated network requests;
  cache behavior must be assessed against that requirement in the spec.

## Readiness Score

| State | Completeness / 40 | Clarity / 30 | Alignment / 30 | Total |
| --- | ---: | ---: | ---: | ---: |
| PRD v1.0 as written | 34 | 24 | 15 | **73/100** |
| After author integrates decisions (projected) | 39 | 29 | 26 | **94/100** |

The existing PRD remains below the quality gate: its privacy promise conflicts
with current public delivery and its explicit open questions remain in the
file. The projected score is not an approval of the unchanged artifact.
No tests, builds, or production changes were performed in this phase.

## Domain & Decision Artifacts

- `CONTEXT.md` — unchanged; the discussion defines a published reference as
  a published post/page Attachment Block or ordinary link to a CMS-managed
  PDF. The PRD author should use this wording consistently. A new glossary
  entry is not required solely for this access-rule phrase.
- ADR-0006/0007 — unchanged; the specification architect must reconcile
  their public-delivery contracts with the new byte-level privacy requirement.
- `docs/prd/prd-pdf-viewer-overlay-navigation.md` — unchanged in this phase;
  it remains Draft v1.0 pending author revision and product approval.

## Outcomes & Handoff

1. **User Decision Prompt outcome:** REFINE in several rounds, then
   **PROCEED** to finalize the clarification report. The final answers above
   supersede earlier answers only where explicitly noted.
2. **Return to the PRD author:** update FEAT-001/003/005/006, AC-003/004/006/
   007/008/009/010/012/013, non-goals, privacy and technical-considerations
   sections, and both open-clarification bullets. Add observable scenarios
   for retroactive protection, published links, last-reference revocation,
   direct/proxy access, signed preview scope, external URLs, editor chip
   expansion, Media Library detail, screen-reader feedback, and toolbar
   preservation. Reconcile the exclusion of storage or delivery changes with
   the chosen privacy requirement.
3. **Next quality gate:** review the revised PRD against this report before
   `/tdd-spec`. Do not start implementation from Draft v1.0 or from this report
   alone.
