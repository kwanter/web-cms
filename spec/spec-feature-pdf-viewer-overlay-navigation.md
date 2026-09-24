---
title: PDF Viewer Overlay Navigation and Protected PDF Delivery
version: 1.2
date_created: 2026-09-23
last_updated: 2026-09-23
status: Approved
upstream_prd: docs/prd/prd-pdf-viewer-overlay-navigation.md
clarification_reports: docs/audit/clarification-report-pdf-viewer-overlay-navigation-2026-09-23.md, docs/audit/clarification-report-pdf-viewer-overlay-navigation-2026-09-23-v2.md
target_plan: /plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md
relevant_adrs: docs/adr/0006-pdf-attachment-same-origin-proxy.md, docs/adr/0007-attachment-proxy-media-folder-allowlist.md, docs/adr/0008-inline-media-playback-range-proxy.md, docs/adr/0009-private-pdf-delivery-cutover.md
remediation_audit: docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23-v2.md
---

# Technical Specification: PDF Viewer Overlay Navigation and Protected Delivery

## 1. Purpose and Scope

Implement PRD v1.2 FEAT-001–007 for CMS-managed PDFs: four navigable viewer
surfaces, accessible overlay controls, and publication- or credential-scoped
byte delivery through both historical direct storage URLs and the same-origin
proxy. The operator chose private storage for old and new PDF bytes and a
fail-closed maintenance-window cutover. This spec is a design contract, not
permission to perform the migration or modify application code.

Current state: `MediaUploadAction` writes all files to the public disk;
`MediaReplaceAction` keeps the existing disk; `MediaFile::url` derives URLs
from that disk. The cPanel public disk is a real directory under the web root.
The Next.js attachment proxy checks path syntax, not authorization, and
`backend/public/.htaccess` sends only missing physical files to Laravel.
The published viewer already uses pdf.js with a bottom toolbar. The Media
Library's `FilePreview` uses a PDF iframe. These are existing behaviors to
extend, not evidence of four-surface parity.

### 1.1 Out of Scope

- Changing non-PDF file access or presentation after cutover, external PDF URL
  behavior, upload size limits, or the attachment picker's immediate-selection
  behavior. The PRD v1.2 maintenance availability exception is in scope.
- Search, thumbnails, page picker, page-history persistence, or recall of
  bytes already downloaded or cached by a reader.
- A new public listing API or public access based solely on Media Library
  membership. No new user or PDF-content records are needed.

### 1.2 Open Questions and Assumptions

- **DECISION:** Store every CMS-managed PDF outside the document root, including
  legacy files; preserve `/storage/{path}` as the logical public URL, but serve
  its PDF bytes through an authorization-checked Laravel route. Keep non-PDF
  files on their existing public disk. User selected option A.
- **DECISION:** Use a brief write-frozen maintenance window for the cutover;
  inventory and move files, verify the direct and proxy paths, and keep PDF
  delivery closed on any failure. User selected option A.
- **DECISION:** A temporary, host-enforced deny of the entire web-served
  `/storage/` tree is permitted **only during cutover**, after a real-network
  check proves it blocks existing physical files. Non-PDF assets may be
  unavailable during this approved maintenance window and, on failure after
  denial begins, until safe restoration. Their normal public access must be
  verified before declaring the release complete. The user explicitly
  selected this option during audit remediation. This is not a steady-state
  authorization design.
- **ASSUMPTION:** Reuse the existing private `local` disk rooted at
  `storage/app/private` and preserve each file's storage-relative path;
  `MediaFile.disk` changes from `public` to `local` for matching PDFs. A
  separately named private disk is acceptable only if it enforces the same
  off-web-root invariant and old logical paths remain stable.
- **ASSUMPTION:** All published PDF references are discoverable in persisted
  post/page `content` as attachment-block anchors or ordinary anchors. If an
  inventory finds another CMS-managed reference format, it must be covered
  before release; never declare it public based on an approximate substring.
- **HOST VERIFICATION REQUIRED:** Both documented cPanel layouts must route
  a missing `/storage/...pdf` physical path to Laravel. If either does not,
  the release is blocked until an equivalent route and denial test work on
  that host. A tested, temporary web-server deny is used **before** moving
  still-public files; no `.htaccess` interception is trusted for permanent
  per-PDF authorization after the deny is removed.
- **PRODUCT APPROVAL RECORDED:** PRD v1.2 and this spec were approved by the
  user on 2026-09-23. Plan approval and three-artifact audit remain separate
  implementation gates; host changes and production migration need their own
  explicit operator authorization.

## 2. Definitions and Domain Model (Aligned with `CONTEXT.md`)

- **Editor Block:** The existing top-level TipTap item; an attachment block
  remains an Editor Block before, during, and after opening its PDF viewer.
  _Avoid_: section, widget, node (in user-facing copy).
- **Attachment-Eligible File:** A non-image Media Library file; the existing
  picker remains single-select. _Avoid_: document (unqualified), pickable file.
- **CMS-managed PDF:** A PDF stored by this CMS, identified from verified
  storage bytes and/or the existing MediaFile metadata, including legacy
  attachment and Media Library paths. This is a technical scope term, not a
  new entry in the business glossary.
- **Published reference:** An anchor to that exact CMS-managed PDF in the
  persisted `content` of a non-deleted post/page matching
  `Post::published()` (`status = published`, `published_at` absent or due).
  Attachment Block anchors and ordinary PDF links count equally. Draft,
  scheduled, and deleted content do not. This is a local access-rule phrase.
- **Logical PDF path:** The normalized storage-relative path (for example,
  `attachments/report.pdf` or `media/xYz123ab/2026/09/report.pdf`) shared by
  `MediaFile.path`, old `/storage/` URLs, and proxy paths; never a filesystem
  path supplied by the caller.
- **Relevant ADRs:** ADR-0006 keeps the same-origin pdf.js rationale;
  ADR-0007 keeps the explicit storage roots and segment validation; ADR-0008
  keeps Range forwarding for non-PDF media. ADR-0009 changes only PDF byte
  storage, authorization, and cutover.

## 3. Requirements, Constraints, and Guidelines

### 3.1 Delivery and authorization

- **REQ-001:** New PDF uploads through both attachment and Media Library
  endpoints, imported PDFs, and replacement files that become PDFs must be
  stored privately before returning success. Replacing a PDF with a non-PDF
  restores the existing public-file behavior only after the old private PDF
  has been safely removed. No PDF bytes may be written to a web-served path
  during normal operation or after a failed write/rollback.
- **REQ-002:** The MediaFile's logical path and published anchor shape stay
  compatible with stored `/storage/{path}` references even when its physical
  disk is private. Admin `url`, download, replace, trash, restore, bulk
  export, and importer operations must resolve the correct disk. A private
  disk's generated temporary URL is never returned as a permanent public
  link. Non-PDF wire shapes and delivery do not change.
- **REQ-003:** Register an exact Laravel direct-delivery contract for
  `/storage/{path}` when the physical PDF is absent. Both GET and HEAD must
  validate allowed roots/segments, reject traversal and unsupported paths,
  resolve only a private PDF at that logical path, and authorize before any
  body or partial body is streamed. No trusted client-selected origin, disk,
  or arbitrary relative path. Unknown, deleted, or unauthorized PDF => 404
  without bytes; malformed path => 400; unavailable authorized source => 404
  without bytes. Inventory must identify any legacy PDF outside the current
  `attachments|media` proxy roots; add only its necessary explicit root to
  the PDF-delivery allowlist, with a hostile-path test, rather than silently
  dropping that file or opening unrelated non-PDF paths. A PDF must never
  fall through to unguarded static delivery.
- **REQ-004:** Public authorization is evaluated against the current database
  state for **each newly initiated request**, including HEAD and Range; no
  cached public/private Boolean. Use `Post::published()` as the time/status
  authority and compare canonical storage paths from parsed persisted
  anchors. Recognize the backend's configured storage origin and relative
  `/storage/` links. A stored anchor fragment (for example, `#page=2`) is
  presentation-only and is removed before exact path matching; it does not
  authorize any additional file. Reject external origins, lookalike
  filenames, path-prefix matches, encoded traversal, and query strings as
  evidence of a reference. Signed-preview query proof is validated separately
  at the delivery boundary, never inferred from a stored anchor. Validate
  the exact link target, not `MediaUsageResolver::isUsed`
  (which also counts drafts/collections and cannot recognize all ordinary
  links). One remaining published reference keeps access; removing or
  unpublishing the last denies the next request.
- **REQ-005:** A valid, unexpired signed preview of post/page P is accepted
  only if the existing preview signature verifies for P's canonical preview
  route and P's **current persisted content** references the requested PDF.
  A different file, altered post/page ID, tampered signature, expired link,
  or removed reference denies bytes. The existing 15-minute expiry is the
  maximum; no CMS login is required. Reuse the canonical Laravel signature
  validation rules rather than treating possession of a path as permission.
- **REQ-006:** The existing authenticated CMS permissions remain in force.
  A CMS viewer requests bytes through an authenticated admin PDF seam using
  Sanctum session credentials and existing media-read policy (the current
  single-file media download is available to an authenticated admin). Do not
  issue a generic permanent public URL or let the Next.js server's API signing
  secret stand in for an end-user's authorization. Editor content access is
  also bounded by the existing post/page editor authorization.
- **REQ-007:** The Next.js `/api/attachment/{path}` route remains the public
  viewer's same-origin streaming proxy. It forwards only a validated logical
  path, optional single Range header, and, for signed draft preview only,
  the exact preview proof (`kind=posts|pages`, `id`, `expires`, `signature`)
  to the Laravel delivery seam. Each proof parameter must occur exactly once;
  unknown query parameters are rejected. The backend validates the proof
  against the matching canonical preview route and current persisted content;
  it independently authorizes every upstream request. The proxy never signs
  anonymous requests into privileged PDF reads. A 403/404 upstream denial
  yields a bodyless/non-PDF 404 response, not the old generic 502; transport
  failures may yield 502. Add a proxy root for a legacy PDF only after the
  inventory proves it necessary, and gate that root to verified private PDFs;
  keep non-PDF proxy behavior and ADR-0008 Range semantics unchanged.
- **SEC-001:** Direct, proxy, and admin PDF responses must have a restrictive
  cache policy (`Cache-Control: private, no-store`, and no public CDN caching).
  Responses to invalid previews and denials also use no-store. Preserve
  HTTP 200/206, Content-Type `application/pdf`, correct Content-Length,
  Content-Range/Accept-Ranges on valid ranged responses, and inline/download
  disposition as appropriate. Never leak signed parameters into error logs,
  redirects, Referer headers, or an unrelated PDF's URL. Existing locally
  cached copies cannot be recalled.

### 3.2 Viewer contract

- **REQ-008:** Reuse one pdf.js viewer behavior for published content,
  signed draft preview, an expandable Editor Block chip inside the editor
  canvas, and the Media Library's `FilePreview` detail dialog. Opening and
  closing the chip do not write TipTap content or clear unsaved edits. The
  attachment picker does not acquire a preview step. External PDF URLs
  preserve their current fallback/link behavior; no private PDF proof is
  attached to an external origin. Load pdf.js lazily only for surfaces with
  a PDF; keep the existing same-origin worker/CSP constraints.
- **REQ-009:** Transparent Previous/Next overlay controls are discoverable on
  pointer hover, keyboard focus, or first viewer tap. First touch only
  reveals; a later control tap advances exactly one page. Once revealed on
  touch, controls persist through navigation without a timeout, and a tap
  outside hides them. Overlay and retained bottom toolbar both display the
  current/total page state from one source and share one in-flight lock.
  Each viewer has independent page, reveal, and error state; the first
  successfully displayed page is page 1.
- **REQ-010:** At page 1/last page, identify the corresponding direction as
  unavailable; a single-page PDF exposes both as unavailable. Boundary
  controls remain focusable with an accessible unavailable state, so focus
  does not jump when a previously enabled action reaches the boundary;
  activating unavailable controls is a no-op. On success, announce the new
  page state to assistive technology without moving focus. On failure,
  announce the failure and retain the last successfully rendered canvas,
  page number, and internal scroll position. Initial failure reports no
  displayed page. Never swap in a canvas until its render succeeds.
- **REQ-011:** Navigation neither scrolls the surrounding page nor moves the
  viewer's viewport position. After success, begin at the top of the newly
  rendered PDF page; keep internal scrolling within a tall page. Keep the
  download action and bottom toolbar visible. If only rendering fails and
  source bytes still exist, download works; if source access fails, warn that
  download may fail without promising unavailable bytes.

### 3.3 Cutover and recoverability

- **REQ-012:** Before enabling private delivery, inventory every PDF in the
  public disk across all storage roots, including files not indexed by
  MediaFile, using extension, recorded MIME, and verified content type. Map
  duplicates, unrecognized URLs, published/draft references, path collisions,
  and importer-owned files. Include misleading extensions and every reachable
  alias or alternate public path; a suffix-only PDF scan is insufficient. An
  unknown or mismatched PDF is quarantined privately and denied until
  resolved, not left publicly readable.
- **REQ-013:** The approved cutover has these ordered, observable phases:
  (1) reconcile a dry-run inventory, map web-served storage roots for each
  deployed cPanel layout, preserve the existing host rules, and prepare
  recoverable backups **outside** all web roots; (2) freeze PDF writes and
  install a temporary web-server deny of the full public `/storage/` tree,
  covering every discovered alias; (3) while physical PDF files still exist,
  prove with fresh external GET, HEAD, and Range requests that both the
  historical direct URL and same-origin proxy return no PDF bytes, including
  for an atypical-extension PDF and a non-PDF fixture; (4) only after this
  proof, perform an idempotent journaled move preserving logical paths,
  verify each private copy's bytes and metadata, update its disk record,
  remove its web-root copy, and prove removal; (5) scan every public root
  again for PDF bytes, duplicates, symlinks, or aliases and reconcile the
  journal before lifting the deny. During phases 2–5, ordinary public
  non-PDF assets may also be unavailable; their original access must return
  before the release is declared complete, without changing steady-state
  access. If the temporary deny cannot be proven **before** moving any file,
  abort the cutover without claiming the old public deployment is private. After
  successful denial, any move/scan failure keeps the deny active and PDF
  delivery closed, potentially extending non-PDF unavailability until safe
  restoration; never resume the old public-PDF release as rollback.
- **REQ-014:** Rehearse phases 1–5 and actual denial on both cPanel layouts
  used. A `storage/.htaccess` guard or an equivalent host rule may be used
  only if fresh external requests prove it works on that layout; an app
  maintenance page or Laravel route test alone cannot prove physical-file
  denial. The guard may block Laravel's new `/storage/{path}` route while
  active: test its auth behavior in an isolated rehearsal, remove the guard
  only after zero public copies are verified, then immediately run real-host
  published, private, scoped-preview, expired-preview, and non-PDF checks on
  direct and proxy URLs. Re-enable the guard immediately if post-removal
  checks fail; restore service only after correction and repeat verification.
  Inspect CDN/cache configuration and invalidate controllable old responses;
  already downloaded copies remain outside recall. Restore the original
  host rule only after verifying it does not retain a broad storage deny.
  Rollback restores an authorization-capable application plus private bytes,
  never a release that serves PDFs from the public disk.

## 4. Interfaces and Data Contracts

### 4.1 HTTP and viewer contracts

| Boundary | Credential | Authorized result | Denial and notes |
| --- | --- | --- | --- |
| `GET/HEAD /storage/{path}` | None; published reference | 200 or 206 PDF, HEAD no body | 404 if no current published reference; exact old URL remains valid |
| `GET/HEAD /storage/{path}` | `kind` (`posts`\|`pages`), `id`, `expires`, `signature` | 200/206 only if signature and current draft reference match | 404 for unrelated file, expired/tampered proof, or wrong post/page |
| `GET/HEAD /storage/{path}` | Existing CMS session | 200/206 only if current account can read that MediaFile | 404 without an authorized principal; not needed for editor rendering |
| `GET/HEAD /api/attachment/{path}` | Same optional preview proof | Mirror authorized direct PDF status/headers | 404 on upstream denial, 502 only for transport failure; no privilege via server secret |
| Authenticated admin PDF read | Existing Sanctum session | Byte stream only for permitted CMS file; usable by editor and detail viewer | No anonymous access or externally shareable permanent token |

Preview proof uses the existing `PreviewUrl::for()` signed route parameters
(`expires`, `signature`) plus the post/page kind (`kind=posts|pages`) and `id`
required to verify that exact route (the `PdfSource` type carries these as
internal `postType`/`postId` fields; the wire query keys are `kind`/`id`).
Clients do not send a pre-authorized file list. Backends
check the current content and path on every byte request; publication
authorization takes precedence if the same PDF is independently public.
Signed proof appears only on the requested PDF URL, never on arbitrary
third-party links. Both frontends use a relative same-origin proxy path for
pdf.js; the backend's historical direct URL remains testable and usable.
For publication-based matching, ignore only a stored link's presentation
fragment; preserve strict origin and normalized path identity, and never
allow a query string in stored content to create a publication grant. Test
`/storage/attachments/report.pdf#page=2` as a grant for that PDF alone, and
an external host, prefix-lookalike path, or query-bearing anchor as a denial.

For the CMS editor and Media Library, use the authenticated admin transport
to fetch PDF bytes, then pass the bytes to pdf.js without exposing a
cross-origin public storage fetch. Reuse the existing authenticated media
download where the MediaFile ID is available; resolve older editor anchors
to a permitted MediaFile via a path-scoped admin read before fetching bytes.
The precise helper names may differ; no public `MediaFile` listing is added.

```typescript
type PdfSource =
  | { kind: "published"; path: string }
  | { kind: "preview"; path: string; postType: "posts" | "pages";
      postId: number; expires: string; signature: string }
  | { kind: "admin"; path: string; mediaFileId?: number };

type PdfViewerState = {
  displayedPage: number | null; // null until first successful render
  totalPages: number | null;
  pending: boolean;
  overlayVisible: boolean;
  error: string | null;
};
```

No browser-provided `isPublished`, `mediaFile.disk`, storage filesystem path,
or role claim is authoritative. The allowlisted logical path and proof are
untrusted input and are validated at the delivery boundary.

### 4.2 Data storage contract

`media_files` already contains `path`, `disk`, and `mime_type`; no new table
is required for this design. For indexed PDFs, `disk` points to the
off-web-root private disk and `path` retains its logical value. For non-PDF
files, existing records and public URLs remain unchanged. Publication
references are derived at request time from actual `posts.content` anchors
and `Post::published()` (including `deleted_at` filtering); no materialized
grant table may lag behind unpublish, reference removal, or scheduled status
changes. Optimize candidate lookup only without changing exact-match
semantics. A physically discovered unindexed PDF has no implicit public
grant; reconcile or quarantine it during inventory.

## 5. Acceptance Criteria and Testable Behaviors

| PRD scenarios | Observable technical result |
| --- | --- |
| AC-001/002/014/015 | Shared overlay/toolbar page state; one successful advance per activation, locked while pending, no wrap, stable outer scroll/viewer position; two viewers retain independent page, reveal, and error state |
| AC-003/009/012 | Failed render retains prior completed canvas/page/scroll and announces error; initial source failure claims no page; download visibility and honesty preserved |
| AC-004/005/006 | First touch reveals only, repeated navigation stays revealed, outside tap hides, single-page boundaries are inert |
| AC-007/008 | Keyboard focus remains on a focusable control at the boundary; accessible unavailable state and successful/error announcements |
| AC-010/016/017 | Published, signed preview, editor chip, and Media Library detail each have the navigable viewer; editor dirty state and picker behavior persist |
| AC-011 | Non-PDF access/presentation are unchanged after cutover; storage-wide maintenance may interrupt non-PDF delivery and a fail-closed extension may continue that interruption until safe restoration; verify original direct and proxy URL behavior before declaring release complete |
| AC-018 | External PDF link and viewer fallback behavior remain unchanged |
| AC-013/019/020/021 | Private, draft-only, and historical PDFs deny through both paths; published block/ordinary link grants; last-reference removal immediately revokes new requests |
| AC-022 | Valid signed preview reads only currently referenced PDF until expiry; tampering, different file/post, and expired proof deny through both paths |

## 6. Test Automation Strategy and Pre-Agreed Public Test Seams

### 6.1 Seam matrix

| Coverage | Public seam | Level | Real vs mocked |
| --- | --- | --- | --- |
| PDF upload/replacement/import + MIME transition | Existing admin HTTP upload/replace and importer command | Backend integration | Real SQLite, filesystem fake disks with independent public/private roots; no mocked storage policy |
| Publication, ordinary anchors, scheduled/deleted posts, legacy files, revocation | `GET/HEAD /storage/{path}` | Backend feature | Real DB and stored HTML; real access evaluator; file bytes on isolated disks |
| Preview kind/ID/signature/expiry and current reference | Signed preview HTTP route plus direct byte route | Backend feature | Real URL signing, frozen time, real DB; no stubbed verifier |
| Proxy denial, proof propagation, Range, HEAD, unknown query | `GET/HEAD /api/attachment/{path}` | Frontend route integration | Fake backend HTTP transport only; assert status/headers and no secret-based bypass |
| Viewer state, page failures, focus, touch, two viewers | User interaction with shared PDF viewer | Frontend component | Fake pdf.js page loading/render promise; real state/DOM events; assert completed canvas retained |
| Zero surrounding-page scroll and fixed viewer geometry (AC-001/003/010) | Published page, signed preview, editor canvas, and Media Library detail in an actual browser | Browser E2E | Real pdf.js and worker; multi-page PDF with differing sizes and one tall page; desktop and mobile viewports; no mocked DOM layout |
| Four surfaces and preserved authoring | Published/preview pages, Editor Block chip, `FilePreview` dialog, picker | Component/integration | Real surface composition, fake PDF bytes only; assert no TipTap content write |
| Pre-move storage denial, cutover, old URLs, physical bypass, and AC-011 non-PDF restoration | Host-level external GET/HEAD/Range requests before denial, during maintenance (including a failed-cutover rehearsal after denial), and after private relocation, with filesystem inventory in both cPanel layouts | Deployment rehearsal | Actual direct and proxy URL behavior, static routing/config, CDN behavior, and separate private/public directories; no mocked web server or application-only maintenance assertions |

### 6.2 Isolation and failure cases

- Test concurrent requests around unpublish and last-reference removal. A
  request authorized before the commit may finish; a request started after
  the commit must deny. Avoid depending on an asynchronously invalidated
  cache or background reference-index job for correctness.
- Exercise Range `206` and HEAD for an authorized published PDF and a denied
  PDF; malformed paths, duplicate or unknown preview parameters, encoded
  traversal, path aliases, external-host anchors, a PDF with a misleading
  extension, and a private file whose database row is absent all fail closed.
- Verify a preview for PDF A cannot read PDF B, even if A and B share a Media
  Library collection or the same draft editor. Confirm expired preview A can
  still be read when an independent published reference exists.
- Assert the old route's unconditional-public expectations and existing
  `MediaFile.disk = public` PDF fixtures are deliberately updated, not
  bypassed or skipped. Keep contract tests synchronized with any admin wire
  change; avoid changing wire keys if the existing shape suffices.
- Verify editor fetches use authenticated transport without caching sensitive
  bytes, and an anonymous caller cannot replay an admin PDF request.
- In each real-browser surface, measure `window.scrollY` and the viewer's
  `getBoundingClientRect().top/left` before and after Next/Previous across
  different page dimensions; compare CSS-pixel-aligned coordinates to avoid
  floating-point measurement noise without accepting visible movement. On
  success, assert the PDF scroll container starts at `scrollTop = 0`; after
  manual scrolling on a tall PDF page, verify that container scrolls while
  the surrounding page stays put. Use a mobile viewport as well as desktop.
  Component tests still prove failed-render canvas retention and in-flight
  locking; jsdom geometry is not evidence for AC-001/010.
- In the host rehearsal, check the temporary deny against a **physical**
  existing PDF under both direct and proxy URLs before moving any fixture;
  include an atypical extension and a non-PDF asset. Any response carrying
  PDF bytes blocks the cutover. Rehearse a failure after denial begins and
  assert the guard remains active until safe restoration. After removing the
  deny, repeat direct and proxy access checks and assert the non-PDF fixture
  again has its original public behavior before declaring release complete.

## 7. Project Structure and Executable Commands

- **Likely backend seams:** `backend/routes/web.php`, `backend/routes/api.php`,
  a dedicated PDF delivery controller/access service, `MediaUploadAction`,
  `MediaReplaceAction`, `MediaFile`, the WordPress media importer, and a
  rehearsable migration command. The plan must map every existing media
  deletion/export path before changing disk ownership.
- **Likely frontend seams:** `frontend/src/lib/attachment.ts`,
  `frontend/src/app/api/attachment/[...path]/route.ts`, public preview pages,
  the Editor Block canvas, `FilePreview`, and existing admin transport.
- **Verification after implementation:** `cd backend && composer test`,
  `cd backend && ./vendor/bin/phpstan analyse`,
  `cd backend && ./vendor/bin/pint --test`,
  `cd frontend && npm run test`, `cd frontend && npm run typecheck`,
  `cd frontend && npm run lint`, `cd frontend && npm run build:validation`.
  Never run backend preflight while a dev server is mid-request.

## 8. Implementation Guardrails

- **Always:** Start with failing tests at the HTTP and viewer seams; keep the
  private disk outside all web roots, verify cPanel rewrite behavior live,
  scan for duplicate public copies, host-test the temporary storage-wide
  deny **before** moving bytes, maintain auth on every PDF byte request,
  and retain non-PDF proxy/Range behavior after cutover. Reconcile older
  attachment specs and the relevant ADRs before writing code.
- **Ask first:** Running the actual migration, changing production host
  configuration, changing the deployment rollback mechanism, or relaxing
  publication/preview scope. The approved design is not deployment consent.
- **Never:** Restore PDFs to the public disk as rollback, count mere media
  usage or a supplied file ID as public authorization, trust the frontend
  API shared secret as end-user proof, weaken signed-preview expiry, expose
  off-web-root filesystem paths, skip tests, or add suppressions to pass CI.

## 9. Rationale, Context, and Architecture Decisions

ADR-0009 records the private-storage and maintenance-cutover decision.
ADR-0006/0007/0008 continue to explain same-origin reads, path roots, and
Range for media; their statements that **PDF** storage/proxy reads are public
are superseded by ADR-0009. Static files inside `PUBLIC_DISK_ROOT` bypass
Laravel entirely, so a proxy-only or UI-only authorization rule cannot
meet FEAT-007. Rewriting access to still-public files at a web-server layer
was rejected **as permanent PDF authorization** because a missed or disabled
rule would disclose bytes. A separately tested storage-wide host deny is
permitted only for the write-frozen maintenance interval. Moving PDFs off the
public disk makes the existing front controller capable of handling the old
URL after the temporary deny is removed, subject to explicit host-level
proof. A logical URL remains stable, but the physical bytes and
authorization authority change.
