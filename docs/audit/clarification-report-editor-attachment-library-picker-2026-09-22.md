# Clarification Report — Attachment Insert: Pick Files from the Media Library

## Audit Report [Review Iteration 3 — final]

- **Date:** 2026-09-22
- **Target Document:** `spec/spec-feature-editor-attachment-library-picker.md`
  (Draft v1.0 → v1.1, amended in this session)
- **Analyst Persona:** TDD Clarification Analyst (`/tdd-clarify`)
- **Method:** Doubt-Driven interrogation; live-production and code-verified
  findings; one decision-question per round with options + recommendation.
- **Iteration history:** Iteration 1 → score 95 → user chose **REFINE** with a
  live defect (PDF viewer broken in production). Iteration 2 → defect root-caused,
  score 94 → user set the target **refine to full marks**. Iteration 3 →
  amendments applied to the spec, re-scored below.

---

## Findings & Resolutions

### Finding #1 — HIGH: Media Library trash protection does not see attachments

- **Finding (code-verified):** `MediaUsageResolver` resolves usage from
  `posts.media_items` JSON + collections; the editor never writes
  `media_items`; `MediaTrashAction::trash()` does not consult usage. An
  inserted Attachment-Eligible File is treated as unreferenced → operator can
  trash it → 30-day purge removes the backing file → published attachment dies.
  Exposure already exists for every editor-uploaded attachment.
- **Option A (chosen):** document as a Known Limitation; the usage-tracking fix
  is backend work violating the spec's CON-001 and touching importer-owned
  data shape.
- **Option B (rejected):** content-scan in the resolver — fragile LIKE over
  HTML, delete-protection path already audited.
- **Option C (rejected):** write `media_items` on insert — item shape not
  guaranteed, only covers new inserts.
- **Resolution:** **User decision: A.** Recorded as spec §9 KL-001.

### Finding #2 — MEDIUM: picker universe (audio in, images out)

- **Finding:** `type=file` includes audio (mp3/ogg/wav — rendered as download
  cards) and excludes images/videos. The spec carried this as an ASSUMPTION.
- **Option A (chosen):** keep `type=file`; audio-as-download-card is a feature;
  images stay exclusive to the image dialog. Zero extra code.
- **Option B (rejected):** exclude audio — requires touching
  `MediaLibraryBrowser` (out of scope) or a backend filter (violates CON-001).
- **Option C (rejected):** `filterType="all"` — duplicates the image dialog.
- **Resolution:** **User decision: A.** Canonical term
  **Attachment-Eligible File** added to `CONTEXT.md`; spec §1.2 promoted from
  ASSUMPTION to DECISION; REQ-002 reworded.

### Finding #3 — HIGH: worker MIME blocks every PDF in production

- **Finding (live-verified):** On production, `/pdf.worker.min.mjs` is served
  as `application/octet-stream`. pdf.js v6.3.289 requires the worker to load as
  a module script; strict MIME checking fails, and the fake-worker fallback
  (`import(workerSrc)`) fails on the same grounds. Every published PDF degrades
  to the download message. Local dev is unaffected (`next dev` serves
  `text/javascript`). The proxy chain itself is healthy (verified: proxy 200 /
  4.3 MB / 2.6 s, direct storage 200, CSP `worker-src` falls back to
  `script-src 'self'`).
- **Option A (chosen):** separate hotfix via `/tdd-bug-report` (Prove-It);
  candidate fix = serve the worker from a `.js` path; spec REQ-004 records the
  dependency. A manual server MIME rule is rejected — the environment-specific,
  silently-failing class ADR-0006 already declined for CORS.
- **Option B (rejected):** fold the fix into this feature — delays a live
  incident behind feature approval.
- **Option C (rejected):** drop REQ-004 — guts the feature's core value.
- **Resolution:** **User decision: A.** Recorded as spec §9 KL-002 + REQ-004
  dependency note.

### Finding #4 — batch auto-resolved (no decision required)

- Origin mismatch (`PUBLIC_DISK_URL` ≠ API origin): download link still works,
  viewer degrades — recorded as spec §9 KL-003, testable via AC-014.
- Trashed library files never appear in the picker (SoftDeletes global scope) —
  recorded in §9 as a verified behaviour.
- Duplicate inserts are allowed and render duplicate blocks — matches the URL
  tab; recorded in §9.

---

## Spec Amendments Applied (v1.0 → v1.1)

1. Front matter: `version: 1.1`, `last_updated`, `clarification_report` link
   (audit trail restored).
2. §1.2: ASSUMPTION #2 promoted to **DECISION (clarify Q2)**; second resolved
   CLARIFICATION NEEDED (worker MIME) added.
3. §2/§3: canonical term **Attachment-Eligible File** adopted; REQ-002 reworded.
4. §3: REQ-004 rewritten with an observable outcome
   (`data-pdf-render-state="rendered"` + page canvas) and the explicit KL-002
   dependency; **REQ-006 added** — the viewer degradation contract.
5. §5: **AC-014 added** (degradation: fallback message, functional download
   link, `data-pdf-render-state="failed"`); AC-002 observable made explicit.
6. §6.2: `vi.mock("pdfjs-dist")` added to the allowed mocks for the AC-014 seam.
7. §9.1 added: KL-001 / KL-002 / KL-003 + verified behaviours.

## Readiness Score

| Iteration | Completeness | Clarity | Alignment | Total | Outcome |
| --- | --- | --- | --- | --- | --- |
| 1 | 37 | 29 | 29 | **95** | User chose REFINE (live PDF defect) |
| 2 | 36 | 29 | 29 | **94** | Root cause verified; target: full marks |
| 3 (final) | 40 | 30 | 30 | **100** | Amendments applied to the document |

Final-iteration justification:

- **Completeness 40/40:** REQ-001…REQ-006 each map to ACs; degradation,
  origin-mismatch, trashed-file, and duplicate-insert behaviours are now spec
  text (§5 AC-014, §9.1), not report-only; limitations and the blocking
  dependency are explicit.
- **Clarity 30/30:** REQ-004 and AC-002 state observables; AC-014 adds the
  degradation seam; no vague terms remain.
- **Alignment 30/30:** canonical term adopted and registered in `CONTEXT.md`;
  ADR-0006/0007 linked; clarification report linked from front matter; every
  assumption is either confirmed or converted to a decision.
- **Critical Flaw Veto:** none — Finding #3 is an external pre-existing defect,
  documented as a dependency rather than an internal contradiction.

Note: the residual MD025 markdown-lint warning is inherent to the mandatory
spec template (`title:` front matter + H1) and is present in all four existing
specs; it is a style rule outside the three scored axes and fixing it requires
a repo-wide lint config (an "ask first" item).

## Domain & Decision Artifacts

- `CONTEXT.md` — **Attachment-Eligible File** added under Editor
  (_Avoid_: document (unqualified), berkas lampiran, pickable file).
- `docs/adr/0007-attachment-proxy-media-folder-allowlist.md` — multi-segment
  allowlist decision (created during the Specification phase).
- `docs/adr/0006-pdf-attachment-same-origin-proxy.md` — unchanged; mechanism
  stands, allowlist scope extended by 0007.

## Outcomes

- **User Decision Prompt outcome:** REFINE (iteration 1) → refinements
  completed → final score **100/100**.
- **Routing (priority order):**
  1. **`/tdd-bug-report`** — worker MIME hotfix (KL-002). Production PDF
     viewing is down; ship independently of the feature.
  2. `/tdd-analyze` — blast radius for this spec.
  3. `/tdd-plan-tasks` — implementation plan (picker feature).
- **Spec disposition:** v1.1 amendments are already in the document; the plan
  phase consumes them directly (no pending fold-in).
