---
goal: Editor text-alignment parity (justify) + block repositioning (sidebar + keyboard) via tracer-bullet TDD slices
version: 1.0
date_created: 2026-09-21
status: Planned
upstream_spec: /spec/spec-feature-editor-align-and-block-move.md
clarification_report: docs/audit/clarification-report-editor-align-block-move-2026-09-21.md
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice", "frontend-editor", "backend-guard-test"]
---

# Implementation Plan: Editor Align Parity & Block Repositioning

## 1. Architectural Strategy & Task Graph

Bottom-up: pure transform core first (headless-testable), then imperative handle +
shortcuts, then UI surfaces; backend guard test and justify parity are independent
subsystems and can run in parallel with the move chain.

```mermaid
graph TD
    T1[Ticket-001: moveWpBlock pure core] --> T2[Ticket-002: canvas handle + Alt-Shift shortcuts]
    T2 --> T3[Ticket-003: sidebar Move Up/Down buttons]
    T4[Ticket-004: justify parity toolbar + table tools]
    T5[Ticket-005: backend purifier retention test]
    T1 --> T4
```

**Folding in the three clarification resolutions (mandatory):**
1. **Anchor-block semantics** → Ticket-001 (REQ-007 wording: block containing selection *anchor*).
2. **Automated purifier retention test** → Ticket-005 (AC-008 becomes CI-gated).
3. **Single-undo-step AC** → Ticket-001 (one `tr` per move + explicit undo AC).

**Deliberate RED-deviation note:** Ticket-005 is a *characterization/guard* test — the
behavior already holds (purifier allowlists `text-align`), so it may be GREEN on first
run. If it is RED, STOP: the purifier has regressed; escalate, do not "fix" forward.

## 2. Requirements & Constraints

- **REQ-001/002** → Ticket-004 (justify dispatch + icon in inline toolbar & table tools)
- **REQ-003** → Ticket-003 (sidebar Move Up/Down via canvas handle)
- **REQ-004** → Ticket-002 (`Alt-Shift-ArrowUp/Down` shortcuts)
- **REQ-005** → Ticket-001/002 (focus follows moved block)
- **REQ-006** → Ticket-001 (first-up/last-down no-op returns `false`, doc unchanged)
- **REQ-007** → Ticket-001 (**anchor-block**, top-level containment; cursor in table cell moves whole table)
- **REQ-008** → Ticket-001 (node preserved via `node.toJSON()` round-trip)
- **SEC-001** → no new serialization paths (all tickets); **SEC-002** → no `preventDefault` when editor unfocused (Ticket-002)
- **CON-001** → zero new dependencies; **CON-002** → `WpBlockCanvasHandle` additive only; **CON-003** → English artifacts

## 3. Risks & Assumptions (Extracted from Spec)

- **ASSUMPTION-001**: "Text tool" = alignment parity across inline toolbar + sidebar, not green-field build. (Risk: Low | Verified during spec investigation — `TextAlign` already configured)
- **ASSUMPTION-002**: Editor Block = top-level (depth-1) node. (Risk: Low | Pinned by Ticket-001 tests)
- **ASSUMPTION-003**: Feature applies to post **and** page (same editor screen). (Risk: Low | Verified in Ticket-003 component test using both block types)
- **ASSUMPTION-004** `[Assumed / Backlog]`: active-state highlight for align buttons — cosmetic follow-up, out of scope.
- **RISK-001** (High attention): running a real headless TipTap editor in jsdom for Ticket-001. Mitigation: compose minimal schema (StarterKit + `@tiptap/extension-table`, both already dependencies). Fallback if jsdom blocks instantiation: keep transforms in pure doc-level functions and use the repo's fake-chain pattern (`wp-inline-toolbar-state.test.ts`).
- **RISK-002**: `Alt-Shift-Arrow*` conflicts. StarterKit binds none; verify in Ticket-002 RED. Browser-level bindings out of scope per SEC-002.
- **RISK-003**: single-undo AC requires the history extension — StarterKit includes it; asserted in Ticket-001.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: MVP Core Slice (pure move + keyboard)

#### Ticket-001: `moveWpBlock()` pure core — anchor semantics, no-op edges, single undo
- **Target Seam:** `moveWpBlock(editor, direction)` in `frontend/src/components/cms/wp-editor/wp-block-move.ts`
- **Upstream Ref:** Spec §4.1, §5 AC-003…AC-007, AC-009 | Clarification #1 (anchor block), #3 (single undo)
- **File Impact:** `wp-block-move.ts` (new), `wp-block-move.test.ts` (new) (Size S)
- [ ] **Step 1 (RED):** Write failing unit tests in `wp-block-move.test.ts` with a real headless TipTap editor (StarterKit + Table): (a) middle block `up`/`down` swaps neighbors, returns `true`; (b) first-block-`up` / last-block-`down` returns `false`, doc JSON unchanged (REQ-006); (c) multi-block text selection moves the **anchor** block (Clarification #1); (d) cursor inside a table cell moves the whole table (REQ-007); (e) exactly **one** `editor.commands.undo()` restores prior order (Clarification #3); (f) selection lands on the moved block (REQ-005); (g) image/blockquote/list blocks relocate intact (AC-009).
- [ ] **Step 2 (GREEN):** Implement `moveWpBlock` — resolve `$from` depth-1 block; compute adjacent target; perform the move in **one transaction** (`tr.delete(from,to).insert(mappedTarget, node)` + selection onto moved block) so history records a single step; return `boolean`.
- [ ] **Step 3 (VERIFY):** `cd frontend && npm run test -- wp-block-move && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `feat(editor): add pure block-move core with anchor semantics and single-undo`

#### Ticket-002: Canvas handle `moveBlock()` + `Alt-Shift-Arrow*` shortcuts
- **Target Seam:** `WpBlockCanvasHandle.moveBlock(direction, pos?)` + `wpMoveShortcuts(editor)` in `wp-block-canvas.tsx` / `wp-block-move.ts`
- **Upstream Ref:** Spec §4.1, §5 AC-007 | REQ-004, SEC-002
- **File Impact:** `wp-block-move.ts` (export `wpMoveShortcuts`), `wp-block-canvas.tsx` (handle + `keyboardShortcuts` registration), `wp-block-move.test.ts` (shortcut cases) (Size S)
- [ ] **Step 1 (RED):** Unit tests: `wpMoveShortcuts(editor)` maps `"Alt-Shift-ArrowUp"/"Alt-Shift-ArrowDown"` to `moveWpBlock(editor,"up"/"down")`; handlers do not throw when editor has empty selection at doc start (SEC-002). StarterKit binds no `Alt-Shift-Arrow*` — assert no override conflict.
- [ ] **Step 2 (GREEN):** Implement `wpMoveShortcuts`; add `moveBlock` to `WpBlockCanvasHandle` (additive): `pos` provided → `chain().focus().setTextSelection(pos).run()` then `moveWpBlock`; register shortcuts in `useEditor`.
- [ ] **Step 3 (VERIFY):** `npm run test -- wp-block-move && npm run typecheck && npm run lint`; optional human smoke on `npm run dev` (keyboard move in both post & page editors).
- [ ] **Step 4 (COMMIT):** `feat(editor): expose moveBlock on canvas handle with Alt-Shift arrow shortcuts`

- [ ] **VERIFY PHASE 1:** Full frontend suite: `cd frontend && npm run test && npm run typecheck && npm run lint`.
- [ ] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation before proceeding to Phase 2.

### Phase 2: UI Surfaces & Alignment Parity

#### Ticket-003: Sidebar Move Up/Down buttons
- **Target Seam:** `BlockSettings` → `canvasRef.current?.moveBlock(dir, block.pos)`
- **Upstream Ref:** Spec §3 REQ-003, §5 AC-003/AC-004 | ASSUMPTION-003
- **File Impact:** `sidebar/block-settings.tsx`, `sidebar/block-settings.test.tsx` (new) (Size S)
- [ ] **Step 1 (RED):** Component test (stub canvas ref: `{ current: { moveBlock: vi.fn() } }`): clicking Move Up/Down (`MoveUp`/`MoveDown` lucide icons) calls `moveBlock("up"/"down", block.pos)`; buttons hidden when no block selected.
- [ ] **Step 2 (GREEN):** Add the two buttons to the selected-block section of `block-settings.tsx`.
- [ ] **Step 3 (VERIFY):** `npm run test -- block-settings && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `feat(editor): add Move Up/Down block actions to sidebar settings`

#### Ticket-004: Justify alignment parity (inline toolbar + table tools)
- **Target Seam:** `align-justify` dispatch in `wp-table-tools.ts`; icon/item in `wp-inline-toolbar.tsx`
- **Upstream Ref:** Spec §3 REQ-001/002, §5 AC-001/AC-002
- **File Impact:** `wp-inline-toolbar.tsx`, `wp-table-tools.ts`, `wp-table-tools.test.ts` (+ toolbar item render test) (Size S)
- [ ] **Step 1 (RED):** Extend `wp-table-tools.test.ts`: command `align-justify` → `chain.setTextAlign("justify")`; add toolbar render/icon-map assertion: item id `align-justify` exists in the "Text align" group and maps to `TextAlignJustify` (already imported — currently only used by `stripes-on`).
- [ ] **Step 2 (GREEN):** Add `if (command === "align-justify") return chain.setTextAlign("justify").run();` to `wp-table-tools.ts`; add the toolbar item + icon mapping in `wp-inline-toolbar.tsx`.
- [ ] **Step 3 (VERIFY):** `npm run test && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `feat(editor): complete justify alignment parity in inline toolbar and table tools`

- [ ] **VERIFY PHASE 2:** Full frontend suite + `npm run check:client-boundary` (client components touched).
- [ ] **APPROVAL PHASE 2:** 🛑 Stop and wait for user confirmation.

### Phase 3: Cross-Subsystem Guard & Final Gate

#### Ticket-005: Backend purifier retention test (AC-008 guard)
- **Target Seam:** `backend/tests/Feature/AdminPostContentSanitizationTest.php` (new; backend **test-only** — no source change)
- **Upstream Ref:** Spec §5 AC-008 | Clarification #2
- **File Impact:** 1 new test file (Size XS). ⚠️ **Characterization test:** expected GREEN on first run. If RED → purifier regression; STOP and escalate.
- [ ] **Step 1 (RED):** Write the test following existing admin Feature patterns (Sanctum acting-as admin, SQLite in-memory): POST `admin/posts` with content `<p style="text-align:justify">…</p><h2 style="text-align:center">…</h2><td style="text-align:right">…</td>`, then GET and assert each `text-align:*` style survives.
- [ ] **Step 2 (GREEN):** No source change expected. Run and record the outcome (GREEN = behavior pinned).
- [ ] **Step 3 (VERIFY):** `cd backend && php artisan test --filter=PostContentSanitizationTest` (run full `composer test` at phase gate; do not run it while a dev server is mid-request — preflight deletes `bootstrap/cache/`).
- [ ] **Step 4 (COMMIT):** `test(posts): pin text-align retention through purifier (AC-008 guard)`

- [ ] **VERIFY PHASE 3 / FLOOR-GUARD GATE:** see §6.

## 5. Rollback / Recovery Plan

- **RBCK-001:** Each ticket is one conventional commit touching disjoint seams — revert individually (`git revert <sha>`). No migrations exist; DB untouched.
- **RBCK-002:** If Ticket-001 jsdom approach collapses (RISK-001), discard the commit and restart the ticket with the fake-chain fallback — no other ticket depends on implementation details, only on the public signature `moveWpBlock(editor, direction)`.
- **RBCK-003:** If Ticket-005 fails in CI after landing, suspect a `config/purifier.php` change — investigate config history; the test is the alarm, not the breakage.

## 6. Final Floor-Guard Gate

- [ ] `cd frontend && npm run test && npm run typecheck && npm run lint && npm run check:client-boundary` — 0 failures.
- [ ] `cd backend && composer test` — 0 failures (includes preflight; not while dev server mid-request).
- [ ] Coverage thresholds per `CONSTRAINTS.md` met for touched files (frontend ≥80% line).
- [ ] Zero suppressions (`@ts-ignore`, `eslint-disable`, skipped tests) introduced; zero edits to `CONSTRAINTS.md`/CI configs.
- [ ] `WpBlockCanvasHandle` changes strictly additive; no edits to `config/purifier.php`; no new dependencies.
- [ ] All 9 spec ACs + 3 clarification resolutions traceable: AC-001/002→T4, AC-003/004→T1+T3, AC-005/006→T1, AC-007→T1+T2, AC-008→T5, AC-009→T1; anchor-block→T1, single-undo→T1.
