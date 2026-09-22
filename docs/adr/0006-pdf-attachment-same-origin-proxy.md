# ADR-0006: PDF attachments are served to the viewer through a same-origin proxy route

Date: 2026-09-21
Status: Accepted

## Context

The editor gains file attachments (PDF, Office documents). Published pages must
render PDFs with an inline viewer built on **pdf.js** (user decision — consistent
rendering across browsers, including Android Chrome which often force-downloads
native PDF embeds).

pdf.js fetches the PDF **bytes** via `fetch`/XHR. The files live on the backend
storage (`https://api.pn-tanahgrogot.go.id/storage/attachments/…`) while the site
runs on `https://test.pn-tanahgrogot.go.id` — a cross-origin request. Browsers
render native `<embed>`/`<iframe>` PDFs without CORS, but pdf.js cannot: the
backend storage responses carry no `Access-Control-Allow-Origin` header, and the
storage directory is served directly by LiteSpeed from a real directory
(`PUBLIC_DISK_ROOT`), not through Laravel.

## Decision

The frontend exposes a **same-origin streaming proxy route**:

```text
GET /api/attachment/{path}   (path must match ^attachments/[A-Za-z0-9._-]+$)
```

The route server-side fetches
`${BACKEND_API_BASE_URL}/storage/${path}` (public storage, no auth), streams the
body to the client with the upstream `Content-Type`, and rejects anything outside
the `attachments/` prefix (403), traversal attempts (400), or failed upstream
fetches (502). pdf.js and the download button use this same-origin URL, so no CORS
configuration and no CSP changes are required (`worker-src`/`connect-src` default
to `'self'`).

## Alternatives considered

1. **CORS header on the storage directory** (`.htaccess` in
   `backend/public/storage/`): no code, but it is a manual, environment-specific
   server-config step that cannot be covered by the test suite, must be repeated
   on every host, and silently fails when forgotten. Rejected as the primary
   mechanism; may still be added defensively later.
2. **Native `<embed>`/`<iframe>` viewer** (no pdf.js): rejected — the user chose
   consistent cross-browser inline rendering.
3. **Copying PDFs to the frontend origin at upload**: duplicates storage, breaks
   the "media lives on the backend" model. Rejected.

## Consequences

- A new public route surface exists (`/api/attachment/{path}`); it is
  allowlisted to the `attachments/` storage prefix and streams opaque bytes — no
  directory listing, no traversal, no upstream URL control from the client.
- Published content that embeds the proxy URL must be re-rendered if the route is
  ever moved — moderately expensive, hence this ADR.
- pdf.js becomes a frontend dependency, loaded lazily only on pages that contain
  a PDF attachment block.

## Compliance note

Stored under `docs/adr/` per the TDD-Spec documentation standards
(`.agents/standards/ADR-FORMAT.md`); earlier ADRs (001–005) predate the framework
and remain at the `docs/` root — do not move them.
