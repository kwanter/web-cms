# PRD–Spec–Plan Consistency Audit [Review Iteration 4]

> **Historical snapshot (as-of 2026-09-23).** Superseded by iteration 5 and by
> the approved plan: the plan was subsequently approved for isolated TDD
> execution, the implementation completed on
> `feature/pdf-viewer-overlay-navigation` (T01–T15), and local
> Chromium/loopback browser handoffs were recorded (T07–T10). Only the
> **host-level** rehearsal (T00/T14) and production cutover remain blocked on
> operator authorization. Statuses below are not the current release gate.

**Readiness Score:** 94/100 (planning handoff only)
**Disposition:** Draft plan may be submitted for approval; implementation is not authorized.
**Scope:** PRD v1.2 ↔ technical specification v1.2 ↔ implementation plan v1.0, with ADR-0009 and `CONTEXT.md` as constraints.

This is a new three-artifact audit. Iterations 1–3 remain historical records;
this report does not retroactively change their findings. It assesses written
contracts, not working software or a completed host rehearsal.

## 1. Readiness Score

| Dimension | Score | Evidence |
| --- | ---: | --- |
| Completeness | 38/40 | All 22 PRD acceptance scenarios appear in both spec and plan matrices; seven product features, delivery paths, four viewing surfaces, lifecycle, and cutover have test-first slices. At the time of this audit no host or browser evidence existed yet; **host-level denial evidence is still pending**, while local Chromium/loopback browser evidence (T07–T10) was recorded later. |
| Clarity | 28/30 | The plan pins browser geometry/fixture oracles and external host evidence, including failure recovery. Per-host rule choice and real permission fixtures must be established during rehearsal/implementation. |
| Alignment | 28/30 | Correct target links, shared glossary, approved PRD/spec and accepted ADR agree with the Draft plan on temporary non-PDF denial and restoration. The plan still needs separate approval and an execution-risk review. |
| **Total** | **94/100** | **No critical-flaw veto for plan approval.** |

The user explicitly approved PRD v1.2, spec v1.2, and ADR-0009 as **design
documents** on 2026-09-23. At the time of this audit the implementation plan
remained Draft (**historical — the plan was later approved for isolated TDD**);
document approval does not authorize a host rehearsal, deployment, or a
production migration.

## 2. Bidirectional Traceability

| PRD outcome | Spec contract | Plan tickets | Audit result |
| --- | --- | --- | --- |
| FEAT-001–005; AC-001–010/012/014–017: four surfaces, stable position, touch/keyboard, errors, independent viewers | REQ-008–011; acceptance and seam tables in spec §§5–6 | T07–T10 and T15; authenticated source via T06, signed source via T05 | Covered, including non-mocked browser geometry. |
| FEAT-006; AC-011/018: non-PDF/external parity and approved temporary outage | REQ-007–008/013–014; spec §5 AC-011 | T00, T03, T10, T14–T15 and rollback §6 | Covered: non-PDF access must return before release completion. |
| FEAT-007; AC-013/019–022: private new/legacy PDFs, published refs, revocation, signed-preview scope | REQ-001–007/012–014, SEC-001; spec §§4–6 | T01–T06, T11–T14 and T15 | Covered at direct/proxy and authenticated boundaries; no mock-host substitute. |

The PRD enumerates FEAT-001–007 and AC-001–022; an exact-number expansion of
the slash and range notation confirmed AC-001–022 in the spec §5 matrix
(`spec/spec-feature-pdf-viewer-overlay-navigation.md:330-342`) and plan §5
matrix (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:481-490`).
The PRD target spec (`docs/prd/prd-pdf-viewer-overlay-navigation.md:7`) and
spec target plan (`spec/spec-feature-pdf-viewer-overlay-navigation.md:9`)
both resolve to existing files. `Attachment-Eligible File` matches the PRD
definition (`docs/prd/prd-pdf-viewer-overlay-navigation.md:52-54`) and the
shared glossary (`CONTEXT.md:69-72`); the plan uses the same term.

## 3. Security and Cutover Consistency

- **Direct and proxy authorization:** The spec requires authorization on every
  newly initiated GET, HEAD, and Range request, with publication checked from
  persisted references and preview proof checked for the exact post/page and
  file (`spec/spec-feature-pdf-viewer-overlay-navigation.md:122-181`). Plan
  T01/T03–T06 exercise both routes, revocation, expiry, and existing admin
  permissions; the proxy does not sign anonymous requests as a privileged
  server (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:137-258`).
- **No physical-file bypass:** ADR-0009 requires proving temporary denial of
  the full public storage tree **while old PDFs still exist**, before moving
  any bytes (`docs/adr/0009-private-pdf-delivery-cutover.md:16-27`). The spec
  gives the ordered freeze/deny/proof/move/rescan sequence and the fail-closed
  extension (`spec/spec-feature-pdf-viewer-overlay-navigation.md:227-262`).
  Plan T00 and T14 require fresh external direct/proxy probes on both cPanel
  layouts, not a Laravel-only maintenance test. T13 alone is not host proof.
- **Non-PDF access:** PRD AC-011 explicitly permits temporary non-PDF denial
  during maintenance and its fail-closed extension, but requires access via
  the same URLs restored before release completion
  (`docs/prd/prd-pdf-viewer-overlay-navigation.md:334-342`). Plan T00/T14
  baseline/during/after checks and rollback §6 preserve this distinction.
- **Lifecycle and collision:** Plan T02 now tests a new private upload's
  logical-path collision with an old public file; T11–T12B cover replace,
  gated import, trash/restore, export, and permanent deletion. T13 inventories
  unexpected and misleading-extension legacy bytes before any real move.
  These are future RED assertions, not evidence that the risks are solved.

## 4. Findings and Remaining Gates

**Critical blockers to submitting the Draft plan for approval:** None.

**Implementation gates still open:**

1. Obtain **explicit approval of the Draft plan**; design-document approval
   alone is not plan approval (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:18-22,73-76`).
2. Conduct the plan's `/tdd-clarify` execution-risk review and resolve any
   discovered blocking testability or cutover gap before `/tdd-write-code`
   (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:524-528`).
3. Before changing any host, obtain separate authorization for the isolated
   host rehearsal. The real two-layout deny/routing proof is an execution
   gate; a Laravel unit test cannot prove physical-file denial
   (`spec/spec-feature-pdf-viewer-overlay-navigation.md:248-260`).
4. Before production migration or deployment, obtain separate operator
   authorization, reconcile every old PDF and public alias, and retain a
   fail-closed rollback. Neither this score nor plan approval authorizes
   production operations (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:489-507`).

**Assumed / backlog:** Reconcile ADR-0007/0008 and the shared glossary across
the separate attachment-picker integration; do not silently carry the other
branch's uncommitted picker plan into this branch. Verify real-host rules and
the exact browser fixture during execution, rather than marking them passed
from documentation alone.

## 5. Verification and Decision

- Checked all 22 AC IDs in the PRD and both matrices, seven FEAT IDs in the
  PRD, and target-spec/target-plan file existence using a local read-only
  script. A first check failed because it did not expand `AC-001/002`; the
  corrected check passed. This is an artifact check, **not** an application
  test, real-browser test, or host rehearsal.
- Compared the approved PRD and spec, accepted ADR, Draft plan, and glossary
  against historical audit v3. Earlier broken-link and glossary findings are
  resolved in these current artifacts; earlier reports remain untouched.

**Decision required:** Readiness is **94/100**, above the 80-point planning
threshold. **PROCEED** to explicit plan approval and execution-risk
clarification, or **REFINE** the Draft plan first? Neither choice implicitly
authorizes implementation or production cutover.
