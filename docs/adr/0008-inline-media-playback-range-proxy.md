# ADR-0008: Inline media playback through a Range-forwarding proxy

Date: 2026-09-22
Status: Accepted (amends ADR-0006; complements ADR-0007)

## Context

The attachment library picker was originally scoped to non-image, non-video
files (documents and audio), with video excluded and audio rendered as a
download card (`spec/spec-feature-editor-attachment-embed.md` v1.1).
On 2026-09-22 the operator expanded the scope: video and audio picked from the
Media Library must play **inline** on published pages.

Two facts fixed the design space:

- Upstream storage already speaks HTTP Range: `HEAD` returns
  `accept-ranges: bytes`, and a ranged GET returns **206** with the requested
  byte span (verified live 2026-09-22 against a published storage file).
- Native players need Range in practice: seeking depends on it, and Safari/iOS
  refuses to play media served without partial-content support. ADR-0006 had
  explicitly deferred Range ("206 = follow-up"); that follow-up is now due.

Stored attachment URLs are not uniform: the block href can be a relative
`/storage/…` path (which resolves against the **frontend** origin and would
404 there) or an absolute backend-origin URL. ADR-0006 exists precisely
because those shapes must resolve through one same-origin path.

## Decision

1. **The proxy forwards Range and passes partial responses through.** When the
   client sends `Range`, the route forwards it upstream (that header only) and
   passes the **upstream status through unchanged** — normally **206** with
   `Content-Range`, `Accept-Ranges`, and `Content-Length` when present, but
   **200** if the origin ignores Range (AC-019 pins that passthrough) — keeping
   `Content-Disposition: inline`. Without `Range`, the existing 200 streaming
   path is unchanged. An upstream **416** is also preserved with its range
   headers so players can recover from an unsatisfiable seek. No other client
   header is forwarded; arbitrary query keys are rejected, and the only query
   the proxy ever appends upstream is the already-validated signed-preview
   proof (the client cannot otherwise influence the upstream origin, query, or
   fragment).
2. **Rendering dispatches on the stored `data-file-mime`** during
   `upgradeAttachmentBlocks()`:
   - `application/pdf` → pdf.js viewer (unchanged ADR-0006 path);
   - `video/*` → `<video controls preload="metadata">`;
   - `audio/*` → `<audio controls>`;
   - anything else → the existing download card.
   Players use the same `attachmentProxyUrl()` rewrite as the viewer and the
   download link, so every URL shape (relative or absolute backend origin)
   resolves through one origin. The download link always remains below the
   player — the same degradation contract as the viewer.
3. **The library picker exposes two existing browser modes** — documents +
   audio (`filterType="document"`, API `type=file`) and video
   (`filterType="video"`, API `type=video`) — behind a small type selector.
   Images stay exclusive to the image dialog. No backend change and no
   `MediaLibraryBrowser` change.

## Alternatives considered

1. **Play media directly from storage URLs and widen CSP** (`media-src`
   mirroring the existing `img-src 'self' data: https:`): zero proxy work and
   static range handling by the web server — but relative `/storage/…` hrefs
   would 404 on the frontend origin (the exact problem the proxy exists for),
   it widens the CSP surface, and it couples playback to a second origin.
   Rejected in favour of one uniform same-origin path.
2. **Copy media into `attachments/` on insert**: duplicates large bytes and
   fights library cleanup — already rejected in ADR-0007. Rejected again.
3. **New TipTap media block type**: a second block model, sanitizer rules, and
   editor UI for behaviour the attachment block can already carry via its
   stored MIME. Rejected (Rule 0 — the block already stores what dispatch
   needs).
4. **No Range (buffer the whole file)**: works for short audio on desktop, but
   seeking is unavailable and Safari/iOS playback fails — the operator's stated
   requirement cannot be met. Rejected.

## Consequences

- Video/audio play inline from the same origin; seeking works; iOS/Safari
  receive proper 206 responses. Storage supports Range, so the proxy stays a
  pass-through.
- Media bytes now stream through the Node app (shared cPanel hosting). The
  route pipes the upstream body without buffering, so memory stays bounded;
  bandwidth and process time are the cost of same-origin playback.
- Published markup is unchanged: the block still stores `data-file-mime` and
  an `<a>` href; players are created client-side at upgrade time, so the
  sanitizer allowlist and stored HTML stay as-is (CON-002 of the parent spec).
- CSP already permits same-origin media (`default-src 'self'` with no
  `media-src`), so no CSP change is required.
- The proxy surface grows by header passthrough only: no new roots, no new
  methods, no client-chosen origin, and the dot-safe segment rules of ADR-0007
  still apply.
- Picker scans are type-scoped; an operator looking for a video uses the Video
  selector inside the Media Library tab.

## Compliance note

Stored under `docs/adr/` per the TDD-Spec documentation standards
(`.agents/standards/ADR-FORMAT.md`). Amends, does not replace, ADR-0006: the
same-origin mechanism stands; Range support is its documented follow-up. The
allowlist change stays ADR-0007.
