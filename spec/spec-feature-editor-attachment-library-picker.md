---
title: Attachment Insert — Pick Files from the Media Library
version: 1.2
date_created: 2026-09-22
last_updated: 2026-09-22
status: Draft
upstream_prd: none (user brief; PRD bypassed per AGENTS.md policy)
target_plan: /plan/plan-feature-editor-attachment-library-picker.md
relevant_adr: docs/adr/0006-pdf-attachment-same-origin-proxy.md, docs/adr/0007-attachment-proxy-media-folder-allowlist.md, docs/adr/0008-inline-media-playback-range-proxy.md
clarification_report: docs/audit/clarification-report-editor-attachment-library-picker-2026-09-22.md
---

# Technical Specification: Attachment Insert — Pick Files from the Media Library

## 1. Purpose & Scope

Let editors insert a **non-image file already present in the Media Library** —
documents, audio, and video — into post/page content, the same way they already
insert images. Today `WpAttachmentInsertDialog` offers only **Upload** and
**URL**; the image dialog offers Upload / **Media Library** / URL. This spec
adds the missing Media Library tab to the attachment dialog, makes the ADR-0006
same-origin proxy reach the storage folders those library files live in, and —
per the 2026-09-22 operator decision — plays video and audio inline on
published pages while PDFs keep the paginated viewer (ADR-0008).

Verified codebase reality (2026-09-22):

- `MediaLibraryBrowser` already supports non-image selection:
  `filterType="document"` resolves to API `type=file` and renders the **list**
  layout with icon, size, and mime type. No component work is needed there.
- `type=file` in `MediaFileService::applyFilters()` is `WHERE NOT
  (mime_type LIKE 'image/%' OR mime_type LIKE 'video/%')` — documents,
  archives, audio. The comment on that branch already anticipates editor use.
- `AdminMediaFile` carries everything `WpAttachmentInsertValue` needs
  (`url`, `original_name`, `size`, `mime_type`); the mapping is mechanical.
- Editor attachment uploads land in `attachments/<file>` via
  `UploadController::uploadAttachment` (folder arg `'attachments'`) and are
  recorded as `MediaFile`, so they already appear in the library.
- **Library** uploads land in `media/<8-char-random>/<YYYY>/<MM>/<file>` —
  `MediaUploadAction::execute()` defaults `$directory` to
  `'media/'.Str::random(8).'/'.date('Y/m')`. The `library` upload allowlist
  includes PDF and Office documents, so the library genuinely contains PDFs
  **outside** `attachments/`.
- The ADR-0006 proxy is single-segment and hard-pinned to one folder:

  ```text
  route.ts      ALLOWED_PATH = /^attachments\/[A-Za-z0-9._-]+$/
  attachment.ts ^\/storage\/attachments\/[A-Za-z0-9._-]+$
  ```

  A library PDF at `/storage/media/aB3xY9zQ/2026/09/laporan.pdf` therefore
  bypasses the proxy, and pdf.js fetches it **cross-origin without CORS** —
  the exact failure ADR-0006 exists to prevent. This is the blocker that
  makes the feature more than "add a tab".
- Upstream storage speaks HTTP **Range**: `HEAD` returns
  `accept-ranges: bytes` and a ranged GET returns **206** (verified live
  2026-09-22). ADR-0006 deferred Range support; inline players need it for
  seeking and for Safari/iOS playback (ADR-0008).

### 1.1 Out of Scope

- Widening the upload tab's `accept` attribute (`.pdf,.doc,…` only) or the
  backend `attachment` upload allowlist. New media is uploaded through the
  Media Library first, then picked here; the dialog's Upload tab keeps its
  document scope.
- Any change to `MediaLibraryBrowser` itself.
- Any backend endpoint, schema, or migration change. **No backend work.**
- Gallery, collection, or media-library-page features.
- Changing how images are inserted.

### 1.2 Open Questions & Assumptions

- **ASSUMPTION:** "Modul berkas" means the Media Library and "seperti gambar"
  means the image dialog's Media Library tab. Confirmed against the code: only
  the attachment dialog lacks the tab.
- **DECISION (clarify Q2, revised 2026-09-22 by operator):** The picker
  surfaces the **Attachment-Eligible File** set, redefined in `CONTEXT.md` as
  non-image — documents, audio, **and video**. Video/audio render as inline
  players (REQ-007); images remain exclusive to the image dialog.
- **DECISION (2026-09-22):** Range support in the proxy is included in this
  scope (ADR-0008), superseding the ADR-0006 deferral — inline playback needs
  it for seeking and Safari/iOS.
- **ASSUMPTION:** Reusing `MediaLibraryBrowser` unmodified is acceptable even
  though it renders one selected file immediately (single-select), matching the
  image dialog's behaviour.
- **CLARIFICATION NEEDED (resolved):** proxy reach — user chose **Option A**
  (widen the allowlist to multi-segment `attachments|media` paths) over
  restricting the picker to `attachments/` (B) or copying files on insert (C).
- **CLARIFICATION NEEDED (resolved):** worker MIME — user chose **Option A**
  (separate hotfix via `/tdd-bug-report`; see §9 KL-002) over folding the fix
  into this feature (B) or dropping REQ-004 (C).

## 2. Definitions & Domain Model (Aligned with `CONTEXT.md`)

- **Editor Block**: a top-level TipTap node; the attachment block is inserted
  as a block. (_Avoid_: node in user-facing copy.)
- **Attachment Block**: the `div.wp-attachment` block produced by
  `attachmentHtml()`; upgraded on publish by `upgradeAttachmentBlocks()`.
  _Avoid_: file card, download block.
- **Media Library**: the admin media repository backed by `MediaFile`
  (`admin/media-files`). _Avoid_: modul berkas, gallery (that is a different
  public showcase).
- **Attachment-Eligible File**: per `CONTEXT.md` — a Media Library file of a
  non-image kind (documents, audio, video); the exact set this picker offers.
- **Inline Media Player**: per `CONTEXT.md` — the native browser player the
  published Attachment Block renders for video or audio, replacing the
  download card.
- **Proxy Path**: the storage-relative path after `/storage/`, e.g.
  `attachments/report.pdf` or `media/aB3xY9zQ/2026/09/laporan.pdf`.
- **Safe Segment**: matches `[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*` — one or more
  name characters optionally followed by dot-separated extensions. A segment
  may never start with `.`; this excludes `.`, `..`, and dotfiles by
  construction.
- **Relevant ADRs:** `docs/adr/0006-pdf-attachment-same-origin-proxy.md`
  (same-origin proxy rationale), `docs/adr/0007-attachment-proxy-media-folder-allowlist.md`
  (extends 0006's allowlist to the `media/` folder tree),
  `docs/adr/0008-inline-media-playback-range-proxy.md` (Range forwarding and
  MIME-dispatched rendering).

## 3. Requirements, Constraints & Guidelines

- **REQ-001**: The attachment insert dialog MUST offer a Media Library tab
  alongside Upload and URL.
- **REQ-002**: The library tab MUST offer two scoped scans via a type selector,
  both reusing `MediaLibraryBrowser` unchanged: documents + audio
  (`filterType="document"`, API `type=file`) and video (`filterType="video"`,
  API `type=video`). Images are excluded; only **Attachment-Eligible Files**
  are offered.
- **REQ-003**: Selecting a library file MUST insert an attachment block whose
  value maps `url` ← `file.url`, `name` ← `file.original_name`,
  `size` ← `file.size`, `mime_type` ← `file.mime_type`.
- **REQ-004**: A library PDF MUST render in the pdf.js viewer on published
  pages, identical to an `attachments/` PDF. Observable outcome: after
  `upgradeAttachmentBlocks()` and `renderPdfViewers()` complete on a published
  page, the placeholder carries `data-pdf-render-state="rendered"` and at least
  one rendered page canvas exists. **Depends on the worker-MIME hotfix
  (§9 KL-002) — production verification of this requirement is blocked until
  that hotfix ships.**
- **REQ-005**: The proxy allowlist MUST be defined once and shared by the
  route handler and the client helper so they cannot drift.
- **REQ-006**: The viewer degradation contract MUST hold regardless of failure
  cause — worker load failure (§9 KL-002), upstream 502, or a missing file:
  the placeholder shows the fallback message naming the file, the download
  link stays functional, and no unhandled error escapes to the page. The same
  contract covers players: a media `error` event degrades to the fallback
  message + download card (REQ-009).
- **REQ-007**: On published pages, `upgradeAttachmentBlocks()` MUST render
  video files as `<video controls preload="metadata">` and audio files as
  `<audio controls>`, both sourced from `attachmentProxyUrl()`; the download
  link MUST remain below the player (ADR-0008).
- **REQ-008**: The proxy MUST forward a client `Range` header upstream (that
  header only) and pass through upstream 206, `Content-Range`, `Accept-Ranges`
  and `Content-Length`. On the 200 path the proxy MUST also pass through
  upstream `Content-Length` and `Accept-Ranges` when present — players (and
  pdf.js ranged loading) need the announcement to seek and size the media.
- **REQ-009**: When a player fails to load (upstream 5xx, purged file, or an
  unsupported codec), the media `error` path MUST replace the player with the
  same fallback message + download card used by the viewer (clarify
  2026-09-22, Decision 1).
- **REQ-010**: Only proxy-resolvable storage URLs render players. A URL the
  proxy does not rewrite (foreign origin, query/fragment) MUST render the
  download card, never a cross-origin player — CSP intentionally has no
  `media-src` (clarify 2026-09-22, Decision 2).
- **SEC-001**: The proxy MUST keep rejecting traversal (`..`) with 400 before
  any upstream call, and MUST reject storage roots outside the explicit
  allowlist (`posts/`, `livewire-tmp/`, …) with 403.
- **SEC-002**: Every path segment MUST be a Safe Segment. Dot-leading segments
  (`.env`, `.`) MUST be rejected — this also hardens the existing
  `attachments/` case, which the current single-segment pattern would accept.
- **SEC-003**: The proxy MUST NOT accept a client-controlled upstream origin,
  query string, or fragment; the existing `requestUrl.search`/`hash` rejection
  stays.
- **SEC-004**: The proxy MUST NOT forward any client header except `Range`,
  and MUST keep rejecting query strings and fragments before any upstream
  call.
- **CON-001**: No backend changes. The proxy fetches
  `${BACKEND_API_BASE_URL origin}/storage/${proxyPath}` exactly as today.
- **CON-002**: `parseAttachmentBlock()` input is unchanged — stored markup
  keeps `data-file-name`, `data-file-size`, `data-file-mime`.
  `attachmentHtml()` emits `data-pdf-embed="1"` **only for PDFs**; video/audio
  blocks omit it (nothing dispatches on it — `isPdf` is the authority — so the
  attribute stays truthful; content created before this spec keeps theirs).
- **CON-003**: Existing `attachments/…` embeds MUST keep resolving. The new
  pattern is a strict superset for ordinary filenames and additionally rejects
  dot-leading names that the old pattern wrongly accepted.
- **CON-004**: No new dependency. `MediaLibraryBrowser`, shadcn dialog/tabs,
  and `adminList` are already in use.

## 4. Interfaces & Data Contracts

### 4.1 Shared Allowlist Module (new)

```typescript
// frontend/src/lib/attachment-proxy-allowlist.ts
// Single source of truth for the attachment proxy path allowlist (ADR-0006,
// extended by ADR-0007). Pure constants — importable from the server route
// handler and from client bundles without side effects.

/** Segments: name or name.ext; never starts with a dot, so "." and ".." and
 *  dotfiles are excluded by construction. */
export const ATTACHMENT_PROXY_SEGMENT = "[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*";

/** Storage roots the proxy may serve. Extend only with a reviewed ADR. */
export const ATTACHMENT_PROXY_ROOTS = ["attachments", "media"] as const;

/** `attachments/report.pdf`, `media/aB3xY9zQ/2026/09/laporan.pdf` */
export const ATTACHMENT_PROXY_PATH_PATTERN = new RegExp(
  `^(?:${ATTACHMENT_PROXY_ROOTS.join("|")})\\/(?:${ATTACHMENT_PROXY_SEGMENT}\\/)*${ATTACHMENT_PROXY_SEGMENT}$`,
);

/** Same allowlist anchored to the /storage/ pathname. */
export const ATTACHMENT_PROXY_STORAGE_PATH_PATTERN = new RegExp(
  `^\\/storage\\/(?:${ATTACHMENT_PROXY_ROOTS.join("|")})\\/(?:${ATTACHMENT_PROXY_SEGMENT}\\/)*${ATTACHMENT_PROXY_SEGMENT}$`,
);
```

### 4.2 Dialog Contract (unchanged shape, new tab)

```typescript
// wp-attachment-insert-dialog.tsx — props stay identical
export function WpAttachmentInsertDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (value: WpAttachmentInsertValue) => void;
}): JSX.Element;

// New library mapping, mirroring fileToImageValue() in the image dialog
export function fileToAttachmentValue(
  file: AdminMediaFile,
): WpAttachmentInsertValue {
  return {
    url: file.url,
    name: file.original_name,
    size: file.size,
    mime_type: file.mime_type,
  };
}
```

Tabs become `Upload | Media Library | URL` (`grid-cols-3`), matching the image
dialog. The library tab mounts a small type selector — **Berkas & Audio**
(`"document"`) and **Video** (`"video"`) — that switches the scan scope of the
same browser instance:

```tsx
<MediaLibraryBrowser
  filterType={libraryType} // "document" (docs + audio) | "video"
  open={libraryOpen}
  title="Pilih berkas"
  onOpenChange={setLibraryOpen}
  onSelect={(file) => finish(fileToAttachmentValue(file))}
/>
```

### 4.3 Proxy Route (widened allowlist, same contract)

```text
GET /api/attachment/{proxyPath}
  proxyPath matches ATTACHMENT_PROXY_PATH_PATTERN   else 403
  proxyPath contains ".." , or has query/fragment   else 400  (checked first)
  upstream  GET {backendOrigin}/storage/{proxyPath}   (+ Range when sent)
  200 -> stream body, upstream Content-Type, Content-Disposition: inline,
         plus upstream Content-Length / Accept-Ranges when present
  206 -> same, plus upstream Content-Range / Accept-Ranges / Content-Length
  upstream !ok / network error -> 502
```

### 4.4 Stored Markup (unchanged)

```html
<div class="wp-attachment" data-pdf-embed="1" data-file-size="12345"
     data-file-mime="application/pdf" data-file-name="laporan.pdf">
  <a href="https://api.pn-tanahgrogot.go.id/storage/media/aB3xY9zQ/2026/09/laporan.pdf">laporan.pdf</a>
</div>
```

On publish, `upgradeAttachmentBlocks()` rewrites the viewer/download `href` to
`/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf` via the widened
`attachmentProxyUrl()`.

### 4.5 Published Rendering Dispatch (client-side, at upgrade)

| Stored `data-file-mime` | Rendered element | Src |
| --- | --- | --- |
| `application/pdf` (or `data-pdf-embed`) | pdf.js viewer | proxy URL |
| `video/*` | `<video controls preload="metadata">` | proxy URL |
| `audio/*` | `<audio controls>` | proxy URL |
| anything else | download card | proxy URL on the link |

Players carry `aria-label` with the file name and reuse the viewer's size meta
line; foreign-origin URLs (never proxied) stay download cards (REQ-010).

## 5. Acceptance Criteria & Testable Behaviors

- **AC-001**: Given the attachment dialog is open, When rendered, Then the tab
  list shows Upload, Media Library, and URL in a 3-column grid.
- **AC-002**: Given the Media Library tab, When clicked, Then
  `MediaLibraryBrowser` mounts with `filterType="document"` and title
  "Pilih berkas" (observable: the `adminList` mock records a call only after
  the tab opens — zero calls while `open` is false).
- **AC-003**: Given a library document `/storage/media/aB3xY9zQ/2026/09/laporan.pdf`
  selected in the browser, When chosen, Then `onInsert` receives
  `{ url, name: original_name, size, mime_type }` and the dialog closes.
- **AC-004**: Given `attachmentProxyUrl("/storage/media/aB3xY9zQ/2026/09/laporan.pdf")`,
  When called, Then it returns `/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf`.
- **AC-005**: Given `attachmentProxyUrl()` with an absolute backend-origin URL
  for a `media/…` PDF, When called, Then it returns the same-origin proxy URL.
- **AC-006**: Given a URL on a non-backend origin or with a query/fragment,
  When `attachmentProxyUrl()` is called, Then it returns the input unchanged
  (regression guard).
- **AC-007**: Given `GET /api/attachment/attachments/report.pdf`, When handled,
  Then it streams the upstream bytes with upstream Content-Type and
  `Content-Disposition: inline` (regression guard — existing behaviour kept).
- **AC-008**: Given `GET /api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf`,
  When handled, Then it streams the upstream bytes exactly as AC-007.
- **AC-009**: Given a proxyPath containing `..` (e.g. `media/../.env`), When
  handled, Then it returns 400 and no upstream `fetch` occurs.
- **AC-010**: Given a proxyPath under a non-allowlisted root (e.g.
  `posts/editor/x.png`, `livewire-tmp/x`), When handled, Then it returns 403.
- **AC-011**: Given a dot-leading segment (e.g. `attachments/.env`,
  `media/a/./x.pdf`), When handled, Then it returns 403 (hardening — the old
  pattern accepted `attachments/.env`).
- **AC-012**: Given a published page whose attachment block points at a
  `media/…` PDF, When `upgradeAttachmentBlocks()` runs, Then the viewer
  placeholder and download link both target the same-origin proxy URL.
- **AC-013**: Given a non-PDF library document, When the block is upgraded,
  Then it renders the download card (existing behaviour, no viewer).
- **AC-014**: Given the viewer cannot load (worker failure per §9 KL-002) or
  the upstream fetch fails, When `renderPdfViewers()` catches, Then the
  placeholder shows the fallback message naming the file, the download link
  stays functional, and `data-pdf-render-state="failed"` is set (REQ-006).
- **AC-015**: Given the Media Library tab, When the type selector is set to
  Video, Then the browser re-scans with `type=video` and lists only videos.
- **AC-016**: Given a published page whose attachment block stores
  `data-file-mime="video/mp4"` and a storage URL (relative or absolute), When
  `upgradeAttachmentBlocks()` runs, Then a `<video controls preload="metadata">`
  whose src is the same-origin proxy URL renders inside the block, and the
  download link remains (REQ-007).
- **AC-017**: Given `data-file-mime="audio/mpeg"`, When upgraded, Then an
  `<audio controls>` with the proxy URL renders and the download link remains
  (REQ-007).
- **AC-018**: Given a client `Range: bytes=0-99` request, When the proxy
  handles it, Then the upstream fetch carries the `Range` header and the
  response is 206 carrying upstream `Content-Range` and `Accept-Ranges`; given
  no Range header, the response stays 200 (REQ-008).
- **AC-019**: Given an upstream that answers 200 to a ranged request, When
  proxied, Then the 200 response passes through unchanged — no fabricated 206
  (degradation is the browser's normal progressive download).
- **AC-020**: Given a non-PDF, non-media attachment (e.g. `.docx`), When
  upgraded, Then it still renders only the download card (regression guard).
- **AC-021**: Given a player whose media fetch fails (proxy 502 / purged
  file), When the media `error` event fires, Then the block shows the fallback
  message naming the file and the download link remains (REQ-009).
- **AC-022**: Given an attachment block whose URL is a foreign origin (the
  proxy returns it unchanged), When upgraded, Then it renders the download
  card — no `<video>`/`<audio>` element (REQ-010).
- **AC-023**: Given no `Range` header, When the upstream answers 200 with
  `Accept-Ranges` and `Content-Length`, Then the proxied 200 carries both
  headers (the seek/duration announcement for players and pdf.js).
- **AC-024**: Given a rendered player, Then the media element carries an
  `aria-label` with the file name and the size meta line renders under it
  (consistency with the viewer canvas).

## 6. Test Automation Strategy & Pre-Agreed Test Seams (TDD Blueprint)

### 6.1 Pre-Agreed Test Seams Matrix

| Requirement | Test Seam (Public Boundary) | Test Level |
| --- | --- | --- |
| SEC-001/002 allowlist | proxy route handler (`route.test.ts`) | Unit |
| AC-004/005/006 helper | `attachmentProxyUrl()` | Unit |
| REQ-001/002/003 dialog | attachment dialog render + selection | Component |
| AC-012/013 publish | `upgradeAttachmentBlocks()` | Unit (jsdom) |
| REQ-007 players (AC-016/017) | `upgradeAttachmentBlocks()` | Unit (jsdom) |
| REQ-008 Range (AC-018/019) | proxy route handler (`route.test.ts`) | Unit |
| REQ-009 fallback (AC-021) | `upgradeAttachmentBlocks()` | Unit (jsdom) |
| REQ-010 foreign URL (AC-022) | `attachmentProxyUrl()` + upgrade | Unit |
| REQ-008 200 headers (AC-023) | proxy route handler (`route.test.ts`) | Unit |
| REQ-002 selector (AC-015) | attachment dialog render | Component |
| Shared pattern | `ATTACHMENT_PROXY_*` exports | Unit |

Test files are co-located per §7. Mocking rules per seam live in §6.2.

### 6.2 Mocking & Isolation Boundaries

- **Real implementation:** the allowlist regexes, `attachmentProxyUrl()`,
  `attachmentHtml()`/`parseAttachmentBlock()`/`upgradeAttachmentBlocks()`, the
  route handler's rejection ordering, and the real `MediaLibraryBrowser`
  component tree.
- **Allowed mocks:** `adminList` (network boundary behind `MediaLibraryBrowser`),
  the route handler's upstream `global.fetch`, and `vi.mock("pdfjs-dist")` for
  the degradation seam (AC-014 — the library boundary of the viewer itself).
- **Prohibited:** mocking the regex module under test, mocking
  `attachmentProxyUrl()` inside dialog tests, or asserting on mock call args in
  place of rendered output.

## 7. Project Structure & Executable Commands

- **Target files:**
  - `frontend/src/lib/attachment-proxy-allowlist.ts` (new)
  - `frontend/src/lib/attachment-proxy-allowlist.test.ts` (new)
  - `frontend/src/lib/attachment.ts` (widen `attachmentProxyUrl`)
  - `frontend/src/lib/attachment.test.ts` (new cases)
  - `frontend/src/app/api/attachment/[...path]/route.ts` (widen allowlist)
  - `frontend/src/app/api/attachment/[...path]/route.test.ts` (new cases)
  - `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.tsx`
  - `frontend/src/components/cms/wp-editor/wp-attachment-insert-dialog.test.tsx`
  - `docs/adr/0007-attachment-proxy-media-folder-allowlist.md` (new)
  - `docs/adr/0008-inline-media-playback-range-proxy.md` (new)
  - `frontend/src/app/globals.css` (player framing, aligned with DESIGN.md)
- **Test command:** `npm run test` (Vitest 3, co-located `*.test.ts(x)`)
- **Typecheck command:** `npm run typecheck`
- **Lint command:** `npm run lint`
- **Boundary check:** `npm run check:client-boundary`
- **Focused run:**

  ```bash
  npx vitest run src/lib/attachment.test.ts \
    src/lib/attachment-proxy-allowlist.test.ts \
    "src/app/api/attachment"
  ```

## 8. Implementation Guardrails (Three-Tier System)

- **Always do:** write the failing regression test first (RED) for each AC;
  keep the `..`/query/fragment rejection ordered **before** the allowlist test;
  keep `Content-Disposition: inline`; forward only the `Range` header upstream
  and never fabricate 206/`Content-Range`; keep the download link with every
  player; run the full frontend suite, typecheck, lint, and
  `check:client-boundary` before declaring done; use canonical terms from
  `CONTEXT.md` in copy.
- **Ask first:** adding a storage root to `ATTACHMENT_PROXY_ROOTS`; touching
  `MediaLibraryBrowser`; widening the upload `accept` list.
- **Never do:** serve a client-supplied upstream origin, query, or fragment;
  allow dot-leading segments; forward arbitrary client headers; add
  `@ts-ignore`/`eslint-disable`; weaken or skip the existing traversal tests;
  touch `backend/`.

## 9. Rationale, Context & Architecture Decisions (ADRs)

- **Why players reuse the attachment block instead of a new media block
  (ADR-0008):** the block already stores `data-file-mime`, so rendering can
  dispatch by MIME client-side; a second block model would duplicate
  sanitizer, upgrade, and editor surfaces for no new behaviour.
- **Why widen the proxy instead of restricting the picker (ADR-0007):** library
  uploads land in `media/<rand>/<Y>/<m>/` by construction, so a picker limited
  to `attachments/` could only ever see files the editor itself had just
  uploaded — the feature would not deliver "pick from the library". Copying on
  insert (Option C) duplicates storage and fights `MediaFileService`'s
  unreferenced-media cleanup.
- **Why a shared allowlist module:** today the pattern exists twice (route
  handler and client helper) and has already drifted once in review. One module
  imported by both bundles removes the drift class entirely and gives the regex
  its own unit seam.
- **Why dot-leading segments are newly rejected:** the old pattern
  `[A-Za-z0-9._-]+` accepted `attachments/.env`; the tightened segment rule
  excludes it by construction. This is a hardening side effect of Option A, not
  a behaviour relied upon anywhere.
- **Related:** `docs/adr/0006-pdf-attachment-same-origin-proxy.md` (kept — the
  same-origin mechanism is unchanged), `spec/spec-feature-editor-attachment-embed.md`
  (the attachment feature this extends).

### 9.1 Known Limitations & Dependencies (clarify 2026-09-22)

- **KL-001 — Media Library trash protection does not see attachments**
  (clarify Q1, user decision A). `MediaUsageResolver` resolves usage from
  `posts.media_items` JSON and collections; the editor never writes
  `media_items`, and `MediaTrashAction::trash()` does not consult usage. An
  Attachment-Eligible File inserted into a post — uploaded or picked — is
  therefore treated as unreferenced: an operator can trash it from the library
  UI, and the 30-day purge removes the backing file, killing the published
  attachment. This exposure already exists for every editor-uploaded
  attachment today; this feature does not widen it. Closing it is backend work
  (content-aware usage resolution or a tracked reference on insert) and is
  deliberately out of scope here — candidate for a separate spec.
- **KL-002 — Production PDF viewing is blocked by worker MIME** (clarify Q3,
  user decision A). Verified live on 2026-09-22: the deployed
  `/pdf.worker.min.mjs` is served as `application/octet-stream`; pdf.js
  v6.3.289 requires the worker to load as a module script, whose strict MIME
  check fails, and the fake-worker fallback (`import(workerSrc)`) fails on the
  same grounds — every published PDF falls back to the download message.
  Local development is unaffected (`next dev` serves `text/javascript`).
  **Dependency:** REQ-004 is verifiable only after the hotfix ships via
  `/tdd-bug-report`. Candidate fix: serve the worker from a `.js` path
  (hosts serve `.js` as `application/javascript`); a manual server MIME rule
  is rejected — the same environment-specific, silently-failing class ADR-0006
  declined for CORS. **Resolved 2026-09-22:** hotfix 1.16.6 serves the worker
  from `/pdf.worker.min.js` with an app-owned `Content-Type: text/javascript`;
  the operator deployed it and reported the viewer working — REQ-004 is
  unblocked.
- **KL-003 — Origin mismatch degrades the viewer, not the download**
  (auto-resolved). If `PUBLIC_DISK_URL` origin differs from
  `NEXT_PUBLIC_BACKEND_API_BASE_URL` origin, `attachmentProxyUrl()` returns the
  URL unchanged: the published download link still navigates (cross-origin
  navigation needs no CORS), while the viewer degrades to the fallback per
  REQ-006. Pre-existing behaviour class; recorded so the degradation is an
  expected, testable state (AC-014) rather than a surprise.
- **KL-004 — Playback support is browser/format-dependent** (clarify
  2026-09-22). The library upload allowlist permits `mov, avi, mpeg, mp4,
  mp3, ogg, wav`, but several of those do not play everywhere (ogg: Safari;
  avi/mpeg: modern Chromium). REQ-009's error fallback is therefore the
  primary contract, not an edge case; operator guidance is to prefer mp4
  (h264) and mp3. Note: `webm` is not in the library allowlist. Draft
  **preview pages** render plain links (no viewer, no player) — a pre-existing
  class; the publish path renders both. Live-verification checklist after
  deploy: ranged seek through the edge (`curl -r 0-99` on a proxied media URL
  → 206), play + seek on Safari/iOS, and the page-1 render time of the
  610-page PDF (pdf.js switched to ranged transport by REQ-008 — expected to
  improve it).
- **Verified behaviours relied upon (auto-resolved):** trashed Media Library
  files are excluded from the picker by the SoftDeletes global scope, so a
  picked file always resolves at insert time; inserting the same file more
  than once in one document is allowed and renders duplicate blocks, matching
  the URL tab.
