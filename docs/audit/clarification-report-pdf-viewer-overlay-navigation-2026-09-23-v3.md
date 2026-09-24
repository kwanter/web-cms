# TDD Clarification Report [Review Iteration 3]

<!-- markdownlint-disable -->

> **REMEDIATION STATUS: RESOLVED (plan revision; historical — the amended plan
> was subsequently approved for isolated TDD).**
> Projected readiness after the no-early-deploy gate and cutover ordering
> amendments: 37/40 completeness + 27/30 clarity + 28/30 alignment = 92/100;
> the earlier 79/100 veto below records the pre-remediation state. See
> `docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23-v5.md`.
> At this pre-approval checkpoint, no implementation, host rehearsal, or
> production migration was authorized.

> **Subsequent decision (2026-09-23):** The user approved the revised plan for
> isolated TDD execution only; the amended plan was then fully implemented
> (T01–T15). The 79/100 score below and the "Below Threshold" status are
> **historical pre-amendment records** and are not an outstanding
> implementation gate. Host and production permissions remain separate.

**Target Document:** `plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md` (first plan-specific execution-risk review)
**Readiness Score (historical):** 79/100 (critical-flaw veto until the plan is amended — since amended and approved)
**Status (historical):** Below Threshold for implementation at the time of this review; design direction clarified

**Score Breakdown (Quality Gate Rubric):**

- **Completeness (max 40):** 35/40 — the plan covers access, viewing, new-file
  lifecycle, legacy migration, and host tests; a production activation gate is
  still missing from the executable ticket sequence.
- **Clarity & Testability (max 30):** 26/30 — HTTP, browser, and host seams are
  measurable, but T02 collision handling, a legacy proxy-root owner, and the
  precise difference between isolated rehearsal and shippable host rules
  need tighter plan-level oracles.
- **Alignment & Constraints (max 30):** 27/30 — the chosen no-early-deploy
  strategy aligns with spec REQ-012–014 and ADR-0009, but the plan does not yet
  record this as a production activation prerequisite.
- **Weighted subtotal:** 88/100; **Critical Flaw Veto:** Triggered (maximum
  79/100 while the activation boundary is absent from the plan).

---

## 1. Critical Findings (Untestable Blockers)

- **Requirement / Section:** "Before enabling private delivery, inventory
  every PDF in the public disk" (`spec/spec-feature-pdf-viewer-overlay-navigation.md:219-226`).
  - **Testability Gap:** The task graph places T01/T02 ahead of T13/T14
    (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:34-50,136-175,407-454`).
    Code and tests on isolated disks are allowed, but the plan does not
    explicitly prohibit shipping that direct route or private-upload behavior
    to production before inventory reconciliation and external host proof.
    Existing physical PDFs bypass Laravel's missing-file rewrite
    (`backend/public/.htaccess:21-24`); deploying early could falsely imply
    private delivery while legacy bytes remain readable.
  - **Proposed Seam:** In the plan, separate *implement/test in an isolated
    branch* from *production deployment and activation*. Block all production
    deployment/activation of T01–T15 until T13 inventory is reconciled, T00/T14
    provide both-layout physical-file deny and missing-file routing evidence,
    and an operator separately authorizes the cutover. A CI pass or plan
    approval alone must not open this gate. Write a negative release checklist
    case for an incomplete inventory or failed host proof.

## 2. Resolved Items & Pre-Agreed Boundaries

- **Original Ambiguity:** Can T01/T02 be implemented before the legacy
  inventory required by spec REQ-012?
  - **Resolution & Boundary:** **Option A chosen by the user.** Code and tests
    may be built on this feature branch and on isolated fixture hosts, but
    production deployment and activation of *all* private PDF behavior are
    withheld until the full inventory, both-layout host evidence, and separate
    operator sign-off are complete. No new feature flag is required; no
    partial production release is allowed. This choice is not permission for
    host changes or production migration now.
  - **Target Seam:** T01/T02 phase gates plus a release/cutover preflight that
    fails closed if T13, T00/T14, or operator authorization is missing.

- **Original Ambiguity:** Does the document-audit score or the user's
  "Proceed" authorize executing the plan?
  - **Resolution & Boundary:** No. The previous three-artifact audit scored
    94/100 for **submitting** the Draft plan for approval
    (`docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23-v4.md:70-88`).
    Today's choice resolves an execution-risk question; it does not approve
    the still-unamended plan for coding or authorize host operations.
  - **Target Seam:** A revised plan approval gate and explicit operator
    authorization before each controlled-host rehearsal or cutover.

## 3. Assumed / Auto-Resolved / Out of Scope (The 20% Tail)

- **Scenario / Question:** T02 says a new private upload that collides with a
  legacy public path "refuses or chooses a distinct path"
  (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:164-169`).
  - **Handling:** `[Assumed / Auto-Resolved]` For a successful upload choose
    a distinct logical path; if safe allocation cannot be proven, fail the
    upload without touching old or new bytes. Pin both outcomes in the RED
    test instead of allowing an overwrite or shadowed URL.
- **Scenario / Question:** Inventory discovers PDFs outside the initial
  `attachments|media` proxy roots (spec REQ-003/007).
  - **Handling:** `[Assumed / Auto-Resolved]` Assign T13 ownership of recording
    any necessary extra root and its hostile-path tests before enabling
    public access; unknown paths remain denied or quarantined privately.
- **Scenario / Question:** T00 lists `backend/public/.htaccess` alongside its
  isolated-host harness (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:113-131`).
  - **Handling:** `[Assumed / Auto-Resolved]` Treat host rules as
    per-layout rehearsal fixtures only. Any deployable host-rule delta needs
    T14 evidence and separate operator approval; no rehearsal guard is
    silently packaged into a production release.
- **Scenario / Question:** Exact operator-run live-host fixture identities,
  credentials, or actual CDN configuration.
  - **Handling:** `[Assumed / Out of Scope]` These are supplied and verified
    during separately authorized rehearsal, never invented or logged in a
    documentation-only clarification.

## 4. Next Steps

1. The plan-owning author must amend the Draft plan with the chosen
   no-early-deploy gate and negative release preflight, then resolve the three
   plan-level oracles in Section 3. Do not silently mark T13/T14 completed.
2. Re-audit the amended plan against spec REQ-012–014 and ADR-0009; if the
   veto is removed and the score reaches at least 80, seek explicit approval
   of that **revised** plan before `/tdd-write-code`.
3. Host rehearsal, production deployment, and migration each require their
   own operator authorization and observable checks. No application tests,
   browser tests, host probes, or file migration were performed for this
   clarification.

No new business vocabulary or new hard-to-reverse decision was introduced;
`CONTEXT.md` and ADR-0009 do not need amendment for this choice.
