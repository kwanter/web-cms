---
goal: Ship a Tabby-style Tabs block for the wp-editor (posts and pages) end to end
version: 1.0
date_created: 2026-09-26
last_updated: 2026-09-26
status: Completed
upstream_spec: /spec/spec-feature-editor-tabs-block.md
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice"]
---

# Implementation Plan: Editor Tabs Block (Tabby-style)

## 1. Architectural Strategy & Task Graph

```mermaid
graph TD
    T101["Ticket-101: Tabs nodes + commands + round-trip (unit)"] --> T102["Ticket-102: NodeView interactive + insert wiring (component)"]
    T102 --> V1["VERIFY + APPROVAL Phase 1"] --> T201["Ticket-201: Purifier allowlist survives save (feature)"]
    T201 --> T202["Ticket-202: Public upgradeTabsBlocks + wiring + accordion pins"]
    T202 --> V2["VERIFY + APPROVAL Phase 2 (final gates)"]
```

Strategy: bottom-up within two vertical outcomes. Phase 1 delivers the
**author-observable** slice (insert + edit a tabs group that serializes
correctly). Phase 2 delivers the **reader-observable** slice (saved content
survives the server sanitizer and renders as interactive responsive tabs on
the public site). DEC-2 (panels-only storage) keeps TipTap serialization
native — no custom serializer anywhere.

## 2. Requirements & Constraints

- **REQ-001** panels-only stored markup (`div.wp-tabs[data-tabs]` →
  `section.wp-tabs__panel[data-title]`, rich content inside; no
  buttons/ids/roles/ARIA/`hidden` stored).
- **REQ-002** `wpTabs`/`wpTabPanel` TipTap nodes + commands (insert default
  2 panels; add/remove/move; min 1, max 8); available in post AND page editors.
- **REQ-003** minimal purifier additions: `section` (Block/Flow) + custom
  `section data-title` attr-def + `div[data-tabs]` — nothing more.
- **REQ-004** idempotent `upgradeTabsBlocks(root)`: builds tablist + ids +
  ARIA + `hidden` toggling; click + Arrow keys roving; per-group scoping.
- **REQ-005** accordion presentation below the mobile breakpoint (CSS +
  structural class pins; no markup change).
- **REQ-006** both editors mount the same extension set.
- **CON-001** no new dependencies. **CON-002** `wpTabs` cannot nest inside
  `wpTabPanel` (schema excludes it). **SEC-001** no inline handlers /
  `script` / `style`; listeners bound in JS only.

## 3. Risks & Assumptions (Extracted from Spec)

- **DEC-2 (resolved)**: panels-only storage — TipTap has no derived-sibling
  serializer; upgrade script owns tablist/ARIA/ids. (Risk: none | pinned
  T101 Step 1)
- **RISK-001 (High)**: TipTap `NodeViewContent` inside a React `NodeView` with
  per-panel controls is the most intricate integration in the editor stack
  (focus management, contenteditable nesting). Mitigation: real-editor tests
  at the public seam (no ProseMirror mocks); NodeView is React-only sugar over
  the schema commands, so worst case the controls move to the block-settings
  sidebar without re-planning the schema.
- **RISK-002 (Medium)**: HTMLPurifier element/attr-def ordering — `section`
  must be registered (Block/Flow) before the custom `data-title` attr-def is
  usable; the Feature test must run against the real config (no mocks).
- **ASSUMPTION-001 (auto-resolved)**: paste/parse guards clamp panels to 8;
  malformed `div.wp-tabs` paste degrades to plain markup.
- **ASSUMPTION-002 (auto-resolved)**: stale cached public content renders via
  the same upgrade path; no cache interaction.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: Editor Authoring Slice (author-observable)

#### Ticket-101: Tabs nodes + commands + round-trip serialization (unit)
- **Target Seam:** `wpTabsNode` (`frontend/src/components/cms/wp-editor/wp-tabs-node.ts`) on a real TipTap editor instance
- **Upstream Ref:** Spec §3 REQ-001/REQ-002, §4.1, §5 AC-003
- **File Impact:** `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` (new),
  `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` (new) (Size S)
- [x] **Step 1 (RED):** In `wp-tabs-node.test.ts`, build a real TipTap editor
  (jsdom) with `WpTabs` + `WpTabPanel` + minimal starter nodes; assert: parse
  of the REQ-001 panels-only markup yields `wpTabs > wpTabPanel{title}` with
  inner paragraphs; `editor.getHTML()` re-emits panels-only markup
  (normalized); commands `insertTabsBlock` (2 default panels "Tab 1"/"Tab 2"),
  `addTabPanel`, `removeTabPanel` (blocked on last), `moveTabPanel`,
  `setTabTitle` behave per Spec AC-002; >8 panels cannot be created via
  commands; pasting/parsing markup with >8 panels clamps to 8 (audit MINOR-3).
  Run vitest — expect failures (module not implemented). (done 2026-09-26)
- [x] **Step 2 (GREEN):** Implement both nodes + commands in `wp-tabs-node.ts`
  (schema per Spec §4.1; `wpTabPanel` content excludes `wpTabs`), plus an
  `appendTransaction` normalize rule that clamps a `wpTabs` group to at most
  8 `wpTabPanel` children (audit MINOR-3 — ASSUMPTION-001 mechanized).
  (done 2026-09-26 — implementation note: clamp lives in `WpTabsInvariants`
  Extension (`onBeforeCreate` DOM pre-parse + `onCreate` + ProseMirror
  `appendTransaction` plugin) because v3 extension configs drop
  `appendTransaction` and initial content bypasses transaction hooks; panel
  content is `block*` so inserted panels start empty)
- [x] **Step 3 (VERIFY):** `npx vitest run src/components/cms/wp-editor/wp-tabs-node.test.ts
  && npm run typecheck && npm run lint`. (done — 9/9)
- [x] **Step 4 (COMMIT):** `feat(editor): tabs block schema nodes with round-trip serialization (REQ-001)` (854e60f8)

#### Ticket-102: NodeView interactive authoring + insert wiring (component)
- **Target Seam:** `wp-block-canvas.tsx` (extension set, insert action, block
  list) + `wp-tabs-node-view.tsx`; post AND page editor instances
- **Upstream Ref:** Spec §3 REQ-002/REQ-006, §5 AC-001, AC-002 | §6.1 row 5
- **File Impact:** `frontend/src/components/cms/wp-editor/wp-tabs-node-view.tsx`
  (new); `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`;
  `frontend/src/components/cms/wp-editor/wp-slash-inserter.tsx`;
  `frontend/src/components/cms/wp-editor/wp-block-canvas.test.tsx` (Size M)
  *(audit MINOR-2: no `wp-editor-types.ts` change — `WpSelectedBlock.type`
  is an open `string` (`wp-editor-state.ts:23-29`), so no block-type union
  edit exists; NodeView prop types live in the NodeView file)*
- [x] **Step 1 (RED):** Extend `wp-block-canvas.test.tsx`: slash-insert (or
  insert action) "Tabs" in a post editor AND a page editor produces a
  `wpTabs` group with panels titled "Tab 1"/"Tab 2" and serialized HTML
  matching REQ-001; block list shows the group; existing tests stay green
  except intentional new assertions. Run vitest — expect the new assertions
  to fail (block not registered yet). (done 2026-09-26 — via new handle
  `insertTabsBlock`, both editor types)
- [x] **Step 2 (GREEN):** Register `WpTabs`/`WpTabPanel` in the canvas
  extension set; add slash-inserter entry "Tabs"; implement
  `wp-tabs-node-view.tsx` (per-panel title input bound to `setTabTitle`,
  add/remove/move controls bound to the commands, `NodeViewContent` per
  panel); add `"wpTabs"` to the editor block-type union. (done 2026-09-26 —
  audit MINOR-2 honored: no `wp-editor-types.ts` change)
- [x] **Step 3 (VERIFY):** `npx vitest run src/components/cms/wp-editor
  && npm run typecheck && npm run lint`. (done — 131/131 wp-editor)
- [x] **Step 4 (COMMIT):** `feat(editor): authorable tabs block in post and page editors (REQ-002, REQ-006)` (989e0e2f)

- [x] **VERIFY PHASE 1:** Full frontend gates (`npm run test && npm run
  typecheck && npm run lint`). (95 files / 847 tests)
- [x] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation before Phase 2. (approved 2026-09-26 — "lanjut fase 2")

### Phase 2: Persistence & Public Reader Slice

#### Ticket-201: Purifier allowlist survives server save (feature)
- **Target Seam:** `clean($html, 'post-content')` with the real production
  purifier config (`backend/config/purifier.php`)
- **Upstream Ref:** Spec §3 REQ-003, SEC-001 | §5 AC-004
- **File Impact:** `backend/config/purifier.php`;
  `backend/tests/Feature/PurifierTabsBlockTest.php` (new) (Size S)
- [x] **Step 1 (RED):** `PurifierTabsBlockTest`: feed the panels-only REQ-001
  markup (with nested paragraph/list/link/image content) to `clean(...,'post-content')`
  and assert byte-identical survival of `div.wp-tabs[data-tabs]`, both
  `section.wp-tabs__panel[data-title]`, and inner content; plus hostile cases
  (`script`, inline `onclick`, unknown `data-*`) are stripped while the
  wrapper/panels remain. Run — expect failures (section stripped).
  (done 2026-09-26 — 3/3 failed first: section dropped, both data-* dropped)
- [x] **Step 2 (GREEN):** Register the custom `section data-title` Text
  attr-def and add `data-tabs` to the `div` allowlist in `purifier.php`
  (mirroring the existing `data-pdf-embed` def). **Note (audit MINOR-1):**
  `section` is likely already registered as a custom element
  (`purifier.php:72` — `['section','Block','Flow','Common']`); do NOT
  re-register it. If the RED run shows `section` surviving without further
  element work, GREEN shrinks to the attr-def + `div[data-tabs]` only; the
  interaction between `HTML.Allowed` and the custom `elements` list is
  decided by this RED test, not assumed. (done 2026-09-26 — RED verdict:
  custom elements do NOT bypass `HTML.Allowed`; GREEN required
  `section[class|data-title]` in the Allowed string plus attr-defs for
  `section data-title` and `div data-tabs`; client sanitizer additions
  landed in Ticket-202)
- [x] **Step 3 (VERIFY):** `php artisan test --filter=PurifierTabsBlockTest
  && composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse
  --no-progress --memory-limit=1G`. (done — 3/3, full 1190 passed, Pint + PHPStan clean)
- [x] **Step 4 (COMMIT):** `feat(purifier): allow tabs block markup through post-content pipeline (REQ-003)` (244d539a)

#### Ticket-202: Public interactive tabs + accordion wiring (reader-observable)
- **Target Seam:** `upgradeTabsBlocks(root)` (`frontend/src/lib/tabs-block.ts`)
  wired via the public viewers effect; `HomeScreen` unaffected
- **Upstream Ref:** Spec §3 REQ-004/REQ-005, §5 AC-005, AC-006, AC-007, AC-008
- **File Impact:** `frontend/src/lib/tabs-block.ts` (new) +
  `frontend/src/lib/tabs-block.test.ts` (new);
  `frontend/src/components/public/use-pdf-attachment-viewers.ts` (rename or
  extend the effect to also call `upgradeTabsBlocks`); CSS file for
  `.wp-tabs__*` + accordion breakpoint rules (Size M)
- [x] **Step 1 (RED):** `tabs-block.test.ts` (jsdom): from the REQ-001
  markup, `upgradeTabsBlocks` builds a `role="tablist"` row with one
  `role="tab"` per `data-title` (fallback `Tab {n}` for empty title), unique
  ids per group, first tab active with `aria-selected`, panels toggled via
  `hidden`; click + ArrowRight/ArrowLeft/Home/End roving updates state;
  second call is a no-op; documents without `div.wp-tabs` are untouched;
  two groups stay scoped. Run vitest — expect failures (module missing).
  (done 2026-09-26 — 6 tests; roving keys require a focused tab, as in real
  browsers)
- [x] **Step 2 (GREEN):** Implement `upgradeTabsBlocks`; call it in the
  public viewers effect next to `upgradeAttachmentBlocks`; add `.wp-tabs__*`
  styles + `@media` accordion rules (structural class contract only).
  (done 2026-09-26 — also added `data-tabs`/`data-title` to the client
  sanitizer allowlist after the screen seam proved they were stripped)
- [x] **Step 3 (VERIFY):** `npx vitest run src/lib/tabs-block.test.ts
  src/components/public-pages.test.tsx && npm run test && npm run typecheck
  && npm run lint`. (done — 96 files / 854 tests)
- [x] **Step 4 (COMMIT):** `feat(public): interactive responsive tabs for wp-tabs blocks (REQ-004, REQ-005)`

- [x] **VERIFY PHASE 2:** Full frontend gates green; backend gates green
  (`composer test`, Pint, PHPStan — purifier config touched in Phase 2). (backend 1190 passed)
- [x] **APPROVAL PHASE 2:** 🛑 Stop and wait for user confirmation (final gate). (approved 2026-09-26)

## 5. Rollback / Recovery Plan

- **RBCK-001:** Each ticket is one revertible commit. No migration, no data
  change; content authored with tabs before a revert would render as inert
  panels-only markup until the block returns (no corruption — panels are
  allowlisted only after Ticket-201; before that they are stripped on save,
  which is why Phase 2 ships Phase-1+2 together to production).
- **RBCK-002:** Purifier changes revert independently; existing non-tabs
  content is unaffected either way.

## 6. Final Floor-Guard Gate

- [x] Backend and frontend suites pass with 0 failures (no new skips). (1190 BE / 854 FE)
- [x] Zero suppressions (`@ts-ignore`, `eslint-disable`) added.
- [x] Stored markup contract pinned: panels-only, `data-title` canonical.
- [x] Purifier additions are exactly `section`, `section data-title`,
  `div[data-tabs]` — nothing broader. (plus the two client-sanitizer
  allowances `data-tabs`/`data-title` recorded in spec REQ-003)
- [x] Upgrade idempotency + multi-group scoping pinned by tests.
