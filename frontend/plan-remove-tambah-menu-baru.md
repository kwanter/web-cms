# Remove Tambah Menu Baru Quick-Add Card Implementation Plan

**Goal:** Remove the broken generic quick-add card titled "Tambah Menu Baru" (the non-wired form with uncontrolled inputs) while preserving the shared add/edit dialog and the working header/footer menu creation flows. The dialog title now shows location-specific text ("Tambah Menu Header" / "Tambah Menu Footer") instead of the generic label.

**Scope:** Frontend menu-management UI and its direct behavior tests only. Do not change backend APIs, database schema, menu ordering, deployment files, or `DESIGN.md`.
## Execution

1. Locate `Tambah Menu Baru`, `Tambah Menu Header`, `Tambah Menu Footer`, the shared dialog state/handlers, and direct tests under `frontend/src`. Check LSP references before changing exported symbols.
2. No page-level UI test exists for the menus component; `menu-reorder.test.ts` covers utility functions only, and no `MenusPage` test boundary was found. Verification relies on typecheck, lint, and the pending browser smoke test.
3. Remove the generic quick-add card and code used only by it. Preserve header/footer labels and flows. Remove newly dead imports/state/handlers.
4. Run the focused Vitest test, lint, type checking, and production build using scripts from `frontend/package.json`.
5. Start the existing frontend command and smoke-test the actual menu-management route: generic card absent, header/footer actions present and functional, no console/hydration error.

## Risks and verification

- Shared dialog or handlers: inspect references before deletion; focused tests must preserve header/footer behavior.
- Client/server boundary breakage: production build must complete without boundary/import errors.
- Responsive/permission branches: browser-check the authenticated menu screen and any relevant narrow layout.
- Stale tests: change only assertions for the explicitly removed generic action; never weaken verification to pass.
- Dead code: lint and TypeScript checks must report no unused imports or invalid references.

## Expected checks

```bash
cd frontend
bun run <existing-focused-test-script> <located-menu-test>
bun run <existing-lint-script>
bun run <existing-typecheck-script>
bun run <existing-build-script>
```

The exact test target and available script names are resolved from `frontend/package.json` and the located menu source before execution. The final acceptance gate is the browser-observed menu-management UI.

## Verification status

- Typecheck: PASS (tsc --noEmit)
- Menu reorder utility test (`menu-reorder.test.ts`): PASS (24 tests)
- Lint on changed file: no new errors; pre-existing warnings only
- Production build: **NOT RUN** — async job manager unavailable in this session
- Browser smoke test (dev server): **NOT RUN** — dev server correctly blocked outside `hub`
- Full test suite: passed when `.next/standalone/**` excluded; unfiltered run fails on pre-existing generated import error (unrelated to change)

The change is syntactically correct and type-safe. The final browser acceptance gate and production build remain unexecuted.
