---
goal: Fix the Tabby-style Tabs block failing to render after save (degraded stored markup + unstyled editor panel)
version: 1.0
date_created: 2026-09-26
last_updated: 2026-09-26
status: "Aborted (RC-1 disproven in Phase 0, superseded by plan-bugfix-tabs-block-not-rendering-v1.1)"
tags: ["bug-fix", "remediation", "patch", "tdd", "tabs-block", "purifier"]
---

# Introduction

![Status: Planned](https://img.shields.io/badge/status-Planned-blue)

The Tabs block (spec `spec/spec-feature-editor-tabs-block`) is not visible after a
page/post is saved, in both the admin editor and on the public page.

Diagnosis (`/tdd-bug-report`, 2026-09-26) traced this to the **stored markup being
degraded at save time**, not to the editor or the public renderer:

- **RC-1 (primary)** — the purifier configuration in effect when the content was
  saved did **not** allow `section[class|data-title]` or `div[data-tabs]`. Those
  allowances were added in commit `244d539a` (shipped in v1.20.0). The stored
  content therefore collapsed to
  `<div class="wp-tabs"><p>Isi satu</p>…<p>Isi dua</p></div>`: the wrapper marker,
  the panels and every panel title were stripped while the text survived
  flattened.
  - Editor reload: TipTap salvages `div.wp-tabs` into **one untitled panel**
    containing all merged text — which reads as "already broken before save".
  - Public render: `upgradeTabsBlocks()` selects `div.wp-tabs[data-tabs]`, the
    stripped marker never matches, so **no tablist and no panels are built**.
  - Re-saving from the editor overwrites the degraded form permanently.
  - Likely mechanism: a stale `bootstrap/cache/config.php` on the cPanel host
  (or a backend tree that predates `244d539a`). **Must be confirmed on the host
  with the two read-only commands in Phase 0.**
- **RC-2 (independent, confirmed locally)** — the editor NodeView ships **no CSS**:
  `wp-tabs__panel-host`, `wp-tabs__panel-tools`, `wp-tabs__title-input`,
  `wp-tabs__tool`, `wp-tabs__panel-content` have zero rules in `globals.css`.
  An empty panel therefore has a zero-height, unclickable content area with no
  placeholder, so an author cannot type into a freshly inserted tab.
- **CF-1 (contributing)** — the selector contract is inconsistent: the editor
  matches the class `div.wp-tabs`, the public renderer requires the class
  **and** the `data-tabs` marker. A sanitizer that drops the marker leaves the
  public renderer completely blind.
- **CF-2 (contributing)** — degradation is silent; no validation warns the author
  that a block lost its structure.

> [!WARNING]
> **Content already stored on production cannot be recovered automatically.** The
> per-panel titles were stripped, so only the flattened body text survives.
> Affected posts/pages must be re-authored by hand after the fix ships.

## 1. Requirements & Constraints (Fix Constraints)

- **REQ-001**: A stored `div.wp-tabs` block must render its tab UI on the public
  page **even when the `data-tabs` marker is absent**, and without losing any of
  the block's existing children.
- **REQ-002**: The editor must not silently collapse a marker-less
  `div.wp-tabs` into a single untitled panel; the normalization must be
  deterministic and idempotent.
- **REQ-003**: The editor NodeView must be visible and operable: every class the
  NodeView renders must have a rule in `globals.css`, and an empty panel must
  present a clickable, placeholder-bearing content area.
- **REQ-004**: The production host must run a purifier configuration that allows
  `section[class|data-title]` and `div[…|data-tabs]`, verified by a read-only
  check after deploy (Phase 3).
- **REQ-005**: Purifier configuration changes must be documented as requiring a
  config-cache refresh so this failure mode cannot silently recur.
- **CON-001**: The stored markup contract for **healthy** content must not change:
  `div.wp-tabs[data-tabs]` wrapping `section.wp-tabs__panel[data-title]`
  (DEC-2 — the button row, `role`, `aria-*`, `id`, `hidden` stay derived).
- **CON-002**: No new dependencies; no changes to the purifier allowlist beyond
  what is already in `purifier.php`; no changes to `wp-editor-types.ts`.
- **CON-003**: Public API response structure is unchanged (resources still emit
  `content` verbatim).
- **CON-004**: Backward compatibility — content stored **before** this fix
  (degraded, marker-less) must render, not disappear.
- **CON-005**: Scope is editor + public renderer + CSS + ops docs. The sealed
  Updater subsystem is out of scope.
- **CON-006**: Floor-Guard — no `@ts-ignore`, no `eslint-disable`, no skipped or
  deleted assertions.

## 2. Implementation Steps (Prove-It Sequence)

> **⚠️ EXECUTION DIRECTIVE FOR AI AGENTS (`/tdd-write-code`):**
> Execute this plan phase by phase. Run the verification task at the end of each
> phase. After a phase is verified you **MUST STOP AND WAIT** for the user's
> explicit approval before continuing.

### Phase 0: Production Verification (read-only, no code)

- **GOAL-000**: Confirm which branch of RC-1 applies before writing any code, and
  capture the exact degraded markup as the fixture for Phase 1.

| Task     | Description                                                                                                                                                       | Ref ID  | Completed | Date |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------- | ---- |
| TASK-000 | On the cPanel host run: `php artisan tinker --execute='echo str_contains((string) config("purifier.settings.post-content.HTML.Allowed"), "section[class\|data-title]") ? "CONFIG OK" : "CONFIG BASI";'` and `php artisan tinker --execute='$p = App\Models\Post::query()->where("content","like","%wp-tabs%")->latest("id")->first(); echo $p ? $p->content : "TIDAK ADA";'` | REQ-004 |    [ ]    |      |
| TASK-000b | Record `bootstrap/cache/config.php` mtime and the deployed `VERSION` to distinguish stale config from an outdated backend tree                                                  | REQ-004 |    [ ]    |      |
| TASK-00Y | **APPROVAL**: 🛑 report the outcome and pause. If `CONFIG OK`, STOP and re-open diagnosis (a second writer/stripper is then the suspect — do **not** proceed to Phase 1 blind). | -       |    [ ]    |      |

### Implementation Phase 1: Test Writing (Prove-It Regression Tests)

- **GOAL-001**: Reproduce the bug with failing tests before any production edit.

| Task     | Description                                                                                                                                                                                                                                                  | Ref ID  | Completed | Date |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | --------- | ---- |
| TASK-001 | `frontend/src/lib/tabs-block.test.ts` — add the degraded fixture from TASK-000: `div.wp-tabs` with **no** `data-tabs` and **no** `section.wp-tabs__panel` children. Assert `upgradeTabsBlocks` still builds a one-tab group, keeps **every** original child in the panel, and marks the group ready. **This test must FAIL today** (no tablist is produced). | REQ-001, REQ-004 |    [ ]    |      |
| TASK-002 | `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` — characterization guard: parsing the same degraded markup yields exactly one `wpTabPanel` with empty title, **no content loss**, and the group re-serializes to panels-only markup with the `data-tabs` marker. (May already pass — it pins current behavior so the Phase 2 normalization cannot regress it.) | REQ-002, CON-001 |    [ ]    |      |
| TASK-003 | Editor CSS contract test (new `frontend/src/app/globals.css` contract test, co-located): read `globals.css` and assert every class rendered by `WpTabPanelView` (`wp-tabs__panel-host`, `wp-tabs__panel-tools`, `wp-tabs__title-input`, `wp-tabs__tool`, `wp-tabs__panel-content`) has a rule, and that the content area carries a `min-height`. **Must FAIL today** (0 rules). | REQ-003 |    [ ]    |      |
| TASK-004 | `backend/tests/Feature/PurifierTabsBlockTest.php` — runtime-config guard: assert the **effective** `config('purifier.settings.post-content.HTML.Allowed')` (not a hard-coded string) still contains `section[class|data-title]` and a `div[…data-tabs]` entry, so a future purifier edit that drops them fails in CI. | REQ-004 |    [ ]    |      |
| TASK-00X | **VERIFY**: run `npx vitest run src/lib/tabs-block.test.ts src/components/cms/wp-editor/wp-tabs-node.test.ts <css-contract-test> && php artisan test --filter=PurifierTabsBlockTest`. **TASK-001 and TASK-003 MUST FAIL (RED)**; paste the failure output. | -       |    [ ]    |      |
| TASK-00Y | **APPROVAL**: 🛑 wait for explicit user confirmation before Phase 2 | -       |    [ ]    |      |

### Implementation Phase 2: Minimal Root-Cause Remediation

- **GOAL-002**: Smallest change that makes degraded markup render and the editor panel usable. No refactors, no new abstractions.

| Task     | Description                                                                                                                                                                                                                | Ref ID  | Completed | Date |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------- | ---- |
| TASK-005 | `frontend/src/lib/tabs-block.ts`: select `div.wp-tabs` (drop the `[data-tabs]` requirement, keep `:not([data-ready])` idempotency). When a group has **no** direct `section.wp-tabs__panel` children, wrap its direct element children into a single `section.wp-tabs__panel` (no `data-title` → the existing `Tab {n}` fallback labels it) before the normal upgrade path. | REQ-001, CON-004 |    [ ]    |      |
| TASK-006 | `frontend/src/components/cms/wp-editor/wp-tabs-node.ts`: in `WpTabsInvariants.onBeforeCreate`, extend the existing pre-parse normalization to (a) set the `data-tabs` marker on any `div.wp-tabs` missing it and (b) wrap marker-less, panel-less groups' children in one empty-title `section.wp-tabs__panel`. Must stay idempotent and must not touch healthy groups (existing MAX_PANELS clamp and CON-002 nested-group delete stay first). | REQ-002, CON-001 |    [ ]    |      |
| TASK-007 | `frontend/src/app/globals.css`: add **editor-scoped** rules for the five NodeView classes (scoped under `.wp-editor-canvas` so the public `.wp-tabs*` block is untouched): panel host border/padding, tools row layout, title input sizing, square tool buttons with disabled state, and `min-height` + placeholder affordance on `.wp-tabs__panel-content`. | REQ-003, CON-001 |    [ ]    |      |
| TASK-008 | No other file may change: no purifier allowlist edits (CON-002), no `wp-editor-types.ts`, no API/resource changes (CON-003), nothing under `packages/updater/` (CON-005).                                                                              | CON-002, CON-005 |    [ ]    |      |
| TASK-00X | **VERIFY**: `npx vitest run src/lib/tabs-block.test.ts src/components/cms/wp-editor/wp-tabs-node.test.ts <css-contract-test>` → all green, then `npm run test && npm run typecheck && npm run lint`, then `composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse --no-progress --memory-limit=1G`. | -       |    [ ]    |      |
| TASK-00Y | **APPROVAL**: 🛑 wait for explicit user confirmation before Phase 3 | -       |    [ ]    |      |

### Implementation Phase 3: Production Remediation (ops)

- **GOAL-003**: Restore the effective purifier configuration on the host and re-verify.

| Task     | Description                                                                                                                                                                              | Ref ID  | Completed | Date |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------- | ---- |
| TASK-009 | On the host: `php artisan optimize:clear` then `php artisan config:cache` (or `config:clear` if config caching is disabled there), and re-deploy the v1.20.0 backend tree so `config/purifier.php` matches the release. Follow `ops/CPANEL_DEPLOYMENT.md`; do not touch the database. | REQ-004 |    [ ]    |      |
| TASK-010 | Re-run the TASK-000 commands: expect `CONFIG OK`, and a freshly saved tabs block must stay intact in the DB (`section.wp-tabs__panel` + `data-title` present). | REQ-004 |    [ ]    |      |
| TASK-011 | Document in `ops/CPANEL_DEPLOYMENT.md` (and cross-link from `ops/DEPLOYMENT.md` where config cache is already discussed): **any change to `backend/config/purifier.php` requires `optimize:clear` + `config:cache` on the host, and a manual zip upload must run the same steps as `ops/scripts/cpanel-deploy.sh`.** | REQ-005 |    [ ]    |      |
| TASK-012 | Communication note for the operator: list the affected post/page ids and tell the content team those blocks must be re-authored (titles were stripped, CON/data note in the Introduction). | REQ-004 |    [ ]    |      |
| TASK-00Y | **APPROVAL**: 🛑 wait for explicit user confirmation before Phase 4 | -       |    [ ]    |      |

### Implementation Phase 4: Final Verification & Documentation

- **GOAL-004**: Close the loop with green gates and an evergreen architecture note.

| Task     | Description                                                                                                                                                                              | Ref ID  | Completed | Date |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------- | ---- |
| TASK-013 | Full gates: `npm run test && npm run typecheck && npm run lint` (frontend) and `composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse` (backend). Zero failures, zero new skips. | - |    [ ]    |      |
| TASK-014 | Append a short "Degradation behavior" note to `spec/spec-feature-editor-tabs-block.md` (REQ-004 section) recording that marker-less groups are wrapped rather than dropped. | REQ-001, REQ-002 |    [ ]    |      |
| TASK-015 | Review own diff: no suppressions, no unrelated edits, no file outside Section 5.                                                                                                         | CON-006 |    [ ]    |      |
| TASK-00Y | **APPROVAL**: 🛑 final gate before merge | -       |    [ ]    |      |

## 3. Rollback Strategy

- **RBCK-001**: Revert the code commits for this plan (`git revert` the Phase 2 commit) — the change is additive and feature-local, so reverting restores the pre-fix renderer/editor behavior with no data migration to undo.
- **RBCK-002**: Ops rollback: re-upload the previous backend tree and re-run `php artisan optimize:clear && php artisan config:cache`; verify with the TASK-000 commands. Never roll back by editing the database.
- **RBCK-003**: The CSS additions are scoped to `.wp-editor-canvas` and removable independently; if the editor layout regresses, drop only the `globals.css` hunk (TASK-007) and keep the degrade-rendering fix.
- **RBCK-004**: If Phase 0 shows `CONFIG OK` (RC-1 branch invalid), abort the plan — the Phase 2 changes remain valid hardening but the actual root cause is still open; do **not** ship them as a fix.

## 4. Dependencies

- **DEP-001**: None (no new packages, no composer/npm changes). The ops step reuses `php artisan` only.

## 5. Files Affected

- **FILE-001**: `frontend/src/lib/tabs-block.ts` — selector relaxation + degrade-wrap (TASK-005).
- **FILE-002**: `frontend/src/lib/tabs-block.test.ts` — Prove-It test for the degraded fixture (TASK-001).
- **FILE-003**: `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` — `onBeforeCreate` marker/panel normalization (TASK-006).
- **FILE-004**: `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` — characterization guard (TASK-002).
- **FILE-005**: `frontend/src/app/globals.css` — editor-scoped NodeView styles (TASK-007).
- **FILE-006**: new `frontend/src/app/globals.css.contract.test.ts` (or co-located equivalent) — NodeView CSS contract (TASK-003).
- **FILE-007**: `backend/tests/Feature/PurifierTabsBlockTest.php` — effective-config guard (TASK-004).
- **FILE-008**: `ops/CPANEL_DEPLOYMENT.md` (+ `ops/DEPLOYMENT.md` cross-link) — config-cache requirement (TASK-011).
- **FILE-009**: `spec/spec-feature-editor-tabs-block.md` — degradation note (TASK-014).

## 6. Testing Strategy & Edge Cases

- **TEST-001**: Prove-It first: the degraded stored shape is a permanent regression fixture in `tabs-block.test.ts`; it must fail before TASK-005 and pass after.
- **TEST-002**: Idempotency is re-asserted for the degraded path — calling `upgradeTabsBlocks` twice on a marker-less group must not double-wrap (group gets `data-ready` on the first pass).
- **TEST-003**: Content preservation — every original child of a panel-less group must end up inside the generated panel (no text loss), including nested lists, images and iframes.
- **TEST-004**: Healthy markup is unaffected: all existing cases (titles, `Tab {n}` fallback, unique ids, multi-group scoping, keyboard roving) must stay green unchanged (CON-001).
- **TEST-005**: Editor guard covers both directions: degraded input gains a marker + one empty-title panel, healthy input is untouched by the normalizer.
- **TEST-006**: Edge cases: group with a mix of `section.wp-tabs__panel` and loose siblings (wrap only the loose siblings); group with no children at all (skip, never crash); more than 8 panels (existing clamp wins); `data-tabs` present but empty (`data-tabs=""` from purifier — must be treated as present).
- **TEST-007**: Backend guard asserts against the runtime config so a purged/rolled-back `purifier.php` cannot pass CI unnoticed.
- **TEST-008**: Editor CSS contract covers all five NodeView classes, so a future class rename cannot silently ship unstyled.

## 7. Risks & Assumptions

- **RISK-001**: Assumption — the production host runs a stale config cache or a pre-`244d539a` backend tree. **Unverified**; Phase 0 exists to confirm it. If disproved, the plan is halted (RBCK-004).
- **RISK-002**: Data loss is irreversible for affected content (panel titles were stripped). Recovery is manual re-authoring; the plan only prevents new occurrences.
- **RISK-003**: Wrapping loose children could mis-handle exotic legacy content (e.g. a hand-written `div.wp-tabs` used purely as a styled box). Mitigation: only wrap when the group has **no** `section.wp-tabs__panel` children, and keep the single-panel title empty so the author recognizes it.
- **RISK-004**: Relaxing the public selector widens the upgrade surface to any `div.wp-tabs` in post content. Bounded by CON-004 (it must render) and by the existing idempotency/no-op guards; no new HTML is injected beyond the tablist/panel semantics the feature already builds.
- **RISK-005**: Editor CSS is global; scoping under `.wp-editor-canvas` avoids restyling public tabs, but a mis-scoped selector could still leak. Verified by the existing public screen tests plus the CSS contract test.
- **RISK-006**: The 8-panel clamp and CON-002 nested-group delete are invariants enforced pre-parse; the new normalization must run in the same pass and must not preempt them (ordering pinned in TASK-006).
- **RISK-007**: Ops step touches a production host (config cache). No database writes; sequence is idempotent; verified by the read-only TASK-000/TASK-010 checks.
