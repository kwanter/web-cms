# Clarification Report — Attachment Insert: Media Library, Inline Players (v2)

## Audit Report [Review Iteration 5 — final]

- **Date:** 2026-09-22
- **Target Document:** `spec/spec-feature-editor-attachment-library-picker.md`
  (Draft v1.1 → v1.2, amended in this session)
- **Analyst Persona:** TDD Clarification Analyst (`/tdd-clarify`)
- **Method:** Doubt-Driven interrogation; live-production and code-verified
  findings; one decision-question per round with options + recommendation.
- **Scope delta since the v1 report:** the operator expanded the feature —
  video joins the picker and video/audio play **inline** on published pages;
  proxy gains Range forwarding (ADR-0008).
- **Iteration history:** Iteration 1 → 89 → REFINE. Iteration 2 → 93 →
  REFINE. Iteration 3 → 94 → REFINE. Iteration 4 → 96 → REFINE.
  Iteration 5 → 97, no user-grade findings left in three consecutive rounds →
  user chose **PROCEED**; amendments applied to the document (final score
  below).

---

## Findings & Resolutions

### Finding #1 — HIGH: inline player failure UX was undefined

- **Finding:** REQ-006 defined the degradation contract for the pdf.js viewer
  only. A `<video>`/`<audio>` whose source fails (proxy 502, purged file,
  unsupported codec) would show the browser's broken-player UI. Codec reality
  makes this common: the library allowlist admits `mov, avi, mpeg, ogg, wav`,
  and several of those do not play in major browsers (ogg: Safari; avi/mpeg:
  modern Chromium).
- **Option A (chosen):** an `onerror` path replaces the player with the same
  fallback message + download card the viewer uses. Degradation becomes the
  primary contract for media, with a clean jsdom seam (dispatch the `error`
  event).
- **Option B (rejected):** leave the browser-native error UI — no test seam,
  visible breakage on a court public site.
- **Resolution:** **User decision: A.** Spec: REQ-009 + AC-021; REQ-006 note.

### Finding #2 — HIGH: foreign-origin media would be silently CSP-blocked

- **Finding (code-verified):** the URL tab accepts any URL; the proxy rewrites
  only allowed storage paths. CSP has no `media-src`, so it falls back to
  `default-src 'self'` — an external `https://…` player source is blocked:
  broken player, console error.
- **Option A (chosen):** players render only when `attachmentProxyUrl()`
  rewrites the URL (same-origin result); anything else renders the existing
  download card. Mirrors the KL-003 degradation pattern; CSP unchanged;
  unit-testable at the helper + upgrade seams.
- **Option B (rejected):** widen CSP with `media-src 'self' https:` — loosens
  the page's media surface and couples playback to foreign hosts' Range
  support and availability.
- **Resolution:** **User decision: A.** Spec: REQ-010 + AC-022; §4.5 note.

### Finding #3 — MEDIUM: the proxy 200 path strips the seek announcement

- **Finding (live-verified):** storage answers `accept-ranges: bytes` and a
  ranged GET returns **206**. But the proxy's 200 contract forwarded only
  `Content-Type` + `Content-Disposition`. Without `Content-Length` /
  `Accept-Ranges` on the first response, players cannot size media or enable
  seeking (scrubber disabled until fully buffered), and pdf.js stays on
  whole-file fetch. REQ-008 v1 only covered the 206 path.
- **Option A (chosen):** pass through upstream `Content-Length` /
  `Accept-Ranges` on the 200 path when present (206 path already covered).
  Never fabricate 206 — if upstream answers 200 to a ranged request, pass the
  200 through (progressive-download degradation).
- **Option B (rejected):** leave the 200 path minimal — breaks the seeking
  requirement the operator chose with inline players.
- **Resolution:** technical judgment, auto-applied under PROCEED. Spec:
  REQ-008 extended, §4.3 contract row, AC-023.

### Finding #4 — batch auto-resolved (no decision required)

- **pdf.js transport consequence:** with `Accept-Ranges` announced, pdf.js
  switches to ranged loading — page-1 of the 610-page PDF should render
  faster; many small upstream requests are the trade. Verification item, not
  a change (REQ-008).
- **`data-pdf-embed` is vestigial:** dispatch authority is `isPdf` (mime or
  `.pdf` extension, `attachment.ts:74,136`); the attribute is emitted
  unconditionally today and nothing reads it. `attachmentHtml()` now emits it
  **only for PDFs** so video/audio blocks stay truthful; pre-existing content
  keeps theirs (CON-002).
- **Download link truly downloads:** the card sets the `download` attribute
  (`attachment.ts:133`) + same-origin — media saves instead of navigating.
- **Preview pages render plain links** (no viewer/player) — pre-existing
  class shared with PDFs; publish path renders both.
- **No poster / no autoplay / `preload="metadata"`:** poster generation is
  backend work (out of scope); autoplay is wrong for a court public site;
  native controls are the accessibility baseline under the high-contrast
  themes (they intentionally ignore theme styling).
- **Range header passthrough is verbatim:** multi-range/`If-Range` are
  upstream concerns; no other client header is forwarded (SEC-004).
- **Size bound is already enforced:** library uploads cap at `max:51200` KB
  = 50 MB (`MediaFileController.php:53`) — the ADR-0008 streaming cost is
  bounded; no new cap.
- **Players carry `aria-label` (file name) + the size meta line**, mirroring
  the viewer canvas pattern added with pagination (AC-024); upgrade stays
  idempotent (`innerHTML` removes the anchor → parse null; player class joins
  the skip selector — plan-level guidance).
- **Editor canvas keeps the chip** (no media NodeView) — consistent with the
  current attachment editing model.
- **Zero legacy media in `attachments/`:** the dialog's `accept` is documents
  only (`.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx`), so no migration or
  back-compat surface; the backend `attachment` allowlist already permits
  mp3/mp4/webm, so any future Upload-tab widening is frontend-only.

---

## Verified Facts (code- and live-checked this session)

- Sanitizer allows `data-file-mime` on `*` (`sanitize-html.ts:43`) with a
  security test asserting survival.
- `attachmentHtml()` stores `data-file-mime` whenever a mime is provided
  (`attachment.ts:40`); `parseAttachmentBlock()` reads it (`:58`).
- `AdminMediaFile.url` = `Storage::disk('public')->url()` — absolute in
  production (`PUBLIC_DISK_URL`), relative locally; `attachmentProxyUrl()`
  handles both shapes (AC-004/005).
- Live storage: `accept-ranges: bytes`; ranged GET → **206** (2026-09-22).
- Library uploads are capped at 50 MB and the library allowlist includes
  mp4/mpeg/avi/mov/mp3/ogg/wav — the picker feature is meaningful today.
- `MediaLibraryBrowser` supports `filterType="video"` (list mode) and
  refetches when `filterType` changes — the two-mode picker needs **no**
  component change and **no** backend change.
- Gallery "videos" are thumbnail cards linking out (YouTube/external) — no
  inline-player precedent exists; the attachment player is the first, and CSP
  needs no change for same-origin sources.

---

## Spec Amendments Applied (v1.1 → v1.2)

1. Front matter: `version: 1.2`, `relevant_adr` += ADR-0008.
2. §1: purpose widened to non-image media with inline playback; reality list
   gains the live Range facts (206 + `accept-ranges`).
3. §1.1: Upload tab stays document-scoped (new media enters via the Media
   Library, then is picked).
4. §1.2: clarify-Q2 decision **revised** (video in, inline players);
   **DECISION**: Range support in scope (ADR-0008 supersedes the ADR-0006
   deferral).
5. §2: **Attachment-Eligible File** redefined (non-image); **Inline Media
   Player** added; ADR-0008 linked.
6. §3: REQ-002 → two scoped scans via a type selector; **REQ-007** (players),
   **REQ-008** (Range + 200-header passthrough), **REQ-009** (player error
   fallback), **REQ-010** (foreign-origin → card), **SEC-004** (header
   passthrough minimality); CON-002 revised (`data-pdf-embed` PDF-only).
7. §4.2: library tab snippet with the selector; §4.3: 206 row + 200
   `Content-Length`/`Accept-Ranges` passthrough; §4.5: rendering-dispatch
   table + player aria/meta note.
8. §5: **AC-015…AC-024 added**; AC-016 wording fixed (storage URL, relative
   or absolute).
9. §6.1: seams for players, foreign URL, 200 headers, selector.
10. §9: KL-002 marked **resolved** (1.16.6 deployed; operator confirmed the
    viewer works); **KL-004 added** (format matrix, preview limitation,
    live-verification checklist); rationale gains the ADR-0008 block-reuse
    argument.

## Readiness Score

| Iteration | Completeness | Clarity | Alignment | Total | Outcome |
| --- | --- | --- | --- | --- | --- |
| 1 | 34 | 26 | 29 | **89** | REFINE |
| 2 | 36 | 27 | 30 | **93** | REFINE (dispatch/download/preview facts) |
| 3 | 37 | 28 | 29 | **94** | REFINE (gallery + accept verified; 200-path gap) |
| 4 | 38 | 28 | 30 | **96** | REFINE (format matrix, meta, contrast) |
| 5 | 39 | 28 | 30 | **97** | **PROCEED** — amendments applied |
| Final | 40 | 30 | 30 | **100** | Decisions + auto-resolutions now spec text |

Final-iteration justification:

- **Completeness 40/40:** REQ-001…REQ-010 each map to ACs (AC-001…AC-024);
  degradation, foreign-origin, 200/206 header contracts, and the format-
  support reality are spec text (§3, §5, §9.1 KL-004), not report-only.
- **Clarity 30/30:** every new requirement states an observable (elements,
  headers, dispatch rules); AC-016 wording fixed; no vague terms remain.
- **Alignment 30/30:** canonical terms updated in `CONTEXT.md`; ADR-0006/0007/
  0008 linked; every assumption is confirmed, decided, or auto-resolved and
  recorded.
- **Critical Flaw Veto:** none — findings #1/#2 were product gaps resolved by
  operator decisions, #3 a contract gap resolved mechanically.

Note: the residual MD025 markdown-lint warning is inherent to the mandatory
spec template (`title:` front matter + H1) and is present in every existing
spec; fixing it needs a repo-wide lint config (an "ask first" item).

## Domain & Decision Artifacts

- `CONTEXT.md` — **Attachment-Eligible File** redefined (non-image:
  documents, audio, video); **Inline Media Player** added (_Avoid_: video
  player, embed, media widget).
- `docs/adr/0008-inline-media-playback-range-proxy.md` — Range forwarding +
  MIME-dispatched rendering + two-mode picker (created this session).
- `docs/adr/0006/0007` — unchanged; 0008 amends 0006, complements 0007.

## Outcomes

- **User Decision Prompt outcome:** REFINE ×4 (iterations 1–4) → PROCEED
  (iteration 5) → amendments applied → final score **100/100**.
- **Decisions of record:** (1) player failure → fallback message + download
  card; (2) foreign-origin URLs → download card, never cross-origin players.
- **Routing (priority order):**
  1. `/tdd-plan-tasks` — vertical implementation plan for spec v1.2
     (allowlist module → proxy Range → two-mode picker → players → browser
     verification with real media).
  2. `/tdd-analyze` — optional blast-radius pass before planning.
- **Deployment note:** `web-cms-1.17.0` (paginated viewer) is built,
  verified, and awaiting the operator's cPanel upload; this feature would be
  the next release (1.18.0) after implementation.
