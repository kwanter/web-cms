# Clarification Report — File Attachments (PDF Viewer & Download Cards)

### Audit Report [Review Iteration 1]

- **Date:** 2026-09-21
- **Target Document:** `spec/spec-feature-editor-attachment-embed.md` (Draft v1.0)
- **Analyst Persona:** TDD Clarification Analyst (`/tdd-clarify`)
- **Method:** Doubt-Driven interrogation; code-verified findings; one decision-question per round with options + recommendation.

---

## Findings & Resolutions

### Finding #1 — CRITICAL: markup contract would NOT survive sanitization

- **Finding:** The §4.2 content markup carries `data-file-name` and `data-file-size`,
  but `lib/sanitize-html.ts` allows only `class, id, title, style, data-pdf-embed`
  on `*` — both attributes would be stripped, breaking AC-002 and AC-011, and
  invalidating the original SEC-002 claim ("sanitizer unchanged").
- **Option A (rejected):** drop both attributes; file name from `<a>` text only;
  AC-011 (size display) removed.
- **Option B (chosen):** extend the sanitizer `'*'` allowlist with
  `data-file-name` + `data-file-size` and extend the existing security test
  (`sanitize-html.security.test.ts`). Values are plain text (rendered via
  textContent) — no new XSS surface.
- **Resolution:** **User decision: B.** SEC-002 revised to: "sanitizer/purifier
  unchanged EXCEPT the additive `data-file-*` allowlist entries (tested)."

### Finding #2 — Proxy ignores HTTP Range → large-PDF degradation

- **Finding:** pdf.js uses Range requests for progressive loading; the planned
  proxy streams the full body and ignores `Range`, so large PDFs (up to 50 MB)
  fully download before the first page renders.
- **Option A (chosen):** v1 ships **without** Range support; the degradation is
  graceful (pdf.js fetches the whole file, then renders) and the spec documents
  the limitation. Court documents are typically small.
- **Option B (rejected for now):** pass `Range` through and return upstream `206`
  + `Content-Range` — viable follow-up with header-level tests, no content/format
  changes needed.
- **Resolution:** **User decision: A.** Documented as a known limitation in the
  spec/plan; follow-up candidate.

### Finding #3 — auto-resolved (no user decision required)

- PDF detection = **href extension only** (`.pdf`, case-insensitive). The phrase
  "or mime pdf" in REQ-005 was impossible (the markup carries no mime attribute)
  and is removed. Href without a recognizable extension → download card.
- Empty link text → file name falls back to the URL's last path segment.

---

## Outcomes

- **User Decision Prompt outcome:** **PROCEED** (score 98/100 ≥ 80) to
  `/tdd-plan-tasks`.
- **Spec disposition:** fold into the spec before/during planning:
  1. sanitizer allowlist += `data-file-name`, `data-file-size` (+ security test),
  2. proxy v1 = no Range support (documented limitation; 206 passthrough as
     follow-up),
  3. PDF detection = href extension only; name fallback from URL.

## Readiness Score (Review Iteration 1)

| Criterion | Weight | Score | Notes |
| --- | --- | --- | --- |
| Completeness | 40% | 39 | All REQs AC-covered; sanitizer fix folds in; Range limitation documented. |
| Clarity | 30% | 29 | Concrete seams (upgrade pass, proxy route, dialog); pdf.js deep render honestly manual/E2E. |
| Alignment | 30% | 30 | ADR-0006 linked; sanitizer exception now explicit; no impossible requirements remain. |
| **Total** | **100%** | **98** | Above the 80-point threshold. No Critical Flaw Veto. |

## Domain & Decision Artifacts

- `docs/adr/0006-pdf-attachment-same-origin-proxy.md` — same-origin proxy decision
  (created during the Specification phase).
- `CONTEXT.md` — untouched (no new domain terms; "attachment block" is
  implementation/UI vocabulary covered by the spec §2).
