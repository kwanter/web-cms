# ADR-0007: Attachment proxy allowlist extends to the media/ folder tree

Date: 2026-09-22
Status: Accepted (amends ADR-0006)

## Context

ADR-0006 introduced the same-origin streaming proxy
`GET /api/attachment/{path}` so pdf.js can fetch attachment bytes without CORS.
Its allowlist was pinned to one storage folder:

```text
^attachments\/[A-Za-z0-9._-]+$
```

The editor's attachment dialog is gaining a Media Library tab
(`spec/spec-feature-editor-attachment-embed.md`). That matters because
library uploads do not land in `attachments/`:

```php
// MediaUploadAction::execute()
$directory ??= 'media/'.Str::random(8).'/'.date('Y/m');
```

The `library` upload allowlist explicitly permits PDF and Office documents, so
the Media Library contains PDFs at
`/storage/media/<rand>/<YYYY>/<MM>/<file>` — four segments. Under the ADR-0006
allowlist those URLs bypass the proxy, and pdf.js would fetch them cross-origin
without CORS: the precise failure ADR-0006 exists to prevent. Restricting the
new picker to `attachments/` instead would only ever surface files the editor
itself had just uploaded, which does not deliver "pick from the library".

## Decision

The proxy allowlist becomes **multi-segment** over an explicit root list, and
lives in one shared module consumed by the route handler and the client helper
so those two can no longer drift:

```text
roots:        attachments | media
segment:      [A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*     (never starts with ".")
proxyPath:    ^(?:attachments|media)\/(?:SEGMENT\/)*SEGMENT$
```

- Storage roots are an enumerated constant (`ATTACHMENT_PROXY_ROOTS`), not an
  open-ended "any folder" rule. Adding a root requires a reviewed change.
- Segments may never start with a dot, which excludes `.`, `..`, and dotfiles
  by construction. This also **hardens** the existing `attachments/` case: the
  old pattern accepted `attachments/.env`; the new one rejects it with 403.
- The existing rejection ordering is unchanged and stays first: `..`, query
  string, or fragment → 400 before any allowlist test or upstream call.
  Allowlisted queries are the exception: a valid signed preview proof
  (`kind`/`id`/`expires`/`signature`) and the exact `pdf=1` PDF hint are
  validated, consumed (hint) or forwarded (proof) per the delivery contract;
  malformed or unrecognized query keys still return 400.
- Upstream origin remains server-side configuration. The client still cannot
  influence which host is fetched.

**Scope note (shared module vs. backend delivery):** `lib/attachment-proxy-allowlist.ts`
is the single source of truth for the Next.js proxy route and the client helper.
The backend `/storage/{path}` delivery route in `PdfDeliveryController` still
carries its own path matcher; centralizing that too (or generating both from one
schema) is a deliberate follow-up seam — until then, adding a root requires
updating both, and they can drift.

`lib/attachment.ts` (`attachmentProxyUrl`) applies the mirrored
`/storage/…`-anchored pattern, so published `media/…` PDFs resolve to
`/api/attachment/media/…` exactly as `attachments/…` PDFs already do.

## Alternatives considered

1. **Restrict the picker to `attachments/`**: smallest change, no ADR impact —
   but library uploads never live there, so the feature would be unusable for
   its stated purpose. Rejected.
2. **Copy a chosen library file into `attachments/` on insert**: keeps the
   narrow allowlist but adds an endpoint, duplicates bytes on disk, and
   interacts badly with `MediaFileService`'s unreferenced-media cleanup.
   Rejected.
3. **Allow any single-root storage path** (no root enumeration): less
   maintenance, but it would expose unrelated public-disk content such as
   `livewire-tmp/` through the proxy. Rejected in favour of enumerated roots.

## Consequences

- Published `media/…` PDFs render in the pdf.js viewer; the proxy URL is
  generated at render time by frontend code (`lib/attachment.ts`
  `attachmentProxyUrl`), not stored in published HTML — moving the route or
  renaming `media/` later is a frontend code change plus a re-render, not a
  stored-content rewrite alone.
- The proxied surface grows from one folder to two trees. Exposure is still
  opaque bytes with no listing, no traversal, no client-chosen origin, and no
  query strings; roots are enumerated and segments are dot-safe.
- `attachments/.env` (previously reachable through the old pattern) now
  returns 403 — a tightening, not a regression.
- A new shared module (`lib/attachment-proxy-allowlist.ts`) becomes the single
  source of truth for the pattern, unit-tested in isolation.

## Compliance note

Stored under `docs/adr/` as `NNNN-slug.md`, following the repository's ADR
convention. Amends, does not replace, ADR-0006 — the same-origin mechanism and
its rationale stand.
