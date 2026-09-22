---
goal: Restore PDF Attachment Viewer and Working Attachment Download Links
version: 1.0
date_created: 2026-09-22
last_updated: 2026-09-22
status: "Verification Pending"
superseded_by: /plan/plan-refactor-attachment-viewer-v1.0.md
tags: ["bug-fix", "remediation", "patch", "tdd"]
---

# Introduction

![Status: Verification Pending](https://img.shields.io/badge/status-Verification%20Pending-orange)

Published PDF attachments currently appear as ordinary links and open a frontend
404 page instead of the PDF viewer or the attachment file. The failure begins in
the TipTap editor: `insertContent()` receives the semantic `div.wp-attachment`
markup, but no attachment node is registered in the editor schema, so TipTap
flattens the wrapper and persists only the inner anchor. The published upgrade
pass only searches for `div.wp-attachment`, therefore it never creates the
pdf.js viewer or rewrites the storage URL to the same-origin proxy. Non-PDF
download cards also retain the original storage URL and can fail on the frontend
origin.

This plan restores the attachment block at the editor serialization boundary,
keeps the existing sanitizer and proxy security contract unchanged, and proves
the regression with an automated test before production code is modified.

## 1. Requirements & Constraints (Fix Constraints)

- **REQ-001**: Inserted attachment markup must survive TipTap insertion and
  reloading as a `div.wp-attachment` block containing its link and metadata.
- **REQ-002**: Published PDF attachments must reach the existing
  `/api/attachment/attachments/{file}` same-origin proxy and render through the
  existing pdf.js viewer path.
- **REQ-003**: Published non-PDF attachments must expose a working download link
  and preserve the original file name.
- **CON-001**: The existing public content markup contract must remain stable:
  `div.wp-attachment`, `data-pdf-embed`, `data-file-name`, optional
  `data-file-size`, and `a[href]` remain the persisted structure.
- **CON-002**: Do not change backend routes, upload behavior, storage layout, or
  database schema. The purifier allowlist may be extended narrowly for the
  attachment metadata required by the persisted content contract.
- **CON-003**: Keep the existing proxy allowlist and SSRF/path traversal
  protections from ADR-0006 and `frontend/src/app/api/attachment/[...path]/route.ts`.
- **CON-004**: The PDF viewer remains lazy; pages without attachment blocks must
  not load pdf.js.
- **CON-005**: UI labels remain Indonesian; source code, tests, and this plan
  remain English.
- **CON-006**: Follow the repository's surgical-edit and architecture-map rules;
  update `docs/ARCHITECTURE.md` if a new public editor seam/module is added.

## 2. Implementation Steps (Prove-It Sequence)

> **Execution directive for `/tdd-write-code`:** Execute this plan phase by
> phase. Run the verification task at the end of each phase. After verification,
> stop for the explicit approval checkpoint before starting the next phase.

### Implementation Phase 1: Test Writing (Prove-It Regression Test)

- **GOAL-001:** Reproduce the editor serialization loss and the resulting
  published rendering failure with a failing automated regression test.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | --- | --- |
| TASK-001 | Add an editor-schema integration test using the same TipTap extensions as `WpBlockCanvas`; insert the canonical attachment markup and assert that the serialized HTML retains `div.wp-attachment`, `data-pdf-embed`, the file name/size, and `a[href]`. | REQ-001 | [x] | 2026-09-22 |
| TASK-002 | Add assertions that the retained PDF block is upgraded to a viewer placeholder whose `data-src` and download link use `/api/attachment/attachments/{file}`, and that a non-PDF block exposes a working download link. | REQ-002, REQ-003 | [x] | 2026-09-22 |
| TASK-003 | Run the focused frontend regression test. It **MUST FAIL (RED)** against the current editor schema because TipTap currently serializes the fixture as a paragraph containing only the anchor. Record the failure output in the implementation handoff. | - | [x] | 2026-09-22 |
| TASK-004 | **VERIFY:** Confirm the RED failure is caused by the missing attachment schema/node rather than a test fixture or environment problem. | - | [x] | 2026-09-22 |
| TASK-005 | **APPROVAL:** Stop and obtain explicit user approval before Phase 2. | - | [x] | 2026-09-22 |

### Implementation Phase 2: Minimal Root Cause Remediation

- **GOAL-002:** Register a minimal TipTap attachment block node and route all
  attachment download links through the existing proxy helper where applicable.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | --- | --- |
| TASK-006 | Add a focused TipTap attachment block extension (prefer a small reusable module under `frontend/src/components/cms/wp-editor/`) that parses `div.wp-attachment`, preserves `data-pdf-embed`, `data-file-name`, optional `data-file-size`, and inline link content, and renders the same semantic HTML. | REQ-001, CON-001 | [x] | 2026-09-22 |
| TASK-007 | Register the attachment extension in `WpBlockCanvas` before content is parsed or inserted; leave existing StarterKit link behavior and other editor block extensions unchanged. | REQ-001, CON-002 | [x] | 2026-09-22 |
| TASK-008 | Update the published attachment upgrade path so non-PDF download links also use the same-origin proxy for `/storage/attachments/...` URLs, while preserving external URLs and existing allowlist behavior. | REQ-003, CON-003 | [x] | 2026-09-22 |
| TASK-009 | Keep the existing PDF proxy URL, pdf.js lazy import, worker path, and fallback message intact; do not introduce a direct browser fetch to the backend origin. | REQ-002, REQ-004, CON-003 | [x] | 2026-09-22 |
| TASK-010 | **VERIFY:** Run the Phase 1 regression test. It **MUST PASS (GREEN)**, proving the persisted block survives editor serialization and the published links target the proxy. | - | [x] | 2026-09-22 |
| TASK-011 | **VERIFY:** Run the focused attachment, sanitizer, and proxy route tests; verify path traversal and upstream-failure cases remain unchanged. | CON-002, CON-003 | [x] | 2026-09-22 |
| TASK-012 | **APPROVAL:** Stop and obtain explicit user approval before Phase 3. | - | [x] | 2026-09-22 |

### Implementation Phase 3: Regression and Release Verification

- **GOAL-003:** Demonstrate that the fix does not regress unrelated editor or
  public rendering behavior.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | --- | --- |
| TASK-013 | Run the complete frontend test suite, typecheck, lint, and client-boundary checks. | CON-002, CON-004 | [x] | 2026-09-22 |
| TASK-014 | Run the relevant backend contract/purifier tests to confirm no backend or sanitizer behavior changed. | CON-002 | [x] | 2026-09-22 |
| TASK-015 | Run the frontend production validation/build checks required by the repository, including the PDF worker copy and security/header checks where available. | CON-003, CON-004 | [x] | 2026-09-22 |
| TASK-016 | Perform a manual smoke check with a real uploaded PDF and a non-PDF attachment: open a published page, confirm inline PDF rendering, download the original file, and confirm an image/gallery adjacent to the attachment remains intact. | REQ-002, REQ-003 | [ ] | |
| TASK-017 | Update `docs/ARCHITECTURE.md` only if the implementation introduces a new editor module or public test seam, then verify the documentation diff is limited to the new seam. | CON-006 | [x] | 2026-09-22 |
| TASK-018 | **VERIFY:** Review the final diff for scope, run the required checks again after any documentation-only change, and record all results. | - | [x] | 2026-09-22 |
| TASK-019 | **APPROVAL:** Stop for explicit user approval before merging, deploying, or publishing the fix. | - | [ ] | |

Local HTTP smoke on 2026-09-22 passed against the built standalone app with
temporary upstream files: PDF and DOCX returned `200`, PDF returned inline
content type/disposition, nested paths returned `403`, and query strings
returned `400`. Production upload/viewer smoke remains pending deployment.

## 3. Rollback Strategy

- **RBCK-001:** Revert the attachment node registration and its focused tests,
  restoring the previous `WpBlockCanvas` extension list.
- **RBCK-002:** Revert the non-PDF proxy-link adjustment in
  `frontend/src/lib/attachment.ts` if it affects externally hosted attachment
  URLs; preserve the existing PDF proxy behavior unless the route itself is
  shown to be faulty.
- **RBCK-003:** Redeploy the last known-good frontend artifact and verify that
  ordinary links, images, galleries, and existing published content still load.
- **RBCK-004:** Do not delete uploaded files or alter `media_files`; rollback is
  limited to frontend code and the generated release artifact.

## 4. Dependencies

- **DEP-001:** No new dependency is expected. The existing `pdfjs-dist`
  dependency and worker-copy script remain in use.
- **DEP-002:** The existing same-origin proxy route and `BACKEND_API_BASE_URL`
  configuration must remain available in the target deployment.
- **DEP-003:** Existing attachment specification and ADR-0006 remain the
  governing content and proxy contracts.

## 5. Files Affected

- **FILE-001:** `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx` —
  register the attachment block extension.
- **FILE-002:** `frontend/src/components/cms/wp-editor/wp-attachment-node.ts`
  (new, if extraction is used) — define the minimal TipTap attachment node and
  its HTML attribute mapping.
- **FILE-003:** `frontend/src/components/cms/wp-editor/wp-attachment-node.test.ts`
  (new, if extraction is used) — prove parse/render round-tripping at the editor
  schema seam.
- **FILE-004:** `frontend/src/lib/attachment.ts` — ensure attachment download
  links use the proxy for local storage paths while preserving external URLs.
- **FILE-005:** `frontend/src/lib/attachment.test.ts` — extend published PDF and
  non-PDF URL assertions.
- **FILE-006:** `frontend/src/components/cms/wp-editor/wp-block-canvas.test.tsx`
  (new, if the integration seam remains in the canvas) — prove insertion and
  serialization with the actual canvas extension set.
- **FILE-007:** `frontend/src/components/cms/wp-editor/wp-editor-state.ts` —
  include attachment blocks in the editor outline and selected-block labeling.
- **FILE-008:** `frontend/src/components/cms/wp-editor/wp-editor-state.test.ts` —
  cover attachment labels and outline entries.
- **FILE-009:** `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.tsx`
  — whitespace-only import grouping correction required by the full lint gate.
- **FILE-010:** `docs/ARCHITECTURE.md` — record the new editor module and test seam.

No backend route, migration, upload endpoint, proxy route, or storage file is
expected to change. The attachment purifier allowlist and its regression test
are covered by the superseding refactoring plan.

## 6. Testing Strategy & Edge Cases

- **TEST-001:** The RED regression test must fail before the node is registered;
  a test that passes on the current code does not prove the reported bug.
- **TEST-002:** Round-trip absolute backend storage URLs and relative
  `/storage/attachments/...` URLs; both must produce the same proxy path for
  local attachments.
- **TEST-003:** Preserve case-insensitive `.PDF` detection and original file
  names, including spaces and HTML-sensitive characters.
- **TEST-004:** Verify optional `data-file-size` survives when present and is
  omitted safely when absent.
- **TEST-005:** Verify non-PDF attachments do not trigger pdf.js loading and
  still render a download card.
- **TEST-006:** Verify external URLs are not rewritten to the local proxy.
- **TEST-007:** Verify sanitizer survival, proxy traversal rejection, upstream
  failure handling, and existing image/gallery rendering remain unchanged.
- **TEST-008:** Manual browser smoke test must use both a newly uploaded file and
  a previously stored attachment to catch serialization and deployment-path
  differences.

## 7. Risks & Assumptions

- **RISK-001:** Existing content saved before this fix may already contain a
  flattened anchor and cannot be reconstructed into an attachment block without
  a separate content migration. The fix must guarantee newly inserted and
  subsequently edited attachments; migration is out of scope.
- **RISK-002:** TipTap schema changes can affect block selection or deletion. The
  integration test must cover insertion, reload, selection, and deletion behavior
  at the editor seam before release.
- **RISK-003:** Some manually supplied URLs may not be backend storage URLs. The
  proxy helper must rewrite only the existing `/storage/attachments/` pattern and
  leave external URLs untouched.
- **RISK-004:** The browser smoke test depends on a reachable backend storage
  origin and correctly configured `BACKEND_API_BASE_URL`; a failed environment
  check must be reported separately from an application regression.
- **ASSUMPTION-001:** The existing attachment specification's semantic markup
  remains the canonical persisted contract; no content migration is required for
  this bug fix.
- **ASSUMPTION-002:** The existing proxy route is functionally correct, as its
  focused tests currently pass; this plan does not redesign or broaden its
  allowlist.
