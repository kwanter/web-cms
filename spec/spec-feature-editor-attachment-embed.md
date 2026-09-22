---
title: File Attachments in Editor — PDF Viewer & Download Cards on Published Pages
version: 1.0
date_created: 2026-09-21
status: Draft
upstream_prd: none (user brief; PRD bypassed per AGENTS.md policy)
target_plan: /plan/plan-refactor-attachment-viewer-v1.0.md
relevant_adr: docs/adr/0006-pdf-attachment-same-origin-proxy.md
---

# Technical Specification: File Attachments — PDF Viewer & Download Cards

## 1. Purpose & Scope

Allow editors to insert **document files** (PDF, Word, Excel, PowerPoint) into
post/page content, and have published pages render:

- **PDF** → an inline **PDF viewer** (pdf.js) with a download button.
- **Non-PDF** (doc/docx/xls/xlsx/ppt/pptx/…) → a styled **download card**.

Verified codebase reality (2026-09-21):

- `POST /api/v1/admin/uploads/attachment` **already exists** and accepts
  `pdf,doc,docx,xls,xlsx,ppt,pptx,zip,rar,7z,txt,csv` + images/media
  (`AllowedUploads::rules('attachment')`, max 51200 KB), stores under
  `attachments/`, records a `MediaFile`, and returns
  `{ url, name, size, mime_type }`. **No backend endpoint work is needed.**
- The frontend sanitizer (`lib/sanitize-html.ts`) already allows, on **every**
  element: `class`, `id`, `title`, `style`, **`data-pdf-embed`** — plus `div` and
  `a[href|target|title|rel|class|style]`. The attachment markup below therefore
  survives sanitization **without any sanitizer/purifier change** (assert by test).
- Published pages render post/page content inside `.article-body`
  (`static-page-screen.tsx`, `news-detail-screen.tsx`) via `sanitizeHtml(bodyHtml)`.

### 1.1 Out of Scope

- Office documents inline preview (docx/xlsx/pptx always render as download cards).
- PDF thumbnails, text search inside PDF, page picker.
- New/changed backend endpoints, storage layout, or upload size limits (50 MB cap
  stands).
- Editor-side rich preview of the PDF inside the canvas (v1 shows a file chip —
  see ASSUMPTION-002).
- Mobile native app targets.

### 1.2 Open Questions & Assumptions

- **ASSUMPTION-001** (architectural, see ADR-0006): PDF bytes reach pdf.js through
  the same-origin proxy route `/api/attachment/{path}` (ADR-0006) — not directly
  from the backend storage origin.
- **ASSUMPTION-002**: v1 renders attachments in the editor canvas as a styled
  file-chip via CSS only (no custom TipTap NodeView). Selection/deletion work like
  any block content.
- **ASSUMPTION-003**: file `size` from the upload response is stored in the block
  markup as a `data-*` attribute for display; it is informational only.
- **CLARIFICATION RESOLVED:** PDF viewer = bundled **pdf.js** (user decision,
  2026-09-21) — this is an approved deviation from the repo's zero-new-dependency
  convention.

## 2. Definitions & Domain Model (Aligned with `CONTEXT.md`)

- **Attachment block**: A `div.wp-attachment` inside `contentHtml` referencing one
  uploaded document. The unit of insertion, selection, and published rendering.
  Distinct from `Editor Block` (any top-level node) — an attachment block IS an
  editor block; the glossary entry covers the general concept.
- **PDF viewer**: The pdf.js-driven inline renderer shown for
  `application/pdf` attachments.
- **Download card**: The styled download UI shown for non-PDF attachments.
- **Relevant ADRs:** `docs/adr/0006-pdf-attachment-same-origin-proxy.md`.

## 3. Requirements, Constraints & Guidelines

### Editor (authoring)

- **REQ-001**: The editor provides an **"Insert file"** control (toolbar button
  beside "Image") opening an attachment dialog with two tabs: **Upload** (file
  picker → `POST /api/v1/admin/uploads/attachment`, pdf/office extensions,
  ≤ 50 MB) and **URL** (manual entry of an existing attachment URL + file name).
- **REQ-002**: Inserting produces exactly this markup (attribute order free):
  `<div class="wp-attachment" data-pdf-embed="1" data-file-name="{name}" data-file-size="{size}" data-file-mime="{mime_type}"><a href="{url}">{name}</a></div>`
  and places it as a new block after the current block.
- **REQ-003**: The editor canvas visually renders `.wp-attachment` as a file chip
  (document icon + name) via CSS only.
- **REQ-004**: The dialog surfaces upload errors verbatim (message from the API)
  and disables submission while uploading.

### Published rendering

- **REQ-005**: Both published renderers (`static-page-screen`,
  `news-detail-screen`) run an **upgrade pass** over their rendered
  `.article-body` container that replaces each `div.wp-attachment` with:
  - **PDF** (href ends `.pdf`, case-insensitive, or mime pdf) →
    `PdfAttachmentViewer` (pdf.js inline render) **plus** a visible Download button.
  - **Non-PDF** → `FileDownloadCard` (document icon, file name, download button).
- **REQ-006**: The pdf.js viewer and its worker load **lazily** (dynamic import);
  pages without attachment blocks must not download pdf.js chunks.
- **REQ-007**: PDF bytes are fetched **same-origin** through
  `GET /api/attachment/{path}` (ADR-0006) — the viewer never fetches the backend
  origin directly.

### Proxy route

- **REQ-008**: `GET /api/attachment/{path}` allows only paths matching
  `^attachments/[A-Za-z0-9._-]+$`; anything else → `403`. Path containing `..`
  or failing the charset → `400`.
- **REQ-009**: Happy path: server-side fetch of
  `${BACKEND_API_BASE_URL}/storage/${path}`; response streams the body with the
  upstream `Content-Type` (default `application/octet-stream`) and
  `Content-Disposition: inline`; upstream failure → `502`.
- **REQ-010**: The route is registered as public (no auth) — attachment files are
  already public storage assets.

### Constraints & security

- **SEC-001** (SSRF/traversal): the proxy accepts ONLY a literal `attachments/`
  prefix + safe filename charset; `..` sequences, nested paths, and query strings
  are rejected before any fetch. Upstream URL is built from the allowlisted path
  only — never from raw client input.
- **SEC-002**: `sanitize-html` and the backend purifier must allow only the
  attachment structural attributes (`data-pdf-embed`, `data-file-name`,
  `data-file-size`, and `data-file-mime`) needed by the persisted contract. Tests
  must assert the markup survives both frontend sanitization and backend post-save
  purification without broadening unrelated HTML permissions.
- **SEC-003**: pdf.js must run with the worker loaded from the same origin; no
  CSP relaxation (`script-src`/`worker-src` remain `'self'`-based). Verify the
  built security headers still pass the header audit.
- **CON-001**: New dependency **`pdfjs-dist`** — approved deviation (user decision
  2026-09-21). Loaded lazily only via the viewer component.
- **CON-002**: No backend route/model/config changes.
- **CON-003**: `download` attribute on viewer/card buttons must carry the original
  file name.
- **CON-004**: UI labels Indonesian; code/tests English.

## 4. Interfaces & Data Contracts

### 4.1 Component & Route Contracts

```typescript
// frontend/src/lib/attachment.ts — pure helpers (unit-testable)
export type WpAttachment = {
  url: string;      // absolute or /storage/attachments/... href
  name: string;     // link text / data-file-name
  size?: number;    // data-file-size in bytes
  mimeType?: string; // data-file-mime from the upload response
  isPdf: boolean;   // true when href ends with .pdf or mimeType is application/pdf
};

export function parseAttachmentBlock(block: HTMLElement): WpAttachment | null;
export function upgradeAttachmentBlocks(container: HTMLElement): void;
// finds div.wp-attachment within container, swaps content for:
//   PDF  -> <div class="wp-attachment-viewer" data-src=... data-name=...>
//           + <a class="wp-attachment-download" href={proxyUrl} download={name}>
//   else -> <div class="wp-attachment-card">...<a download href={proxyUrl|href}>
// proxyUrl = `/api/attachment/${path}` where path = href pathname minus /storage/

// frontend/src/app/api/attachment/[...path]/route.ts
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<Response>; // 200 stream | 400 | 403 | 404 | 502

// frontend/src/components/public/pdf-attachment-viewer.tsx
export function PdfAttachmentViewer(props: {
  src: string;     // same-origin proxy URL
  name: string;    // download attribute
}): ReactElement; // dynamically imported by the upgrade pass
```

### 4.2 Content Markup Contract

```html
<!-- inserted by editor; survives sanitizeHtml unchanged in structure -->
<div class="wp-attachment" data-pdf-embed="1"
     data-file-name="Laporan 2026.pdf" data-file-size="1048576"
     data-file-mime="application/pdf">
  <a href="https://api.pn-tanahgrogot.go.id/storage/attachments/laporan-2026.pdf">Laporan 2026.pdf</a>
</div>
```

```sql
-- No schema change. Files already recorded in media_files via
-- uploads/attachment (UploadController::uploadAttachment, 'attachments' disk path).
```

## 5. Acceptance Criteria & Testable Behaviors

- **AC-001**: Given the dialog with a valid PDF uploaded, When inserted, Then the
  document contains exactly the §4.2 markup with url/name/size from the API
  response, placed after the current block.
- **AC-002**: Given the inserted markup processed by `sanitizeHtml`, Then
  `div`, `class`, `data-pdf-embed`, `data-file-*`**, `a[href]` all survive
  (structure assertion).
- **AC-003**: Given the editor canvas, Then `.wp-attachment` renders as a styled
  chip (CSS class present; icon shown).
- **AC-004**: Given a published page containing a PDF attachment, When rendered,
  Then the block is replaced by the viewer container (pdf.js canvas target) AND a
  download link pointing at `/api/attachment/attachments/{file}` with
  `download="{name}"`.
- **AC-005**: Given a published page containing a non-PDF attachment (e.g.
  `.docx`), When rendered, Then a download card renders with the file name and a
  download link; no pdf.js chunk is requested.
- **AC-006**: Given `/api/attachment/attachments/report.pdf`, When fetched, Then
  the response streams the upstream body with `Content-Type: application/pdf` and
  `Content-Disposition: inline`.
- **AC-007**: Given `/api/attachment/../.env` or `/api/attachment/uploads/x.pdf`,
  When fetched, Then `400` / `403` respectively — never proxied.
- **AC-008**: Given upstream storage failure, When fetched, Then `502` with no
  upstream body leaked.
- **AC-009**: Given a page WITHOUT attachments, Then no pdf.js chunk is loaded
  (lazy boundary verified by chunk assertion in build or dynamic-import mock).
- **AC-010**: Given an image block and a gallery next to an attachment, Then both
  render unchanged (regression).
- **AC-011**: Given an attachment whose `data-file-size` exists, Then the
  download card/viewer footer displays the human-readable size.

## 6. Test Automation Strategy & Pre-Agreed Test Seams (TDD Blueprint)

### 6.1 Pre-Agreed Test Seams Matrix

| Requirement | Test Seam | Test Level | Mocking Rules |
|---|---|---|---|
| REQ-001/002, AC-001 | `WpAttachmentInsertDialog` upload/insert flow | Component | Mock `cms-admin-client` upload module (existing pattern: `gallery-editor.test.tsx`); assert inserted markup string/DOM |
| SEC-002, AC-002 | `sanitizeHtml(attachmentMarkup)` | Unit (pure) | Zero mocks |
| REQ-005, AC-004/005/010/011 | `upgradeAttachmentBlocks(container)` in jsdom | Unit (pure DOM) | Real DOM; no mocks — pdf.js boundary excluded (see viewer row) |
| REQ-007/008, AC-006/007/008 | `GET /api/attachment/[...path]` route handler | Unit (route) | Mock **global fetch** (upstream only); real `Request`/`Response` |
| REQ-006, AC-009 | `PdfAttachmentViewer` lazy-boundary | Unit | Assert dynamic-import boundary + container markup; **deep pdf.js rendering is manual/E2E** (honest boundary) |
| Regression | Full suite (77 files) + backend `composer test` | Suite | — |

### 6.2 Mocking & Isolation Boundaries

- **Real Implementation:** `sanitize-html` pipeline; DOM upgrade pass; proxy route
  validation logic; real upload dialog state machine (API client mocked at the
  transport boundary only — allowed pattern).
- **Allowed Mocks:** global `fetch` (proxy upstream), `cms-admin-client` upload
  call in dialog tests, `ResizeObserver` if surfaced.
- **Prohibited:** mocking `normalizeEditorLinkHref`-style validators or the
  sanitizer; asserting against pdf.js internals; shipping with deep-render claims
  not backed by tests (manual smoke listed in plan instead).

## 7. Project Structure & Executable Commands

- **Target Files/Directories:**
  - `frontend/src/lib/attachment.ts` + `attachment.test.ts` (new, pure helpers)
  - `frontend/src/app/api/attachment/[...path]/route.ts` + `route.test.ts` (new)
  - `frontend/src/components/public/pdf-attachment-viewer.tsx` (new, lazy)
  - `frontend/src/components/public/attachment-cards.tsx` (download card, if split)
  - `frontend/src/components/public/static-page-screen.tsx`, `news-detail-screen.tsx` (upgrade pass wiring)
  - `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.tsx` (+test, new)
  - `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx` (Insert file button)
  - `frontend/src/app/globals.css` (editor chip + public viewer/card styles)
  - `frontend/package.json` — `pdfjs-dist` dependency (CON-001)
- **Build:** `npm run build` · **Test:** `npm run test` · **Typecheck:** `npm run typecheck` · **Lint:** `npm run lint`

## 8. Implementation Guardrails (Three-Tier System)

- **Always do:** RED per ticket at the seams above; assert sanitizer survival
  before any markup change ships; keep `normalizeEditorLinkHref` untouched; proxy
  allowlist tested before wiring the viewer; labels Indonesian.
- **Ask first:** raising the 50 MB cap; adding more mime kinds; serving
  attachments through any new backend surface; alternative CORS approaches
  (ADR-0006 covers the decision).
- **Never do:** allow `embed`/`object`/`iframe` for attachment markup in
  contentHtml; weaken sanitizer/purifier allowlists; fetch backend origin from the
  viewer client-side; add dependencies beyond `pdfjs-dist`.

## 9. Rationale, Context & Architecture Decisions (ADRs)

- **ADR-0006** (`docs/adr/0006-pdf-attachment-same-origin-proxy.md`): why PDF bytes
  flow through the same-origin proxy (pdf.js CORS constraint; testable; no manual
  server steps) and why `.htaccess` CORS was rejected.
- **pdf.js (user decision)**: consistent inline rendering everywhere; accepted
  cost: a new lazily-loaded dependency + ADR-covered proxy. Native-embed fallback
  inside the viewer remains possible later without content changes (content is
  viewer-agnostic markup).
- **Semantic link markup with narrow metadata allowlists**: reusing allowed tags
  (`div`/`a`) and explicitly allowlisting only the attachment data attributes
  (`data-pdf-embed`, `data-file-name`, `data-file-size`, `data-file-mime`) keeps
  the security surface bounded (SEC-002). The content remains meaningful even
  with JavaScript disabled because the inner `a` is still a working link.
- **Editor v1 = CSS chip (ASSUMPTION-002)**: avoids a custom NodeView; insertion
  and deletion behave like normal content. Upgrade path to a NodeView later does
  not change the published markup.
