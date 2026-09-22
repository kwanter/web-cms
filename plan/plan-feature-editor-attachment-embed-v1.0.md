---
goal: File attachments (PDF/Office) in editor — pdf.js viewer & download cards on published pages
version: 1.0
date_created: 2026-09-21
status: Planned
upstream_spec: /spec/spec-feature-editor-attachment-embed.md
clarification_report: docs/audit/clarification-report-attachment-embed-2026-09-21.md
relevant_adr: docs/adr/0006-pdf-attachment-same-origin-proxy.md
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice", "frontend-editor", "proxy-route", "pdf"]
---

# Implementation Plan: File Attachments — PDF Viewer & Download Cards

## Integration Notes

- Single branch `feature/editor-attachment-embed` off latest `master`.
- No overlap with other active plans. Merge order: this branch only.
- Post-merge: release as 1.16.3 (VERSION bump + build + package) — see Final Gate.

## 1. Architectural Strategy & Task Graph

Foundations first (pure helpers + sanitizer allowlist, then the proxy route),
then the two consumer surfaces (editor insert, public upgrade wiring + pdf.js).

```mermaid
graph TD
    T1[Ticket-001: attachment helpers + sanitizer allowlist] --> T4[Ticket-004: public upgrade wiring + pdf.js]
    T2[Ticket-002: /api/attachment proxy route] --> T4
    T3[Ticket-003: editor insert dialog + chip CSS] --> T4
```

**Clarification resolutions folded in (mandatory):**
1. Sanitizer `'*'` allowlist += `data-file-name`, `data-file-size` + security-test
   extensions (Finding #1-B) — the ONLY sanitizer/purifier touch.
2. Proxy v1 ignores `Range`; graceful full-fetch degradation documented
   (Finding #2-A); 206 passthrough = follow-up candidate.
3. PDF detection = href extension only (`.pdf`, case-insensitive); empty link
   text falls back to the URL's last path segment (Finding #3).

**Deliberate RED-deviation notes:**
- Ticket-002 parity tests are expected GREEN immediately where they pin
  preserved behavior; RED is required only for the validation/refusal paths
  (400/403/502) which are NEW code.
- Ticket-004's pdf.js deep rendering is NOT unit-covered (manual/E2E smoke);
  the unit seam asserts the lazy boundary + container markup.

## 2. Requirements & Constraints

- **REQ-001/002** → Ticket-003 (dialog: Upload via `uploads/attachment` | URL;
  insert §4.2 markup after current block)
- **REQ-003** → Ticket-003 (canvas chip CSS `.wp-editor-canvas .wp-attachment`)
- **REQ-005/006, AC-004/005/009/010/011** → Ticket-001 (upgrade pass + cards) &
  Ticket-004 (screen wiring + lazy pdf.js)
- **REQ-007/008, AC-006/007/008** → Ticket-002 (proxy route)
- **SEC-001/003** → Ticket-002 (allowlist/traversal/CSP-safe worker) + Final Gate
- **SEC-002** → Ticket-001 (sanitizer allowlist += `data-file-name`,
  `data-file-size` + security-test assertions)
- **CON-001** → single new dependency `pdfjs-dist`, dynamically imported only in
  the viewer module (Ticket-004)
- **CON-002/003/004** → no backend changes; download attribute carries original
  name; Indonesian labels

## 3. Risks & Assumptions (Extracted from Spec)

- **ASSUMPTION-001**: proxy same-origin route (ADR-0006). (Risk: Medium |
  Verified in Ticket-002 tests)
- **ASSUMPTION-002**: editor v1 = CSS chip, no NodeView. (Risk: Low)
- **ASSUMPTION-003**: `data-file-size` informational. (Risk: Low)
- **RISK-001**: pdf.js worker setup under Next.js 16 + Turbopack — worker file
  must resolve same-origin. Mitigation: copy `pdf.worker.min.mjs` into
  `public/` at build (postinstall/script) or `GlobalWorkerOptions.workerSrc` to a
  versioned public path; verify via a unit seam (workerSrc assertion) + manual
  smoke. If worker fails, pdf.js falls back to main-thread (fake worker) — still
  renders, flagged in VERIFY.
- **RISK-002**: proxy buffering large files in memory — mitigate by returning the
  upstream `Response` body stream directly (no `await res.text()`).
- **RISK-003**: sanitizer security tests must be EXTENDED, not bypassed — the new
  attributes are asserted as ALLOWED alongside existing rejection cases.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: Foundations (pure helpers + sanitizer + proxy)

#### Ticket-001: Attachment helpers + sanitizer allowlist
- **Target Seam:** `frontend/src/lib/attachment.ts` — `parseAttachmentBlock`,
  `upgradeAttachmentBlocks`; `frontend/src/lib/sanitize-html.ts` allowlist
- **Upstream Ref:** Spec §4.1/§4.2, REQ-005, SEC-002, AC-002/004/005/010/011 | Clarification #1, #3
- **File Impact:** `lib/attachment.ts` (new), `lib/attachment.test.ts` (new),
  `lib/sanitize-html.ts` (+2 attrs), `lib/sanitize-html.security.test.ts` (extend) (Size S)
- [ ] **Step 1 (RED):** `attachment.test.ts`: (a) `sanitizeHtml` survives the §4.2
      markup (fails until allowlist extended); (b) `upgradeAttachmentBlocks` swaps a
      `div.wp-attachment` (pdf href) into viewer placeholder + download link
      (`/api/attachment/attachments/…`, `download="{name}"`); (c) non-pdf href →
      download card, no viewer placeholder; (d) name fallback from URL last
      segment; (e) images/galleries untouched (AC-010).
      Extend `sanitize-html.security.test.ts`: `data-file-name`/`data-file-size`
      ALLOWED; keep existing rejection cases green.
- [ ] **Step 2 (GREEN):** Implement `parseAttachmentBlock` (href/name/isPdf by
      `.pdf` extension, name fallback from URL) and `upgradeAttachmentBlocks`
      (DOM transform per §4.1). Extend sanitizer `'*'` allowlist with
      `data-file-name`, `data-file-size`.
- [ ] **Step 3 (VERIFY):** `npm run test -- attachment sanitize-html && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `feat(public): attachment block helpers + sanitizer data-file allowlist`

#### Ticket-002: `/api/attachment` same-origin proxy route
- **Target Seam:** `frontend/src/app/api/attachment/[...path]/route.ts` — `GET`
- **Upstream Ref:** Spec §4.1, REQ-007/008/009/010, SEC-001, AC-006/007/008 | ADR-0006
- **File Impact:** `route.ts` (new), `route.test.ts` (new) (Size S)
- [ ] **Step 1 (RED):** Route tests with mocked global fetch (upstream only):
      (a) `attachments/report.pdf` → 200, body streamed, `Content-Type: application/pdf`,
      `Content-Disposition: inline`; (b) `attachments/../.env` → 400, upstream NOT
      called; (c) `uploads/x.pdf` → 403, upstream NOT called; (d) upstream failure → 502;
      (e) `Range` header present → ignored gracefully (200 full body) — documented limitation.
- [ ] **Step 2 (GREEN):** Implement validation (`^attachments/[A-Za-z0-9._-]+$`,
      reject `..`), upstream fetch `${BACKEND_API_BASE_URL}/storage/${path}`,
      return upstream `Response` (stream body, passthrough Content-Type,
      `Content-Disposition: inline`, default `application/octet-stream`), 502 on
      upstream throw.
- [ ] **Step 3 (VERIFY):** `npm run test -- api/attachment && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `feat(public): same-origin attachment proxy route (ADR-0006)`

- [ ] **VERIFY PHASE 1:** Full suite + typecheck + lint.
- [ ] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation.

### Phase 2: Consumer Surfaces (editor + published rendering)

#### Ticket-003: Editor insert dialog + canvas chip
- **Target Seam:** `WpAttachmentInsertDialog` + "Insert file" toolbar button
- **Upstream Ref:** Spec §4.2, REQ-001/002/003/004, AC-001/003
- **File Impact:** `wp-attachment-insert-dialog.tsx` (new), `wp-attachment-insert-dialog.test.tsx` (new),
  `wp-inline-toolbar.tsx` (button + dialog wiring), `wp-block-canvas.tsx` (insert
  via existing insertContent path), `globals.css` (chip) (Size M)
- [ ] **Step 1 (RED):** Dialog test (mock `cms-admin-client` upload — allowed
      pattern): upload tab → POST `uploads/attachment` with a pdf → insert emits
      §4.2 markup via `onInsert`; URL tab → manual url+name; error message from API
      surfaced; submit disabled while uploading. Toolbar test: "Insert file" button
      opens the dialog (mirror `wp-media-insert-dialog` test approach).
- [ ] **Step 2 (GREEN):** Implement dialog (Upload/URL tabs) + toolbar button
      (`FileText`/`File` icon, label "Insert file") + `globals.css` chip styling for
      `.wp-editor-canvas .wp-attachment`.
- [ ] **Step 3 (VERIFY):** focused tests + full suite + typecheck + lint.
- [ ] **Step 4 (COMMIT):** `feat(editor): insert file attachments (pdf/office) via upload or URL`

#### Ticket-004: Public upgrade wiring + pdf.js viewer (lazy)
- **Target Seam:** `upgradeAttachmentBlocks` + `renderPdfViewers` invoked from
  `static-page-screen.tsx` / `news-detail-screen.tsx`
- **Upstream Ref:** Spec §4.1, REQ-005/006/007, AC-004/005/009 | ADR-0006
- **File Impact:** `lib/attachment.ts` (+`renderPdfViewers` lazy export),
  `static-page-screen.tsx`, `news-detail-screen.tsx`, `globals.css` (viewer/card),
  `attachment.test.ts` (extensions), `package.json` (+`pdfjs-dist`) (Size M)
- [ ] **Step 1 (RED):** Tests: (a) effect upgrades container with a pdf block →
      viewer placeholder + download link present, pdf.js dynamic module invoked
      with the placeholder + proxy src (vi.mock `pdfjs-dist` — external-lib
      boundary, allowed); (b) page without attachments → pdf.js module NOT
      imported (AC-009); (c) viewer/card labels + download attribute.
- [ ] **Step 2 (GREEN):** Implement `renderPdfViewers(container)` (dynamic
      `import("pdfjs-dist")`, render pages into the placeholder canvas,
      `GlobalWorkerOptions.workerSrc` → same-origin public path per RISK-001) and
      wire a `useEffect`+ref in both screens.
- [ ] **Step 3 (VERIFY):** full suite + typecheck + lint; **manual smoke** (listed
      for release): real PDF renders inline on `/halaman/…`; download button works;
      non-pdf shows card.
- [ ] **Step 4 (COMMIT):** `feat(public): pdf.js viewer + download cards for attachment blocks`

- [ ] **VERIFY PHASE 2 / FLOOR-GUARD GATE:** see §6.

## 5. Rollback / Recovery Plan

- **RBCK-001:** Each ticket = one atomic commit; revert individually. No DB changes.
- **RBCK-002:** If pdf.js integration collapses (RISK-001), revert Ticket-004 only —
  published pages then show the raw `a` link inside `.wp-attachment` (still
  functional download), because the markup is viewer-agnostic.
- **RBCK-003:** Proxy route is additive and public; revert = remove route file.

## 6. Final Floor-Guard Gate

- [ ] `cd frontend && npm run test && npm run typecheck && npm run lint && npm run check:client-boundary` — 0 failures.
- [ ] `cd backend && composer test` — 0 failures (no backend changes expected).
- [ ] `sanitize-html.security.test.ts` extended: new attributes ALLOWED + all
      previous rejection cases still green.
- [ ] Proxy route: allowlist tested (400/403/200/502); no raw client URL ever
      reaches upstream; no auth bypass (route is public by design — files are public).
- [ ] `pdfjs-dist` is the ONLY new dependency; loaded lazily (no chunk on clean pages).
- [ ] CSP headers unchanged and pdf.js worker loads from same origin (manual smoke
      + header check).
- [ ] AC-001…AC-011 traceable: AC-001→T3, AC-002→T1, AC-003→T3, AC-004/005/010/011→T1+T4,
      AC-006/007/008→T2, AC-009→T4, AC-007/008→T2.
