---
goal: Implement the attachment library picker (two-mode scans) with inline
  video/audio playback and a Range-forwarding same-origin proxy
version: 1.0
date_created: 2026-09-22
status: In progress — Phase 2 complete (2026-09-23)
upstream_spec: /spec/spec-feature-editor-attachment-library-picker.md (v1.2)
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice", "frontend-only"]
---

# Implementation Plan: Attachment Library Picker + Inline Media Players

Spec of record: `spec/spec-feature-editor-attachment-library-picker.md` v1.2
(clarified 2026-09-22, readiness 100/100 — see the v2 clarification report in
`docs/audit/`).
Decisions of record: player failure degrades to fallback card (Decision 1);
foreign-origin URLs render as download cards, never players (Decision 2).
Scope guard: frontend only — no `backend/`, no `MediaLibraryBrowser` change,
no new dependency, upload `accept` list unchanged.

## 1. Architectural Strategy & Task Graph

```mermaid
graph TD
    T1[Ticket-001: Allowlist module] --> T2[Ticket-002: Proxy + helper]
    T2 --> T3[Ticket-003: Range forwarding]
    T2 --> T4[Ticket-004: Library tab two-mode picker]
    T2 --> T5[Ticket-005: Inline player rendering]
    T3 --> T6[Ticket-006: Browser E2E + Floor-Guard]
    T4 --> T6
    T5 --> T6
```

Strategy notes:

- Bottom-up: the shared allowlist module is the prefactoring seam ("make the
  change easy"); the route and the client helper consume it in Ticket-002 so
  the patterns can never drift (REQ-005).
- Each ticket ends user-observable: Ticket-002 already lets a manually
  inserted library PDF play end-to-end; Ticket-004 delivers no-reupload
  picking; Ticket-005 delivers inline playback.
- Ticket-003 is independent of Ticket-004/005 after Ticket-002 and may be
  executed in either order within Phase 2.

## 2. Requirements & Constraints

- **REQ-001/002/003**: dialog Media Library tab, two scoped scans, mapping —
  Ticket-004.
- **REQ-004 (AC-012 via Ticket-005)**: library PDF renders through the
  viewer — Ticket-002 (+ the existing paginated viewer from 1.17.0).
- **REQ-005/SEC-001/002/003**: shared allowlist + rejection ordering —
  Ticket-001/002.
- **REQ-008/SEC-004/AC-018/019/023**: Range forwarding + header passthrough —
  Ticket-003.
- **REQ-007/009/010/AC-016/017/020/021/022/024**: players, fallback,
  foreign-origin card — Ticket-005.
- **CON-001**: no backend changes. **CON-002**: stored-markup contract
  (`data-pdf-embed` becomes PDF-only for new content). **CON-003**: existing
  `attachments/…` keeps resolving (superset + dotfile hardening). **CON-004**:
  no new dependency.

## 3. Risks & Assumptions (extracted from Spec)

- **ASSUMPTION-001**: `MediaLibraryBrowser` is reused unmodified
  (single-select) (Risk: Low | Verified in Ticket-004).
- **ASSUMPTION-002**: library `file.url` may be relative or absolute; the
  helper handles both (Risk: Low | Verified in Ticket-002).
- **RISK-001**: KL-001 — trash + 30-day purge can kill published media; no
  usage tracking in this feature (Risk: Medium | accepted; verification note
  in Ticket-006).
- **RISK-002**: KL-004 — format support is browser-dependent; the REQ-009
  error fallback is the primary contract (Risk: Medium | Ticket-005 tests it,
  Ticket-006 exercises it).
- **RISK-003**: edge (Cloudflare) behaviour on ranged proxied responses is
  unverifiable locally (Risk: Low | live checklist, Ticket-006 handoff).
- **RISK-004**: pdf.js switches to ranged transport once `Accept-Ranges` is
  announced (Risk: Low | expected improvement; Ticket-006 measures page-1
  render time of the 610-page PDF).

## 4. Tracer-Bullet Implementation Slices

### Phase 1: MVP Core Slice — the proxy reaches the library

#### Ticket-001: Shared allowlist module

- **Target Seam:** `ATTACHMENT_PROXY_*` exports
  (`frontend/src/lib/attachment-proxy-allowlist.ts`).
- **Upstream Ref:** Spec §4.1 | REQ-005 | ADR-0007.
- **File Impact:** `frontend/src/lib/attachment-proxy-allowlist.ts` (new),
  `frontend/src/lib/attachment-proxy-allowlist.test.ts` (new) (Size S).
- [x] **Step 1 (RED):** Unit tests asserting the acceptance/rejection matrix:
  accepts `attachments/report.pdf` and multi-segment
  `media/aB3xY9zQ/2026/09/laporan.pdf`; rejects `attachments/.env`,
  `media/a/./x.pdf`, `posts/x`, `livewire-tmp/x`, empty path; the
  `/storage/`-anchored pattern mirrors both; single source of truth exports
  (`ATTACHMENT_PROXY_SEGMENT`, `ATTACHMENT_PROXY_ROOTS`,
  `ATTACHMENT_PROXY_PATH_PATTERN`, `ATTACHMENT_PROXY_STORAGE_PATH_PATTERN`).
- [x] **Step 2 (GREEN):** Implement the pure constants exactly per Spec §4.1
  (no side effects, importable from server route and client bundles).
- [x] **Step 3 (VERIFY):** `npx vitest run
  src/lib/attachment-proxy-allowlist.test.ts`, `npm run typecheck`,
  `npm run lint`.
- [x] **Step 4 (COMMIT):** `feat(attachment): add shared proxy allowlist module`

#### Ticket-002: Proxy route + client helper consume the allowlist

- **Target Seam:** `GET /api/attachment/[...path]` handler and
  `attachmentProxyUrl()` (`frontend/src/lib/attachment.ts`).
- **Upstream Ref:** Spec §4.3 | REQ-004/005 | SEC-001/002/003 | ADR-0007.
- **File Impact:** `frontend/src/app/api/attachment/[...path]/route.ts`,
  `frontend/src/app/api/attachment/[...path]/route.test.ts`,
  `frontend/src/lib/attachment.ts`, `frontend/src/lib/attachment.test.ts`
  (Size M).
- [x] **Step 1 (RED):** Route tests — `media/…` streams like `attachments/…`
  (AC-007/008); traversal `media/../.env` → 400 with **no upstream fetch**
  (AC-009); foreign roots (`posts/x`, `livewire-tmp/x`) → 403 (AC-010);
  dot segments (`attachments/.env`, `media/a/./x.pdf`) → 403 (AC-011).
  Helper tests — relative and absolute backend `media/…` URLs rewrite to the
  proxy (AC-004/005); foreign origin / query / fragment unchanged (AC-006).
- [x] **Step 2 (GREEN):** Route handler replaces its local regex with
  `ATTACHMENT_PROXY_PATH_PATTERN`, keeping the 400-before-403 ordering;
  `attachment.ts` replaces `LOCAL_ATTACHMENT_PATH` with
  `ATTACHMENT_PROXY_STORAGE_PATH_PATTERN`.
- [x] **Step 3 (VERIFY):** Focused run per Spec §7 plus `npm run test`,
  `npm run typecheck`, `npm run lint`, `npm run check:client-boundary`.
- [x] **Step 4 (COMMIT):** `feat(attachment): proxy media/ library files
  through the shared allowlist`

- [x] **VERIFY PHASE 1:** Focused suites + full `npm run test` green.
- [ ] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation before
  proceeding to Phase 2.

#### Phase 1 execution evidence (2026-09-22)

- Commits: Ticket-001 = `71e3a843`, Ticket-002 = `1b6a81b7` (branch
  `feature/attachment-library-picker`).
- Ticket-001 RED: import-resolution failure (module did not exist) — the
  expected reason. GREEN: 21/21 allowlist matrix tests pass.
- Ticket-002 RED: 5 failures for the expected reasons (media/… still 403;
  `attachments/.env` still proxied; nested/relative/absolute media rewrites
  missing) with all prior guards green (42 passed).
- VERIFY: focused 47/47; full suite **681/681 (85 files)**; typecheck 0
  errors; lint clean; client-boundary OK. Existing-behaviour guards kept
  (traversal 400, uploads/space/livewire-tmp 403, foreign-origin unchanged).
- Design documents (spec v1.2, ADR-0007/0008, clarification + consistency
  audit reports, `CONTEXT.md`) remain intentionally uncommitted pending the
  operator's commit decision; the plan itself is untracked until the feature
  completes.

### Phase 2: Core Experience — pick from the library, play inline

#### Ticket-003: Range forwarding in the proxy

- **Target Seam:** `GET /api/attachment/[...path]` handler.
- **Upstream Ref:** Spec §4.3 | REQ-008/SEC-004 | AC-018/019/023 | ADR-0008.
- **File Impact:** `frontend/src/app/api/attachment/[...path]/route.ts`,
  `frontend/src/app/api/attachment/[...path]/route.test.ts` (Size S).
- [x] **Step 1 (RED):** With `Range: bytes=0-99` the upstream `fetch` init
  carries exactly the `Range` header and the returned `Response` is the
  upstream 206 with `Content-Range`/`Accept-Ranges`/`Content-Length`
  (AC-018); with no `Range`, upstream 200 carries `Content-Length`/
  `Accept-Ranges` when present (AC-023); upstream answering 200 to a ranged
  request passes through unchanged — no fabricated 206 (AC-019); assertion
  that no other client header is forwarded (SEC-004).
- [x] **Step 2 (GREEN):** Forward `request.headers.get("range")` via the
  fetch `headers` init; select and pass through the upstream status and the
  named headers; keep `Content-Disposition: inline`.
- [x] **Step 3 (VERIFY):** Focused route tests + `npm run test`,
  `npm run typecheck`, `npm run lint`.
- [x] **Step 4 (COMMIT):** `feat(attachment): forward Range through the proxy
  for media seeking`

#### Ticket-004: Media Library tab — two-mode picker

- **Target Seam:** `WpAttachmentInsertDialog` component.
- **Upstream Ref:** Spec §4.2 | REQ-001/002/003 | AC-001/002/003/015.
- **File Impact:**
  `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.tsx`,
  `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.test.tsx`
  (Size M).
- [x] **Step 1 (RED):** Component tests — tab list renders Upload / Media
  Library / URL in a 3-column grid (AC-001); opening the Media Library tab
  mounts `MediaLibraryBrowser` with `filterType="document"` and title
  "Pilih berkas", with zero `adminList` calls while closed (AC-002); the type
  selector re-scans with `type=video` (AC-015); selecting a file calls
  `onInsert` with `{ url, name: original_name, size, mime_type }` and closes
  (AC-003).
- [x] **Step 2 (GREEN):** Add the third tab, the **Berkas & Audio / Video**
  selector state, the `MediaLibraryBrowser` mount (per Spec §4.2), and
  `fileToAttachmentValue()` mirroring `fileToImageValue()`.
- [x] **Step 3 (VERIFY):** Dialog tests + `npm run test`, typecheck, lint,
  `npm run check:client-boundary`.
- [x] **Step 4 (COMMIT):** `feat(attachment): pick library files in the
  insert dialog`

#### Ticket-005: Published rendering dispatch — inline players

- **Target Seam:** `upgradeAttachmentBlocks()` / `attachmentHtml()`.
- **Upstream Ref:** Spec §4.5 | REQ-006/007/009/010 | CON-002 |
  AC-012/013/016/017/020/021/022/024 | ADR-0008.
- **File Impact:** `frontend/src/lib/attachment.ts`,
  `frontend/src/lib/attachment.test.ts`,
  `frontend/src/app/globals.css` (player framing per DESIGN.md) (Size M).
- [x] **Step 1 (RED):** Tests — `video/mp4` renders `<video controls
  preload="metadata">` with the proxy URL + download link (AC-016);
  `audio/mpeg` renders `<audio controls>` (AC-017); foreign-origin URL renders
  the download card with no media element (AC-022); media `error` event
  degrades to fallback message + download link, no unhandled rejection
  (AC-021); `.docx` still card-only (AC-020); `media/…` PDF block targets the
  proxy URL (AC-012); players carry `aria-label` (file name) + size meta line
  (AC-024); `attachmentHtml()` emits `data-pdf-embed` only for PDFs (CON-002).
- [x] **Step 2 (GREEN):** Dispatch in `upgradeAttachmentBlocks()` by
  `parseAttachmentBlock()` mime (`video/*`, `audio/*`, else card); reuse
  `showPdfFallback()` and `appendAttachmentMeta()`; make `data-pdf-embed`
  emission conditional on PDF; add scoped player styles next to the existing
  attachment rules.
- [x] **Step 3 (VERIFY):** `npx vitest run src/lib/attachment.test.ts` + full
  suite, typecheck, lint, `npm run check:client-boundary`.
- [x] **Step 4 (COMMIT):** `feat(attachment): play video and audio inline on
  published pages`

- [x] **VERIFY PHASE 2:** Full `npm run test`, typecheck, lint,
  client-boundary — 0 failures.
- [ ] **APPROVAL PHASE 2:** 🛑 Stop and wait for user confirmation.

#### Phase 2 execution evidence (2026-09-22/23)

- Commits: Ticket-003 = `02ef5aae`, Ticket-004 = `922dc4a1`, Ticket-005 =
  `fa355788`.
- Ticket-003 RED: AC-018/AC-023 failed (Range not forwarded, no header
  announcement); AC-019 passed as a guard. GREEN: upstream status and
  `Content-Range`/`Accept-Ranges`/`Content-Length` passthrough; `Range` is
  the only forwarded client header (SEC-004). 14/14 route tests.
- Ticket-004 RED: AC-001/002/003/015 failed (no third tab, no picker).
  GREEN: 3-column tabs, Berkas & Audio / Video selector, `fileToAttachmentValue`,
  zero `adminList` calls before the picker opens. 8/8 dialog tests. Note: the
  scope selector is chosen before opening the modal picker (the browser is a
  modal dialog — switching scope while it is open would need a
  `MediaLibraryBrowser` change, which is out of scope).
- Ticket-005 RED: AC-016/017/021/CON-002 failed; AC-012/020/022 passed as
  guards. GREEN: MIME-dispatched players (video `preload="metadata"`, audio),
  `aria-label` + size meta, foreign-origin card, error → fallback card,
  `data-pdf-embed` PDF-only emission, idempotency via the skip selector,
  player framing styles. 43/43 attachment tests.
- VERIFY PHASE 2: full suite **695/695 (85 files)**, typecheck 0 errors
  (caught and fixed a wrong `AdminMediaFile` import the runtime suite could
  not see), lint clean after import-order fixes, client-boundary OK.

### Phase 3: Verification & Hardening

#### Ticket-006: Browser end-to-end + Floor-Guard final gate

- **Target Seam:** dev server (`127.0.0.1`, isolated port) + real Chrome via
  the CDP harness pattern (`.playwright/pdf-pagination-browser.mjs` —
  gitignored, reused).
- **Upstream Ref:** Spec §5 live behaviours | KL-001/004 | RISK-003/004.
- **File Impact:** none tracked (scratch harness under gitignored
  `.playwright/`) (Size S).
- [ ] **Step 1 (SETUP):** Upload a small mp4 + mp3 (and keep the 610-page PDF)
  into the dev Media Library; insert one video, one audio, one library PDF via
  the new picker; publish the draft.
- [ ] **Step 2 (VERIFY-BROWSER):** Real-Chrome assertions — initial render
  shows the paginated PDF viewer unchanged; video/audio play inline with the
  download link below; seek works (ranged requests observed); player error
  path degrades to the fallback card; no horizontal overflow at 390px;
  touch targets ≥ 44px; no page exceptions.
- [ ] **Step 3 (VERIFY-GATES):** `npm run test` (0 failures), `npm run
  typecheck`, `npm run lint`, `npm run check:client-boundary`,
  `npm run budget:status` (no unexplained growth).
- [ ] **Step 4 (COMMIT):** No code changes expected; commit only
  verification-driven fixes if any surface (each as its own focused commit).
- [ ] **APPROVAL PHASE 3:** 🛑 Stop — present evidence; release (VERSION bump,
  `build:release`, packaging, operator upload) is a separate approved flow,
  outside this plan's executor scope.

## 5. Rollback / Recovery Plan

- **RBCK-001:** Frontend-only change set — `git revert` the offending ticket
  commit(s) and rebuild; no migrations, no data changes.
- **RBCK-002:** If a deployed regression is found post-release, restore the
  previous frontend artifact (current: `web-cms-1.17.0`) per
  `ops/CPANEL_DEPLOYMENT.md` §4 and restart the Node.js app.
- **RBCK-003:** The allowlist widening is additive; reverting Ticket-002
  restores the exact previous patterns (existing `attachments/…` behaviour is
  a strict subset).

## 6. Final Floor-Guard Gate

- [ ] All unit, component, and route tests pass with 0 failures
      (`npm run test`).
- [ ] `npm run typecheck`, `npm run lint`, `npm run check:client-boundary`
      exit 0.
- [ ] Coverage thresholds per `CONSTRAINTS.md` maintained (no coverage drop
      from touched files).
- [ ] Zero suppressions (`@ts-ignore`, `eslint-disable`, `.skip`, deleted
      assertions) introduced.
- [ ] No `backend/` file touched; `MediaLibraryBrowser` untouched; upload
      `accept` list unchanged.
