---
goal: Close Attachment Viewer Proxy, Editor Contract, and Test Coverage Gaps
version: 1.0
date_created: 2026-09-22
last_updated: 2026-09-22
status: Verification Pending
tags: ["refactor", "clean-code", "architecture", "security", "tdd"]
---

# Refactoring & Remediation Plan: Attachment Viewer and Editor Contract

## 1. Traceability: Requirements & Constraints

- **REQ-001**: Inserted attachment blocks must be placed after the active editor
  block, not at an arbitrary caret position inside that block.
- **REQ-002**: PDF detection must support the approved `application/pdf` MIME
  metadata as well as a case-insensitive `.pdf` URL suffix.
- **REQ-003**: `data-file-size` must be rendered as a human-readable size in the
  published card/viewer UI when present.
- **REQ-004**: Attachment chips and published cards must expose an accessible
  document icon alongside the file name.
- **REQ-005**: The attachment dialog must disable URL submission while an upload
  promise is pending.
- **PRN-001**: `upgradeAttachmentBlocks()` must be genuinely idempotent across
  React effect re-runs and development Strict Mode.
- **PRN-002**: `renderPdfViewers()` must not fetch or render the same PDF more
  than once when the public screen effect runs again for the same content.
- **SEC-001**: Frontend proxy URL generation must match the route allowlist;
  unsupported nested paths and query strings must never become guaranteed-403
  proxy links or reach the upstream fetch.
- **SEC-002**: A URL supplied with an external origin must remain external,
  including when its pathname resembles `/storage/attachments/...`.
- **SEC-003**: Backend post-content purification must retain the attachment
  metadata attributes required by the frontend viewer.
- **TEST-001**: Regression tests must exercise the actual `WpBlockCanvas`
  extension configuration or a shared extension factory used by that canvas.
- **TEST-002**: Lazy-loading verification must prove the pdf.js chunk/import is
  not loaded for pages without PDF attachments.
- **DOC-001**: The specification, implementation plan, and completion status
  must point to existing artifacts and must not claim completion while smoke or
  approval gates remain open.

## 2. Implementation Steps

> **Execution directive for `/tdd-write-code`:** Execute this plan phase by
> phase through strict TDD. Write failing regression tests (RED), implement the
> smallest fixes (GREEN), and verify the suite. After each phase, stop and wait
> for explicit user approval before proceeding.

### Implementation Phase 1: Security & Test Remediation

- **GOAL-001:** Establish failing tests for proxy URL boundaries, idempotence,
  real editor configuration, and upload state before changing implementation.

| Task ID | Description (Exact File Paths & TDD Steps) | Ref ID | Completed | Date |
| --- | --- | --- | :---: | --- |
| TASK-101 | **Step 1 (RED):** Add `attachmentProxyUrl` tests for a relative local path, an absolute backend-origin path, an external URL with a storage-looking pathname, and a nested local path. Add a proxy-route test for query strings and assert that only route-allowlisted local/backend URLs are rewritten or fetched. | SEC-001, SEC-002 | [x] | 2026-09-22 |
| TASK-102 | **Step 1 (RED):** Add a two-call `upgradeAttachmentBlocks()` regression test proving the second pass preserves one viewer/download pair and does not replace the block or trigger a second render target. | PRN-001 | [x] | 2026-09-22 |
| TASK-103 | **Step 1 (RED):** Replace the isolated `StarterKit + WpAttachmentNode` fixture with a shared extension factory or an integration seam that is also consumed by `WpBlockCanvas`; assert full metadata/link round-trip. | TEST-001 | [x] | 2026-09-22 |
| TASK-104 | **Step 1 (RED):** Add an insertion-position test with content before and after the active block; assert the attachment is a new top-level block after the active block. | REQ-001 | [x] | 2026-09-22 |
| TASK-105 | **Step 1 (RED):** Add pending-upload dialog coverage asserting the URL submit button is disabled until the upload promise settles. | REQ-005 | [x] | 2026-09-22 |
| TASK-106 | **VERIFY:** Run the focused tests and confirm each new regression fails for the current implementation, without suppressions, skips, or weakened fixtures. | - | [x] | 2026-09-22 |
| TASK-107 | **APPROVAL:** Stop and wait for explicit user approval before Phase 2. | - | [x] | 2026-09-22 |
| TASK-108 | **Step 1 (RED):** Add a repeated `renderPdfViewers()` test asserting that the same viewer placeholder invokes `pdfjs.getDocument()` once and does not append duplicate canvases. | PRN-002 | [x] | 2026-09-22 |

### Implementation Phase 2: Core Functional and Architectural Remediation

- **GOAL-002:** Resolve the required correctness, security, and specification
  gaps with minimal changes at the existing seams.

| Task ID | Description (Exact File Paths & TDD Steps) | Ref ID | Completed | Date |
| --- | --- | --- | :---: | --- |
| TASK-201 | **Step 2 (GREEN):** Constrain `attachmentProxyUrl()` and `GET /api/attachment/[...path]` to the same safe path/origin/query contract; preserve unsupported nested or external URLs and reject query strings before any upstream fetch. | SEC-001, SEC-002 | [x] | 2026-09-22 |
| TASK-202 | **Step 2 (GREEN):** Make `upgradeAttachmentBlocks()` idempotent by recognizing an already-upgraded viewer/card before parsing its download link and rebuilding the block. | PRN-001 | [x] | 2026-09-22 |
| TASK-203 | **Step 2 (GREEN):** Reuse the actual editor extension set through a shared factory or an integration seam, preserving all attachment attributes and link content on insert/reload. | TEST-001 | [x] | 2026-09-22 |
| TASK-204 | **Step 2 (GREEN):** Insert the attachment after the active top-level block using the existing editor transaction/selection APIs; preserve block ordering and selection behavior. | REQ-001 | [x] | 2026-09-22 |
| TASK-205 | **Step 2 (GREEN):** Preserve `mime_type` in the attachment markup/parser and classify `application/pdf` as PDF even when the URL has no `.pdf` suffix. | REQ-002 | [x] | 2026-09-22 |
| TASK-206 | **Step 2 (GREEN):** Parse and format `data-file-size` and render the human-readable value in the viewer/card footer without changing the backend contract. | REQ-003 | [x] | 2026-09-22 |
| TASK-207 | **Step 2 (GREEN):** Add an accessible document icon to the editor chip and published download card/viewer markup, matching the existing UI icon conventions. | REQ-004 | [x] | 2026-09-22 |
| TASK-208 | **Step 2 (GREEN):** Include `uploading` in the URL submit disabled condition and retain the current upload error/retry behavior. | REQ-005 | [x] | 2026-09-22 |
| TASK-209 | **VERIFY:** Run focused attachment, proxy-route, dialog, editor, sanitizer, and lazy-boundary tests; all must pass. | - | [x] | 2026-09-22 |
| TASK-20X | **VERIFY:** Run full frontend tests, typecheck, lint, client-boundary/ISR checks, backend attachment/purifier tests, validation build, and secret scan with configured test values. | - | [x] | 2026-09-22 |
| TASK-20Z | **VERIFY:** Point the specification at this refactoring plan and keep both plans in `Verification Pending` until manual smoke and merge/deploy approval are complete. | DOC-001 | [x] | 2026-09-22 |
| TASK-210 | **Step 2 (GREEN):** Mark a viewer as loading/rendered (or use an equivalent per-placeholder guard) so repeated screen effects do not fetch or render the same PDF twice. | PRN-002 | [x] | 2026-09-22 |
| TASK-211 | **VERIFY:** Run the repeated-render regression plus the full frontend suite and validation build; confirm one fetch/render per viewer. | PRN-002 | [x] | 2026-09-22 |
| TASK-20Y | **APPROVAL:** Stop and wait for explicit user approval before merge/deploy. | - | [ ] | |

Verification note: local HTTP smoke on 2026-09-22 passed against the built
standalone app with temporary upstream files (PDF/DOCX `200`, nested path
`403`, query string `400`). Production upload/viewer smoke remains pending
deployment.

## 3. Structural Remedies & Alternatives

- **ALT-001:** Keep the proxy route's strict one-level filename allowlist and
  constrain the frontend helper to that contract. Broadening the route to nested
  paths would expand the public proxy surface and contradict SEC-001.
- **ALT-002:** Use a shared editor extension factory for the test seam instead of
  duplicating the canvas's private extension list in tests. This keeps production
  behavior and test behavior aligned without introducing a second schema.
- **ALT-003:** Keep MIME, file size, and display metadata in the existing semantic
  attachment markup; no backend endpoint or database change is required.
- **ALT-004:** Guard the existing DOM upgrade pass rather than replacing it with a
  new React renderer; this preserves the current public renderer wiring and lazy
  pdf.js boundary.

## 4. Files Affected

- **FILE-001:** `frontend/src/lib/attachment.ts` (proxy boundary, idempotence,
  MIME/size parsing, and published metadata rendering).
- **FILE-002:** `frontend/src/lib/attachment.test.ts` (security, idempotence,
  MIME, size, and icon assertions).
- **FILE-003:** `frontend/src/app/api/attachment/[...path]/route.ts` and
  `route.test.ts` (route query/path boundary validation and regression tests).
- **FILE-004:** `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
  (active-block insertion seam or shared extension factory).
- **FILE-004A:** `frontend/src/components/cms/wp-editor/wp-attachment-insert.ts`
  (active-block insertion helper).
- **FILE-005:** `frontend/src/components/cms/wp-editor/wp-attachment-node.ts`
  (metadata attributes and semantic chip markup).
- **FILE-006:** `frontend/src/components/cms/wp-editor/wp-attachment-node.test.ts`
  (actual-canvas extension integration and complete round-trip assertions).
- **FILE-007:** `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.tsx`
  (pending upload submit guard).
- **FILE-008:** `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.test.tsx`
  (pending upload regression test).
- **FILE-009:** `frontend/src/app/globals.css` or the existing attachment/card
  markup seam (accessible document icon and metadata layout).
- **FILE-010:** `frontend/src/lib/sanitize-html.security.test.ts` and relevant
  renderer tests (only if new metadata/icon attributes require allowlist proof).
- **FILE-011:** `spec/spec-feature-editor-attachment-embed.md` and
  `plan/plan-bugfix-attachment-viewer-v1.0.md` (repair target-plan/status
  traceability; do not mark implementation complete before gates close).
- **FILE-012:** `backend/config/purifier.php` and
  `backend/tests/Feature/AdminPostContentSanitizationTest.php` (retain
  attachment metadata through the post save boundary).

## 5. Rollback / Recovery Plan

- **RBCK-001:** Revert the helper boundary and idempotence changes while keeping
  the already-proven attachment node fix if the proxy regression tests expose an
  environment-specific storage path that needs separate specification work.
- **RBCK-002:** Revert metadata/icon presentation changes independently of the
  serialization fix; stored semantic attachment markup remains backward compatible.
- **RBCK-003:** Redeploy the previous frontend artifact if focused or full-suite
  verification fails after implementation; do not delete uploaded files or alter
  `media_files`.
- **RBCK-004:** If manual smoke exposes a production-only storage-origin issue,
  stop deployment and preserve the strict proxy allowlist until the environment
  configuration is corrected.
