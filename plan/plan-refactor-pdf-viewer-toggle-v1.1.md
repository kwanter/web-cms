---
goal: Close post-review PDF Viewer Toggle correctness and contract gaps
version: 1.1
date_created: 2026-09-25
last_updated: 2026-09-26
status: Completed
tags: ["refactor", "clean-code", "architecture", "security", "tdd"]
upstream_review: c04829b2...227c18fa (post-remediation review)
upstream_spec: /spec/spec-feature-pdf-viewer-toggle.md
supersedes_plan: /plan/plan-refactor-pdf-viewer-toggle-v1.0.md (completed)
---

# Refactoring & Remediation Plan: PDF Viewer Toggle (follow-up)

## 1. Traceability: Requirements & Constraints

- **REQ-001:** The one-time marker backfill must process every `posts` row,
  including soft-deleted posts and pages, without changing unrelated markup.
  (Review: PDF-001; spec §3.2 REQ-006)
- **REQ-002:** Public post/page mapping must retain the default-enabled behavior
  when a response from an older backend omits `pdf_viewer_enabled`.
  (Review: PDF-002; spec §3.1 REQ-003 and §1 default behavior)
- **REQ-003:** Keep the docs-only OpenAPI schemas in sync with the shipped
  `PostResource` payload. (Review: SPEC-01; spec §3.1 REQ-003)
- **REQ-004:** Resolve the remaining `dry-run count` wording in REQ-006 without
  contradicting the approved DEC-1 automatic-migration decision. (Review:
  SPEC-02; spec §3.2 REQ-006)
- **TEST-001:** Pin page-preview exposure and migration behavior for soft-deleted
  rows and attribute-order variation. (Review: SPEC-03, PDF-001, PDF-003)
- **CON-001:** No new dependencies, authorization changes, or PDF byte-delivery
  changes. Preserve the completed v1.0 plan and its commits.
- **CON-002:** The migration `2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers.php`
  may already have run in a deployed environment. Do not rely on editing an
  already-applied migration to repair existing databases; use a new idempotent
  corrective migration.

## 2. Implementation Steps

> **Execution directive:** Execute phase by phase using strict RED-GREEN-VERIFY.
> Stop for user approval after every phase. Resolve TASK-101 before writing
> production code. Do not modify v1.0 or unrelated dirty/untracked files.
> Commit granularity ([Assumed / Auto-Resolved], clarify session 2026-09-26):
> one atomic commit per phase — Phase 1 after TASK-104, Phase 2 after TASK-205
> — mirroring the completed v1.0 plan's per-phase commit convention.

### Pre-Implementation Decision: REQ-006 Dry-Run Count

DEC-1 selected an automatic release migration with no manual operations gate;
it did not explicitly remove REQ-006's dry-run-count clause. Resolved by user
decision (2026-09-26, Option A): **preserve the dry-run-count requirement.**

- The corrective backfill ships with a read-only reporting seam that returns the
  number of rows still carrying eligible redundant markers. Seam shape resolved
  by user decision (2026-09-26): a count helper on the corrective migration
  class itself (e.g. `eligibleCount(): int`), invoked through the required
  migration instance exactly like the existing backfill test pattern
  (`require database_path(...)` then call the method); no separate artisan
  command or CLI surface.
- Reporting semantics resolved by user decision (2026-09-26, deploy-log
  option): `up()` writes the pre-mutation eligible count as a single
  `Log::info` line before mutating rows, so the dry-run count is recorded
  automatically in deploy logs; an idempotent re-run logs zero.
- Migration execution remains automatic and non-interactive per DEC-1; no
  manual operations gate is introduced.
- The count seam is idempotent-safe and mutates nothing.
- No operational gate is implemented; DEC-1 is not treated as superseding the
  count requirement.

### Implementation Phase 1: Backfill Completeness

- **GOAL-001:** Ensure the correction reaches legacy rows that the first
  migration's Eloquent soft-delete scope skipped, while preserving all other
  content.

| Task ID  | Description (Exact File Paths & TDD Steps) | Ref ID | Completed | Date |
| -------- | ------------------------------------------ | ------ | :-------: | :--: |
| TASK-101 | **DECISION (resolved 2026-09-26, user Option A):** Preserve REQ-006's dry-run count as a read-only reporting seam; keep migration execution automatic per DEC-1. See the resolved decision block above. | REQ-004 | [x] | 2026-09-26 |
| TASK-102 | **RED:** In `backend/tests/Feature/PdfEmbedBackfillMigrationTest.php`, add regression rows for a soft-deleted post with a legacy marker and a valid attachment tag where `data-pdf-embed="1"` precedes the `wp-attachment` class token. Assert both are corrected and marker text, explicit `"0"`, foreign markup, and unrelated bytes remain unchanged. Also pin the Option-A read-only count seam (migration-class count helper): it returns the number of eligible rows, mutates nothing, and drops to zero after a backfill run; assert `up()` logs the pre-mutation eligible count once (zero on an idempotent re-run). | REQ-001, REQ-004, TEST-001 | [x] | 2026-09-26 |
| TASK-103 | **GREEN:** Add a new idempotent corrective migration, e.g. `backend/database/migrations/2026_09_25_000003_backfill_remaining_pdf_embed_markers.php`, that queries all rows without the `SoftDeletes` global scope and removes the marker independent of attribute order while remaining bounded to qualifying `div.wp-attachment` start tags. Expose the Option-A read-only count helper alongside `up()` as a single eligible-row count method on the migration class (no separate artisan command); `up()` logs the pre-mutation eligible count as one log line before mutating. Keep the already-applied migration immutable. | REQ-001, REQ-004 | [x] | 2026-09-26 |
| TASK-104 | **VERIFY:** Run `cd backend && php artisan test --filter=PdfEmbedBackfillMigrationTest && composer test && ./vendor/bin/phpstan analyse --no-progress --memory-limit=1G && ./vendor/bin/pint --test`. Confirm the corrective migration is safe after the original migration and a second run is a no-op. Then commit Phase 1 as a single atomic commit. | - | [x] | 2026-09-26 |
| TASK-105 | **APPROVAL:** Stop and wait for explicit approval before Phase 2. | - | [x] | 2026-09-26 |

### Implementation Phase 2: Deploy-Skew Defaults and Contract Documentation

- **GOAL-002:** Preserve default viewer behavior for older public API payloads
  and document the current response contract.

| Task ID  | Description (Exact File Paths & TDD Steps) | Ref ID | Completed | Date |
| -------- | ------------------------------------------ | ------ | :-------: | :--: |
| TASK-201 | **RED:** Add mapper tests in `frontend/src/lib/cms-mappers/posts.test.ts` and `frontend/src/lib/cms-mappers/pages.test.ts` for payloads with the `pdf_viewer_enabled` field absent; assert `pdfViewerEnabled` defaults to `true`. Represent this legacy wire shape in the TypeScript boundary without suppressions. | REQ-002 | [x] | 2026-09-26 |
| TASK-202 | **GREEN:** Apply the explicit `?? true` fallback in `frontend/src/lib/cms-mappers/posts.ts` and `frontend/src/lib/cms-mappers/pages.ts`. Update the public API wire type in `frontend/src/lib/cms-types.ts` to model the field as optional only if needed to express legacy responses; keep backend contract assertions requiring the field on current responses. | REQ-002 | [x] | 2026-09-26 |
| TASK-203 | **RED/GREEN:** Add a signed page-preview contract assertion to `backend/tests/Feature/Api/V1/Contract/PublicPostContractTest.php` (or the focused preview contract test), then verify `pdf_viewer_enabled` is a boolean in the page preview payload. | TEST-001 | [x] | 2026-09-26 |
| TASK-204 | Update the `PostResource` response schema and its required-field list in both `backend/storage/api-specs/openapi.json` and `frontend/openapi.json`. Keep both docs-only copies structurally equivalent for the affected schema. | REQ-003 | [x] | 2026-09-26 |
| TASK-205 | **VERIFY:** Validate both OpenAPI files as JSON; run focused mapper/public-contract tests, then `cd frontend && npm run test && npm run typecheck && npm run lint` and the relevant backend contracts/Pint/PHPStan checks. Then commit Phase 2 as a single atomic commit. | - | [x] | 2026-09-26 |
| TASK-206 | **APPROVAL:** Stop and wait for explicit approval before any later phase or merge. | - | [x] | 2026-09-26 |

## 3. Structural Remedies & Alternatives

- **ALT-001 (PDF-001):** `DB::table('posts')` avoids Eloquent global scopes;
  alternatively use `Post::withTrashed()` for both selection and updates. The
  implementation must demonstrably include soft-deleted rows.
- **ALT-002 (SPEC-02):** A read-only count can preserve REQ-006 without adding a
  manual deploy gate. Removing the count from the spec is also viable but needs
  explicit product approval and a documented requirement update.
- **ALT-003 (SPEC-01):** Regenerate OpenAPI from an authoritative source only if
  the repo's established docs workflow supports it; otherwise make the minimal
  synchronized edits to the two docs-only JSON copies.
- **Deferred, non-blocking review findings:** stale-position validation for
  `setPdfEmbedOverride`, null coercion policy on the optional boolean, widening
  the `resolvePdfPresentation` input type, and duplicate worker-source test
  coverage (PDF-004 through PDF-007). Revisit only if implementation reveals
  these are required to close a concrete behavior gap.

## 4. Files Affected

- **FILE-001:** `backend/database/migrations/2026_09_25_000003_backfill_remaining_pdf_embed_markers.php`
  (new idempotent corrective migration)
- **FILE-002:** `backend/tests/Feature/PdfEmbedBackfillMigrationTest.php`
  (soft-delete, attribute-order, preservation, and idempotency regression tests)
- **FILE-003:** `frontend/src/lib/cms-mappers/{posts,pages}.ts` and matching tests
  (default-enabled fallback)
- **FILE-004:** `frontend/src/lib/cms-types.ts` (legacy payload optionality only
  if necessary for type-safe regression coverage)
- **FILE-005:** `backend/tests/Feature/Api/V1/Contract/PublicPostContractTest.php`
  or the existing page-preview contract test (page preview pin)
- **FILE-006:** `backend/storage/api-specs/openapi.json` and `frontend/openapi.json`
  (synchronized `PostResource` schema)
- **FILE-007:** `spec/spec-feature-pdf-viewer-toggle.md` only if TASK-101 selects
  the approved requirement-revision option

## 5. Rollback / Recovery Plan

- **RBCK-001:** Keep the original backfill migration unchanged. The corrective
  migration is idempotent; reverting its code does not restore markers already
  removed. The existing manual restore SQL remains the recovery path for
  content restoration if required.
- **RBCK-002:** Mapper fallbacks and OpenAPI updates can be reverted independently
  without schema or authorization changes.
- **RBCK-003:** Do not run, deploy, or publish migrations as part of plan
  authoring. Verify migration status and production rollout strategy in the
  implementation/release phase before execution.
