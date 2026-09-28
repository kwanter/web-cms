# Consistency Audit — Attachment Library Picker + Inline Media Players

> [!SUCCESS]
> REMEDIATION STATUS: RESOLVED — Finding F-1 (phantom requirement reference)
> was fixed in `plan/plan-feature-editor-attachment-library-picker-v1.0.md`
> §2 on 2026-09-22. Post-remediation score: **100/100**. Routing:
> `/tdd-write-code`.

## Audit Report [Review Iteration 1 — final]

- **Date:** 2026-09-22
- **Audited Pair:** `spec/spec-feature-editor-attachment-library-picker.md`
  v1.2 ↔ `plan/plan-feature-editor-attachment-library-picker-v1.0.md`
- **Analyst Persona:** Artifact Consistency Checker (`/tdd-analyze`)
- **Upstream note:** no PRD exists — the PRD-bypass policy applies; upstream
  traceability is anchored on the operator brief plus the v2 clarification
  report in `docs/audit/` (readiness 100/100).
- **Comparators:** `CONTEXT.md`, `docs/adr/0006/0007/0008`, the v1/v2
  clarification reports.

## Traceability (Spec → Plan): PASS

| Spec item | Plan coverage | Status |
| --- | --- | --- |
| REQ-001/002/003 (AC-001/002/003/015) | Ticket-004 | OK |
| REQ-004 (AC-012) | Ticket-002 + Ticket-005 | OK |
| REQ-005, SEC-001/002/003 (AC-009/010/011) | Ticket-001 + Ticket-002 | OK |
| REQ-006/009 (AC-014/021) | Ticket-005; viewer part pre-existing | OK |
| REQ-007/010 (AC-016/017/020/022/024) | Ticket-005 | OK |
| REQ-008, SEC-004 (AC-018/019/023) | Ticket-003 | OK |
| §4–§9 contracts/seams/commands/guardrails | Tickets 1–6 + RISK-001…004 | OK |

All 24 ACs and both SEC groups trace to a ticket; every ticket traces back to
a spec section. **Missing coverage: none.**

## Downstream → Upstream (Orphaned Items): PASS

Every ticket traces to a spec section (T1 → §4.1/REQ-005; T2 → §4.3;
T3 → REQ-008; T4 → §4.2; T5 → §4.5; T6 → §9.1 KL-004 checklist + §7
commands). **No dark features.**

## Lateral Contradictions: PASS

- Rejection ordering (400 traversal/query/fragment before 403 allowlist):
  identical in Spec §8/§4.3 and Plan Ticket-002.
- Header contracts: 206 + `Content-Range`/`Accept-Ranges`/`Content-Length`,
  200 + `Content-Length`/`Accept-Ranges`, `Range`-only forwarding — identical
  in REQ-008/§4.3 and Ticket-003.
- `data-pdf-embed` PDF-only emission: CON-002 ↔ Ticket-005.
- Focused test commands: Spec §7 ↔ plan VERIFY steps.

## Domain & ADR Audit: PASS

- Canonical terms used correctly: **Attachment-Eligible File**,
  **Inline Media Player**, **Attachment Block**, **Media Library**,
  **Safe Segment**; `_Avoid_` synonyms respected; `CONTEXT.md` reflects the
  v1.2 definitions.
- **ADR-0008 triple gate: PASS** — (1) hard to reverse (proxy URLs baked into
  published content), (2) surprising without context (first inline player;
  direct-storage alternative rejected with reasons), (3) real trade-off
  (documented alternatives + costs). ADR-0007 remains valid (previously
  gated).

## Testability & Coupling: PASS

- Mocks match Spec §6.2: `adminList` behind `MediaLibraryBrowser` (Ticket-004),
  upstream `fetch` (Tickets 002/003), real regex module under test
  (Ticket-001); no `attachmentProxyUrl` mocking inside dialog tests; the
  `pdfjs-dist` mock remains scoped to the existing AC-014 seam.
- No over-mocking traps; every RED step asserts rendered/output behaviour at
  a public seam.

## Findings

| ID | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| F-1 | LOW | Phantom REQ-012 ref in §2 | RESOLVED: REQ-004 (AC-012 via T5) |
| OBS-1 | INFO | AC-014: existing tested behaviour; T6 covers live | No action |
| OBS-2 | INFO | T6 is verification-only; commits only for fixes | No action |

Blast radius: 7 tracked files, all frontend; regression guards for existing
behaviour are planned (AC-006/007/013/020); no `backend/` touch (CON-001).

## Readiness Score

| Stage | Completeness | Clarity | Alignment | Total | Outcome |
| --- | --- | --- | --- | --- | --- |
| Pre-remediation | 39 | 28 | 30 | **97** | F-1 flagged |
| Final | 40 | 30 | 30 | **100** | PROCEED → `/tdd-write-code` |

- **Completeness 40/40:** all REQ-001…010, SEC-001…004, and AC-001…AC-024
  trace to tickets; no missing coverage, no orphans.
- **Clarity 30/30:** the single opaque mapping is fixed; seams, file paths,
  and verification commands are exact.
- **Alignment 30/30:** terms, ADR triple gates, constraints, and repo
  conventions verified against live documents.
- **Critical Flaw Veto:** not triggered.

Note: the residual MD025 warning on the spec is inherent to the mandatory
spec template (`title:` front matter + H1), present in every spec in this
repo; fixing it requires a repo-wide lint config ("ask first").

## Outcomes

- **User Decision Prompt outcome:** PROCEED (iteration 1).
- **Routing:** `/tdd-write-code` — execute
  `plan/plan-feature-editor-attachment-library-picker-v1.0.md` phase by phase,
  honouring the 🛑 approval gates.
- **Deployment note:** `web-cms-1.17.0` is built/verified and awaiting
  operator upload; this feature ships as the next release (1.18.0) via the
  existing build/package runbook after implementation.
