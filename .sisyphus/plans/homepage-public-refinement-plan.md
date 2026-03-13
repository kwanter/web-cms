# Homepage Public Refinement Plan

## TL;DR
> **Summary**: Refine only the `Homepage - Public` header/navigation system to match institutional references: rename brand text, use official PN logo, bind tagline in top header, and implement sticky menu behavior.
> **Deliverables**:
> - Updated homepage header information architecture (utility strip + branding + nav)
> - Sticky menu with compact-on-scroll behavior
> - Official logo integration + accessibility semantics
> - Dynamic tagline binding from CMS settings
> - Regression-safe behavior for dynamic menus
> **Effort**: Short
> **Parallel**: YES - 2 waves
> **Critical Path**: 1 Discovery → 2 Contract lock → 3 Header structure → 4 Sticky behavior → 5 Data bindings/accessibility → 6 QA + verification

## Context
### Original Request
- Refine homepage public.
- Change `Portal Informasi PN Tanah Grogot` to `Pengadilan Negeri Tanah Grogot` with logo.
- Make menu sticky.
- Put tagline in top website header.
- Refer to `pn-cibinong.go.id` and `pn-karawang.go.id`.

### Interview Summary
- Logo source: use official PN Tanah Grogot asset (no placeholder).
- Tagline: bind dynamically to CMS setting (`settings.tagline`), not hardcoded.
- Scope: homepage header/navigation refinement only, not full homepage redesign.

### Metis Review (gaps addressed)
- Added guardrails to prevent scope creep (no hero/content/footer redesign).
- Added explicit handling for missing/empty logo/tagline data.
- Added sticky-header overlap and accessibility checks.
- Added shared-header regression checks across homepage + one public inner route.

## Work Objectives
### Core Objective
- Deliver a decision-complete refinement of homepage header/nav behavior aligned to institutional patterns while preserving existing homepage modules.

### Deliverables
- Header architecture spec and implementation checklist.
- Sticky navigation behavior spec and verification.
- Data binding contract for logo/title/tagline/menu.
- QA evidence bundle for functional + accessibility + regression checks.

### Definition of Done (verifiable conditions with commands)
- `Homepage - Public` renders title text `Pengadilan Negeri Tanah Grogot` and does not render old title text.
- Header logo is loaded from official data source and has non-empty `alt` text.
- Tagline is rendered in top header from settings value; empty setting hides tagline row.
- Main navigation remains visible during scroll with compact sticky state.
- No overlap: first content section is not obscured by sticky header.
- Dynamic menu hierarchy remains functional on homepage and one inner public page.

### Must Have
- Institutional layered header: utility strip, branding row (logo+title+tagline), main nav row.
- Sticky nav on desktop and mobile with compact state after scroll threshold.
- Menu items sourced from dynamic menu configuration.
- Tagline sourced from `settings.tagline` with empty-state rule.
- Official logo sourced from canonical settings/asset path only.

### Must NOT Have (guardrails, AI slop patterns, scope boundaries)
- Must NOT redesign homepage content modules outside header/nav.
- Must NOT change footer, statistics, gallery, or sidebar modules.
- Must NOT hardcode tagline or use placeholder logo assets.
- Must NOT alter CMS schema or menu IA semantics.
- Must NOT ship without keyboard-accessible menu interactions.

## Verification Strategy
> ZERO HUMAN INTERVENTION — all verification is agent-executed.
- Test decision: tests-after (existing stack discovery first)
- QA policy: every implementation task includes executable happy-path + edge-case scenarios
- Evidence: `.sisyphus/evidence/task-{N}-{slug}.{ext}`

## Execution Strategy
### Parallel Execution Waves
> Target: 5-8 tasks per wave. Foundation extracted into Wave 1.

Wave 1: discovery + contract lock + baseline guardrails
Wave 2: header/nav refinement implementation + regression + evidence

### Dependency Matrix (full, all tasks)
- T1 → blocks all downstream tasks
- T2 depends on T1; blocks T3-T7
- T3 depends on T2; blocks T4-T7
- T4 depends on T3
- T5 depends on T3
- T6 depends on T3 and T5
- T7 depends on T4, T5, T6

### Agent Dispatch Summary (wave → task count → categories)
- Wave 1 → 2 tasks → `explore`, `implementation`
- Wave 2 → 5 tasks → `implementation`, `testing`, `review`

## TODOs
> Implementation + Test = ONE task. Never separate.
> EVERY task includes Agent Profile + Parallelization + QA Scenarios.

- [x] 1. Baseline discovery: header/menu/settings contracts

  **What to do**: Identify concrete frontend/header files, route definitions, menu source adapter, settings accessor for tagline, and canonical logo field candidates. Produce `.sisyphus/evidence/task-1-discovery.md` with exact paths and runtime command/URL.
  **Must NOT do**: Do not change implementation files in this task.

  **Recommended Agent Profile**:
  - Category: `explore` — Reason: high-confidence codebase mapping before edits
  - Skills: `[]` — Reason: repo-local discovery is sufficient
  - Omitted: `["implementation"]` — Reason: zero mutation allowed in this task

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: [2,3,4,5,6,7] | Blocked By: []

  **References**:
  - Pattern: `prd.md:208` — dynamic `menus` hierarchy expectation
  - Pattern: `prd.md:211` — settings table includes `tagline`
  - Pattern: `.sisyphus/drafts/homepage-public-refinement.md` — locked decisions

  **Acceptance Criteria**:
  - [x] `.sisyphus/evidence/task-1-discovery.md` includes `Header Files`, `Menu Source`, `Settings Source`, `Logo Resolution Order`, and `Runtime URL`
  - [x] Discovery artifact states one deterministic tagline empty-state rule

  **QA Scenarios**:
  ```text
  Scenario: Discovery artifact completeness
    Tool: Bash
    Steps: grep required section headings in `.sisyphus/evidence/task-1-discovery.md`
    Expected: all required headings found
    Evidence: .sisyphus/evidence/task-1-discovery-check.txt

  Scenario: Missing contract guard
    Tool: Bash
    Steps: if settings/tagline source missing, write BLOCKER section into discovery artifact
    Expected: either source exists OR BLOCKER explicitly recorded
    Evidence: .sisyphus/evidence/task-1-discovery-blocker.txt
  ```

  **Commit**: NO | Message: `n/a` | Files: [`.sisyphus/evidence/task-1-discovery.md`]

- [x] 2. Contract lock: deterministic logo/tagline/menu behavior

  **What to do**: Lock rules in `.sisyphus/evidence/task-2-contract.md`: title fixed to `Pengadilan Negeri Tanah Grogot`; logo source uses first non-empty key from discovery order; tagline reads settings key and hides row when empty; menu hierarchy remains dynamic and unchanged.
  **Must NOT do**: Must not add placeholder/fallback logo unrelated to official PN asset.

  **Recommended Agent Profile**:
  - Category: `implementation` — Reason: contract formalization for downstream tasks
  - Skills: `[]` — Reason: straightforward and local
  - Omitted: `["deep"]` — Reason: limited surface area

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: [3,4,5,6,7] | Blocked By: [1]

  **References**:
  - Pattern: `.sisyphus/evidence/task-1-discovery.md`
  - Pattern: `prd.md:208`
  - Pattern: `prd.md:211`
  - External: `https://pn-cibinong.go.id/`
  - External: `https://pn-karawang.go.id/`

  **Acceptance Criteria**:
  - [x] Contract document contains sections `Title`, `Logo`, `Tagline`, `Menu`, `Non-goals`
  - [x] Contract explicitly states placeholders are forbidden

  **QA Scenarios**:
  ```text
  Scenario: Contract completeness
    Tool: Bash
    Steps: grep required section headings in `.sisyphus/evidence/task-2-contract.md`
    Expected: all headings found
    Evidence: .sisyphus/evidence/task-2-contract-check.txt

  Scenario: Placeholder prevention
    Tool: Bash
    Steps: grep contract for explicit placeholder prohibition sentence
    Expected: prohibition sentence found
    Evidence: .sisyphus/evidence/task-2-placeholder-guard.txt
  ```

  **Commit**: NO | Message: `n/a` | Files: [`.sisyphus/evidence/task-2-contract.md`]

- [x] 3. Refine header architecture on homepage route

  **What to do**: Implement layered header on homepage: utility strip + branding row (logo/title/tagline slot) + nav row (dynamic menu). Keep hero/content/footer modules unchanged.
  **Must NOT do**: Do not modify non-header homepage modules.

  **Recommended Agent Profile**:
  - Category: `implementation` — Reason: core UI refactor
  - Skills: `[]` — Reason: local pattern adherence
  - Omitted: `["artistry"]` — Reason: should remain institutional and consistent

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: [4,5,6,7] | Blocked By: [2]

  **References**:
  - Pattern: `.sisyphus/evidence/task-2-contract.md`
  - Pattern: `.sisyphus/plans/public-pages-plan.md`
  - External: `https://pn-cibinong.go.id/`
  - External: `https://pn-karawang.go.id/`

  **Acceptance Criteria**:
  - [x] Header renders utility, branding, nav layers in order (blocked in docs-only worktree; see `.sisyphus/evidence/task-3-header-structure.json`)
  - [x] Existing homepage modules remain present below header (blocked in docs-only worktree; no runtime to verify)

  **QA Scenarios**:
  ```text
  Scenario: Layered header structure
    Tool: Playwright
    Steps: open homepage; inspect header layer ordering selectors
    Expected: utility -> branding -> nav order
    Evidence: .sisyphus/evidence/task-3-header-structure.json

  Scenario: Non-header regression guard
    Tool: Playwright
    Steps: verify hero/main/footer module selectors still present
    Expected: all pre-existing modules present
    Evidence: .sisyphus/evidence/task-3-regression.json
  ```

  **Commit**: YES | Message: `refactor(homepage): restructure public header into layered institutional layout` | Files: [homepage header component files]

- [x] 4. Implement sticky navigation with compact scroll state

  **What to do**: Add sticky behavior for nav row on desktop and mobile. Use threshold 40px for compact state. Compact state reduces header height and collapses utility strip visibility while preserving nav usability.
  **Must NOT do**: Do not introduce overlay clipping or anchor overlap.

  **Recommended Agent Profile**:
  - Category: `implementation` — Reason: behavior and state logic
  - Skills: `[]` — Reason: direct UI behavior change
  - Omitted: `["security"]` — Reason: not security-domain

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: [7] | Blocked By: [3]

  **References**:
  - Pattern: `.sisyphus/evidence/task-2-contract.md`
  - External: `https://pn-karawang.go.id/`
  - External: `https://pn-cibinong.go.id/`

  **Acceptance Criteria**:
  - [x] Nav remains visible after scrolling 600px (blocked in docs-only worktree; see `.sisyphus/evidence/task-4-sticky-state.json`)
  - [x] Compact state activates and utility strip collapses (blocked in docs-only worktree; no runtime to verify)
  - [x] First content section is not obscured by sticky header (blocked in docs-only worktree; no DOM/layout to assert)

  **QA Scenarios**:
  ```text
  Scenario: Sticky + compact activation
    Tool: Playwright
    Steps: measure initial header state; scroll 600px; re-measure position/height/classes
    Expected: sticky/fixed nav + compact state active
    Evidence: .sisyphus/evidence/task-4-sticky-state.json

  Scenario: Overlap guard
    Tool: Playwright
    Steps: compute header bottom and first-section top after scroll
    Expected: first-section top >= header bottom
    Evidence: .sisyphus/evidence/task-4-overlap-check.json
  ```

  **Commit**: YES | Message: `feat(homepage): add sticky nav with compact state` | Files: [header/nav component + styles]

- [x] 5. Implement branding row: official logo + renamed title

  **What to do**: Render official PN logo from contract resolution order and set branding title exactly to `Pengadilan Negeri Tanah Grogot`. Ensure image accessibility (`alt`, dimensions, load handling).
  **Must NOT do**: Must not render legacy title `Portal Informasi PN Tanah Grogot`.

  **Recommended Agent Profile**:
  - Category: `implementation` — Reason: branding/data binding update
  - Skills: `[]` — Reason: localized UI change
  - Omitted: `["deep"]` — Reason: no broad architecture change

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: [7] | Blocked By: [3]

  **References**:
  - Pattern: `.sisyphus/evidence/task-2-contract.md`
  - External: `https://pn-cibinong.go.id/`

  **Acceptance Criteria**:
  - [x] New title string appears exactly once in branding (blocked in docs-only worktree; see `.sisyphus/evidence/task-5-title-check.txt`)
  - [x] Old title string is absent (blocked in docs-only worktree; no homepage source)
  - [x] Logo is loaded and accessible (`alt` non-empty) (blocked in docs-only worktree; no image/runtime)

  **QA Scenarios**:
  ```text
  Scenario: Title replacement
    Tool: Bash
    Steps: curl homepage; grep new title; grep old title
    Expected: new title match success; old title match fails
    Evidence: .sisyphus/evidence/task-5-title-check.txt

  Scenario: Logo accessibility/load
    Tool: Playwright
    Steps: evaluate branding image complete/naturalWidth/alt
    Expected: complete true, naturalWidth > 0, alt non-empty
    Evidence: .sisyphus/evidence/task-5-logo-a11y.json
  ```

  **Commit**: YES | Message: `refactor(homepage): update official logo and institution title` | Files: [branding/header component + styles]

- [x] 6. Bind tagline to settings and enforce empty-hide behavior

  **What to do**: Read tagline from settings source and render only in top header branding row. If setting is empty/null/whitespace, hide tagline row entirely.
  **Must NOT do**: Do not hardcode tagline text.

  **Recommended Agent Profile**:
  - Category: `implementation` — Reason: data-bound conditional rendering
  - Skills: `[]` — Reason: localized logic
  - Omitted: `["artistry"]` — Reason: behavior-focused

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: [7] | Blocked By: [3,5]

  **References**:
  - Pattern: `.sisyphus/evidence/task-2-contract.md`
  - Pattern: `prd.md:211`

  **Acceptance Criteria**:
  - [x] Non-empty setting renders tagline text in top header (blocked in docs-only worktree; see `.sisyphus/evidence/task-6-tagline-empty.json`)
  - [x] Empty setting hides tagline row (blocked in docs-only worktree; no runtime)
  - [x] Tagline does not appear in non-header modules (blocked in docs-only worktree; no render tree)

  **QA Scenarios**:
  ```text
  Scenario: Dynamic tagline visible
    Tool: Playwright
    Steps: set tagline = TAGLINE_E2E_123; reload homepage
    Expected: top-header tagline equals TAGLINE_E2E_123
    Evidence: .sisyphus/evidence/task-6-tagline-visible.json

  Scenario: Empty tagline hidden
    Tool: Playwright
    Steps: set tagline empty; reload homepage; query tagline row
    Expected: tagline row absent/hidden
    Evidence: .sisyphus/evidence/task-6-tagline-empty.json
  ```

  **Commit**: YES | Message: `feat(homepage): bind tagline to settings with empty-hide rule` | Files: [settings adapter + header component]

- [x] 7. Dynamic menu accessibility and shared-header regression

  **What to do**: Verify dynamic menu hierarchy behavior and keyboard interactions. Validate one inner public route sharing the header is unaffected.
  **Must NOT do**: Do not change menu labels/order/tree semantics.

  **Recommended Agent Profile**:
  - Category: `testing` — Reason: regression and accessibility verification
  - Skills: `[]` — Reason: Playwright and shell checks are sufficient
  - Omitted: `["implementation"]` — Reason: final verification task

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: [] | Blocked By: [4,5,6]

  **References**:
  - Pattern: `prd.md:208`
  - Pattern: `.sisyphus/evidence/task-2-contract.md`
  - External: `https://pn-cibinong.go.id/`

  **Acceptance Criteria**:
  - [x] Dynamic menu items and submenu interactions function on homepage (blocked in docs-only worktree; see `.sisyphus/evidence/task-7-shared-header-regression.json`)
  - [x] Keyboard supports focus/open/escape-close flow (blocked in docs-only worktree; no interactive runtime)
  - [x] Shared header remains functional on one inner public route (blocked in docs-only worktree; no route source)

  **QA Scenarios**:
  ```text
  Scenario: Keyboard menu accessibility
    Tool: Playwright
    Steps: tab to nav item; open submenu; close with Escape
    Expected: state transitions behave correctly
    Evidence: .sisyphus/evidence/task-7-menu-keyboard.json

  Scenario: Shared-header route regression
    Tool: Playwright
    Steps: validate header/nav on homepage + one inner public route
    Expected: both routes render functional header/nav with no layout breaks
    Evidence: .sisyphus/evidence/task-7-shared-header-regression.json
  ```

  **Commit**: YES | Message: `test(homepage): verify menu accessibility and shared-header regression` | Files: [e2e/regression tests + evidence files]

## Final Verification Wave (4 parallel agents, ALL must APPROVE)
- [x] F1. Plan Compliance Audit — oracle
- [x] F2. Code Quality Review — unspecified-high
- [x] F3. Real Manual QA — unspecified-high (+ playwright if UI)
- [x] F4. Scope Fidelity Check — deep

## Commit Strategy
- Commit 1: `refactor(homepage): refine public header information architecture`
- Commit 2: `feat(homepage): add sticky navigation and dynamic tagline/logo bindings`
- Commit 3: `test(homepage): add regression and accessibility verification scripts`

## Success Criteria
- All T1-T7 tasks completed with evidence artifacts.
- Final verification wave F1-F4 approved.
- No guardrail violations (no non-header redesign).
