---
goal: Fix cramped editor toolbar — render the link URL picker as a full-width row below the toolbar buttons
version: 1.0
date_created: 2026-09-21
status: Planned
upstream_spec: /spec/spec-feature-editor-link-picker-row.md
clarification_report: docs/audit/clarification-report-link-picker-row-2026-09-21.md (offered, not yet written)
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice", "frontend-editor"]
---

# Implementation Plan: Editor Link Picker as a Toolbar Row

## 1. Architectural Strategy & Task Graph

Single-component refactor; the vertical slice is the component test seam (real
headless TipTap editor in jsdom, pattern proven in `wp-block-move.test.ts`).
Ticket-001 moves the structure; Ticket-002 pins behavior parity on top of it.

```mermaid
graph TD
    T1[Ticket-001: state lift + panel sibling row + data seam] --> T2[Ticket-002: behavior parity + caret guard tests]
```

## 2. Requirements & Constraints

- **REQ-001/002** → Ticket-001 (panel = sibling row; `data-wp-toolbar-row` seam; row structurally unchanged)
- **REQ-003/004/005** → Ticket-002 (prefill, normalization, Enter/Terapkan, new-tab, focus, toggle, unlink)
- **REQ-006** → Ticket-002 (caret guard `--wp-toolbar-offset` adapts via ResizeObserver)
- **SEC-001** → unchanged `normalizeEditorLinkHref` (both tickets assert existing behavior)
- **CON-001/002/003** → no deps; caret-guard mechanism untouched; only
  `wp-inline-toolbar.tsx` (+ new test file) modified

## 3. Risks & Assumptions (Extracted from Spec)

- **ASSUMPTION-001**: "Too cramped" = horizontal scrollbar + clipped picker when
  the link panel opens. (Risk: Low | matches screenshot + code path)
- **ASSUMPTION-002**: no Escape/outside-click handling (parity with current dropdown).
  (Risk: Low | parity documented)
- **ASSUMPTION-003** `[Assumed / Backlog]`: "Kapital…" label truncation — out of scope.
- **RISK-001**: rendering `WpInlineToolbar` in jsdom requires a real headless
  TipTap `Editor` (StarterKit **+ Link**) and a `ResizeObserver` stub (jsdom gap).
  Mitigation: local stub class in the test file; fallback if `useToolbarTick`
  misbehaves headless — assert via `editor.state` + extracted panel component.
- **RISK-002**: `chain().focus()` on a headless editor (no attached DOM) — expected
  to no-op gracefully; if it throws, that is a real robustness finding → fix in
  GREEN, not by mocking.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: Single Vertical Slice (structure + parity)

#### Ticket-001: State lift + panel sibling row (`data-wp-toolbar-row` seam)
- **Target Seam:** `WpInlineToolbar` DOM structure (`frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`)
- **Upstream Ref:** Spec §4.1, §5 AC-001/002/007
- **File Impact:** `wp-inline-toolbar.tsx`, `wp-inline-toolbar.test.tsx` (new) (Size S)
- [ ] **Step 1 (RED):** New `wp-inline-toolbar.test.tsx`: real headless Editor (StarterKit + Link), local `ResizeObserver` stub; render `<WpInlineToolbar editor onImage>`; click the "Tautan" button → (a) the URL input (placeholder `https://contoh.id atau /halaman`) renders, (b) `input.closest("[data-wp-toolbar-row]")` is `null`, (c) the row element with `data-wp-toolbar-row` exists and keeps `overflow-x-auto`; click "Tautan" again → input gone (AC-001/002/007).
- [ ] **Step 2 (GREEN):** Lift `open/href/newTab` state into `WpInlineToolbar` (`linkPanelOpen/linkHref/linkNewTab`); dissolve `LinkInsertPicker` — the `ToolButton` "Tautan" stays in the row calling `toggleLinkPanel()`; the panel JSX renders as a sibling full-width row (`w-full max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-md`) directly after the main row; add `data-wp-toolbar-row` to the scrolling row. Labels unchanged ("Tautan", "Lepas tautan", "Terapkan", "Buka di tab baru").
- [ ] **Step 3 (VERIFY):** `cd frontend && npm run test -- wp-inline-toolbar && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `refactor(editor): render link picker as a toolbar row below the buttons`

#### Ticket-002: Behavior parity + caret guard (AC-003…006, 008, 009)
- **Target Seam:** Same component test; real editor interactions
- **Upstream Ref:** Spec §5 AC-003…006, AC-008, AC-009 | REQ-003/005/006
- **File Impact:** `wp-inline-toolbar.test.tsx` (Size S)
- [ ] **Step 1 (RED):** Tests: (a) type URL + Enter → `editor.isActive("link")` true with normalized href, panel closed (AC-003); (b) invalid href (`javascript:alert(1)`) → warning paragraph renders, Terapkan disabled (AC-004); (c) check "Buka di tab baru" → applied attrs contain `target:"_blank"` + `rel:"noopener"` (AC-005); (d) cursor inside an existing link (apply one first, `setTextSelection` into it) → open panel → input prefilled + checkbox checked (AC-006); (e) panel "Lepas tautan" → `unsetLink` + panel closed; row's `Link2Off` ToolButton still functional (AC-008); (f) panel open/close changes `--wp-toolbar-offset` on `document.documentElement` via the stubbed ResizeObserver callback (AC-009).
- [ ] **Step 2 (GREEN):** Only if a test exposes a regression from Ticket-001's move — parity fixes stay inside `wp-inline-toolbar.tsx`; expected minimal/no code change (this ticket is primarily the parity net).
- [ ] **Step 3 (VERIFY):** `npm run test && npm run typecheck && npm run lint`.
- [ ] **Step 4 (COMMIT):** `test(editor): pin link picker behavior parity and caret guard`

- [ ] **VERIFY PHASE 1:** Full frontend suite: `npm run test && npm run typecheck && npm run lint`.
- [ ] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation, then handoff to packaging/release.

## 5. Rollback / Recovery Plan

- **RBCK-001:** Each ticket is one atomic commit touching one production file — `git revert <sha>` individually.
- **RBCK-002:** If jsdom rendering proves flaky (RISK-001), fall back to extracting the panel into a pure presentational component and testing it with a real editor only at the panel level — public API unchanged.

## 6. Final Floor-Guard Gate

- [ ] `cd frontend && npm run test && npm run typecheck && npm run lint` — 0 failures.
- [ ] Only `wp-inline-toolbar.tsx` (+ new test file) touched in production code; no dependencies added.
- [ ] Zero suppressions (`@ts-ignore`, `eslint-disable`, skipped tests); ResizeObserver stub lives only in tests.
- [ ] All preserved labels verbatim: "Tautan", "Lepas tautan", "Terapkan", "Buka di tab baru"; `normalizeEditorLinkHref` untouched.
- [ ] AC-001…AC-009 all traceable: AC-001/002/007→T1, AC-003…006/008/009→T2.
