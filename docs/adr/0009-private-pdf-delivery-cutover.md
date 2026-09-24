# ADR-0009 - Private PDF storage with an authorized legacy URL

**Date:** 2026-09-23
**Status:** Accepted

## Context

CMS-managed PDFs currently live in a real web-served cPanel storage directory;
the same-origin proxy does not authorize readers. The PDF viewer PRD requires
both direct and proxy URLs to stop serving CMS-only PDFs immediately after
their last published reference disappears, including for files uploaded
before the feature. A proxy-only fix cannot protect the direct storage URL.

## Decision

Move existing and future CMS-managed PDF bytes outside the document root,
retain `/storage/{path}` as the logical URL, and serve PDF requests at that
URL only after Laravel verifies a current published reference, scoped signed
preview, or authorized CMS session. Cut over during a brief write-frozen
maintenance window. Before moving any physical PDF, install a temporary
web-server deny for the entire public `/storage/` tree and prove with fresh
requests that existing files cannot be read; retain it while moving and
inventorying private copies. Non-PDF assets may also be unavailable during
this window, but their public access is restored afterward. If the initial
deny cannot be proven, abort before moving any file; do not represent the
old public deployment as private. Once denial is proven, keep it active if
inventory, removal of public copies, or later host-level checks fail.

**CMS-session transport (editor and Media Library).** The `/storage/{path}`
route does not implement session-scoped reads for CMS surfaces. Those surfaces
use the credentialed admin transport instead: `GET /api/v1/admin/media-files/
resolve-pdf` resolves a post/page-scoped storage path to a MediaFile ID (with
its own authorization gate), and `GET /api/v1/admin/media-files/{id}/download`
streams the bytes over the Sanctum session. The editor chip and the Media
Library preview both consume those endpoints; the legacy `/storage/{path}` URL
remains publication/preview-authorized for readers and is not a session API.

## Consequences

Moving files requires an idempotent inventory/migration, an authorization
route, explicit verification of temporary physical-file denial and later
missing-file front-controller routing on both cPanel layouts, and rollback
that never restores public PDF copies. The temporary guard is not permanent
per-file authorization; remove it only after no publicly reachable PDF bytes
remain, then verify PDF access and restored non-PDF delivery on the host.
Acceptance approves the architecture, not deployment: host-level proof
and explicit operator authorization remain mandatory for any cutover.
Previously downloaded files cannot be recalled. This amends ADR-0006's
public-storage assumption for PDFs; ADR-0006's same-origin rationale,
ADR-0007's explicit path validation, and ADR-0008's non-PDF Range support
remain applicable.

## Considered Options

- **Keep PDFs public and intercept `*.pdf` with Apache/LiteSpeed rules as
  permanent authorization:** rejected because a missed, disabled, or
  bypassed rule would expose bytes even when application authorization
  works. A temporary, host-tested storage-wide deny during maintenance
  has a different purpose and is removed before normal delivery resumes.
- **Authorize only the Next.js proxy:** rejected because old direct storage
  URLs bypass Next.js and Laravel while their physical files remain public.
