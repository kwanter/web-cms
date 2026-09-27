---
goal: Fix the Tabs block vanishing on save (purifier erases empty-panel skeleton) and the unstyled editor panel
version: 1.1
date_created: 2026-09-27
last_updated: 2026-09-27
status: "Completed"
tags: ["bug-fix", "remediation", "patch", "tdd", "tabs-block", "purifier"]
---

# Introduction

![Status: Approved](https://img.shields.io/badge/status-Approved-green)

Supersedes `plan-bugfix-tabs-block-not-rendering-v1.0.md` (aborted per RBCK-004).
Phase 0 production verification disproved v1.0's RC-1 and found the real root cause.

## Phase 0 findings (2026-09-27, read-only)

- Production purifier config is **healthy**: `section[class|data-title]` and
  `div[…|data-tabs]` allowances are present, no stale `bootstrap/cache/config.php`.
  RC-1 (stale config / pre-`244d539a` tree) is **invalid**.
- Database `pntanahf_web-cms` holds **zero** `wp-tabs` markup. Post id=27
  ("Rencana Kerja dan Anggaran") stored `content = ""` — the block was erased
  entirely, not degraded. The v1.0 degraded fixture exists only in local tests.
- **Root cause (RC-A, proven):** a freshly inserted tabs block serializes with
  empty `section.wp-tabs__panel` children (schema `block*` allows blank panels).
  `Post::saving` runs `clean($content, 'post-content')` whose
  `AutoFormat.RemoveEmpty` deletes any empty element regardless of attributes —
  empty panels are deleted, the now-empty `div.wp-tabs` follows, and `""` is
  stored. Verified with tinker against the production-equivalent config.
  Panels containing text survive byte-structurally (`PurifierTabsBlockTest`).
- **Contributor (RC-B, confirmed locally):** the editor NodeView ships no CSS —
  `wp-tabs__panel-host`, `wp-tabs__panel-tools`, `wp-tabs__title-input`,
  `wp-tabs__tool`, `wp-tabs__panel-content` have zero rules in `globals.css`, so
  a blank panel is zero-height, unclickable and placeholder-less. Authors cannot
  fill panels before saving, which is what triggers RC-A.
- `&nbsp;` / `<p><br></p>` content makes a panel non-empty and survives `clean()`;
  that is the protection mechanism used below.

> [!WARNING]
> Content stored while RC-A was live is **gone** (`content = ""`); it cannot be
> recovered. Affected pages (at minimum post id=27) must be re-authored by hand.

## 1. Requirements & Constraints

- **REQ-101**: A freshly inserted tabs block (blank panels) must survive a save
  round-trip — the stored skeleton `div.wp-tabs[data-tabs]` +
  `section.wp-tabs__panel[data-title]` must remain intact.
- **REQ-102**: Blank-panel serialization must be deterministic and idempotent:
  parse -> serialize -> parse yields identical state, with no placeholder
  pollution in the editing doc (the author types into a truly empty paragraph).
- **REQ-103**: Healthy content is unaffected: panels with real content serialize
  exactly as today (CON-101).
- **REQ-104**: The editor NodeView must be visible and operable: every class the
  NodeView renders has a rule in `globals.css`, scoped under `.wp-editor-canvas`,
  and a blank panel shows a clickable, placeholder-bearing content area with a
  `min-height`.
- **REQ-105**: Purifier behavior (`AutoFormat.RemoveEmpty` vs tabs skeleton) and
  the config-cache requirement are documented in ops docs.
- **CON-101**: Stored markup contract for healthy content is unchanged:
  `div.wp-tabs[data-tabs]` wrapping `section.wp-tabs__panel[data-title]` (DEC-2 —
  button row, `role`, `aria-*`, `id`, `hidden` stay derived).
- **CON-102**: No new dependencies; no purifier allowlist changes; no
  `wp-editor-types.ts` changes; public API response shape unchanged.
- **CON-103**: Scope: `wp-tabs-node.ts`, `globals.css`, tests, ops/spec docs. The
  sealed Updater subsystem is out of scope.
- **CON-104**: Floor-Guard — no `@ts-ignore`, no `eslint-disable`, no skipped or
  deleted assertions.
- **CON-105**: v1.0 TASK-001/005/006 (marker-less degrade-wrap) are **out of
  scope**: production holds no degraded markup (Phase 0 evidence). Revisit only
  if degraded content is found elsewhere.

## 2. Implementation Steps (Prove-It Sequence)

> [!IMPORTANT]
> Execute phase by phase. Verify at the end of each phase, then **STOP AND WAIT**
> for explicit user approval before continuing.

### Phase 1: Test Writing (RED first)

| Task | Description | Ref ID |
| ---- | ----------- | ------ |
| TASK-101 | `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` — assert (a) a freshly inserted block serializes every blank panel as a `<p><br /></p>` placeholder (FAILS today), (b) placeholder markup parses back to a truly empty paragraph and re-serializes identically (FAILS today on doc state), (c) panels with content serialize unchanged (characterization, green). | REQ-101, REQ-102, REQ-103 |
| TASK-102 | `frontend/src/app/globals.css.contract.test.ts` (new) — every `wp-tabs__*` class rendered by `wp-tabs-node-view.tsx` has a rule in `globals.css`, every such rule is scoped under `.wp-editor-canvas`, and the panel-content rule carries `min-height` plus a `::before` placeholder (FAILS today). | REQ-104 |
| TASK-103 | `backend/tests/Feature/PurifierTabsBlockTest.php` — cross-stack guard: the exact editor serialization of a fresh block (placeholders included) survives `clean(..., 'post-content')` with both panels and titles intact (pins the purifier side of the contract). | REQ-101 |
| TASK-10X | **VERIFY**: `npx vitest run src/components/cms/wp-editor/wp-tabs-node.test.ts src/app/globals.css.contract.test.ts` — TASK-101(a,b) and TASK-102 MUST fail (RED); `php artisan test --filter=PurifierTabsBlockTest` green. Paste failures. | - |
| TASK-10Y | **APPROVAL** gate | - |

### Phase 2: Minimal Remediation (GREEN)

| Task | Description | Ref ID |
| ---- | ----------- | ------ |
| TASK-104 | `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` — `WpTabPanel.renderHTML`: a blank panel (no children, or only empty/hardBreak-only paragraphs) serializes as `['section', attrs, ['p', ['br']]]`; non-blank keeps the content hole. `WpTabsInvariants.onBeforeCreate`: normalize hardBreak-only paragraphs inside panels to empty paragraphs so the editing doc stays clean. | REQ-101, REQ-102 |
| TASK-105 | `frontend/src/app/globals.css` — editor-scoped rules for the five NodeView classes (panel host border/padding, tools row, title input, tool buttons + disabled state, panel content `min-height` + `::before` placeholder). Public `.wp-tabs*` block untouched. | REQ-104 |
| TASK-106 | No other production file may change (CON-102, CON-103). | CON-102 |
| TASK-10X | **VERIFY**: vitest green, `npm run test && npm run typecheck && npm run lint`, `composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse --no-progress --memory-limit=1G`. | - |
| TASK-10Y | **APPROVAL** gate | - |

### Phase 3: Documentation & Close

| Task | Description | Ref ID |
| ---- | ----------- | ------ |
| TASK-107 | `ops/CPANEL_DEPLOYMENT.md` (+ cross-link `ops/DEPLOYMENT.md`) — document `AutoFormat.RemoveEmpty` vs tabs skeleton and the config-cache requirement for any `backend/config/purifier.php` change. | REQ-105 |
| TASK-108 | `spec/spec-feature-editor-tabs-block.md` — append a "Blank-panel serialization" note recording the placeholder contract. | REQ-101 |
| TASK-109 | Operator note: re-author post id=27 (and any other page saved with a fresh tabs block while RC-A was live) — content is unrecoverable. | - |
| TASK-110 | Review own diff: no suppressions, no unrelated edits, no file outside Section 5 (CON-104). | CON-104 |
| TASK-10Y | **APPROVAL** final gate | - |

## 3. Rollback Strategy

- **RBCK-101**: Revert the Phase 2 commit — the change is feature-local; no data
  migration to undo. Placeholder paragraphs that were already stored remain
  harmless (they parse to empty paragraphs).
- **RBCK-102**: The CSS hunk is independently removable; if the editor layout
  regresses, drop only TASK-105 and keep TASK-104.

## 4. Dependencies

- **DEP-101**: None — no new packages, no composer/npm changes.

## 5. Files Affected

- **FILE-101**: `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` (TASK-104).
- **FILE-102**: `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` (TASK-101).
- **FILE-103**: `frontend/src/app/globals.css` (TASK-105).
- **FILE-104**: `frontend/src/app/globals.css.contract.test.ts` (new, TASK-102).
- **FILE-105**: `backend/tests/Feature/PurifierTabsBlockTest.php` (TASK-103).
- **FILE-106**: `ops/CPANEL_DEPLOYMENT.md`, `ops/DEPLOYMENT.md` (TASK-107).
- **FILE-107**: `spec/spec-feature-editor-tabs-block.md` (TASK-108).

## 6. Testing Strategy & Edge Cases

- **TEST-101**: Serialization of a blank panel always contains `<p><br /></p>` —
  the minimum non-empty content `clean()` preserves.
- **TEST-102**: Idempotency — placeholder markup parses to a blank paragraph (no
  hardBreak leak) and re-serializes byte-identically.
- **TEST-103**: Mixed panels — one blank, one with content: only the blank panel
  gains the placeholder.
- **TEST-104**: Healthy serialization is byte-identical to today (CON-101).
- **TEST-105**: CSS contract derives the class list from
  `wp-tabs-node-view.tsx`, so a class rename without a CSS rule fails CI.
- **TEST-106**: Backend guard feeds the exact editor output through `clean()` so
  a future purifier edit that erases the skeleton fails CI.

## 7. Risks & Assumptions

- **RISK-101**: A stored `<p><br /></p>` placeholder is visible in raw HTML as a
  harmless empty paragraph; public render shows nothing. Accepted.
- **RISK-102**: Authors typing into a panel overwrite the blank paragraph
  naturally (doc state holds a truly empty paragraph, per REQ-102).
- **RISK-103**: `AutoFormat.RemoveEmpty` stays enabled globally; the block
  adapts to it rather than changing cleaning behavior for all content.
- **RISK-104**: Rows saved while RC-A was live hold `""`; manual re-authoring is
  the only recovery (data loss is irreversible).
