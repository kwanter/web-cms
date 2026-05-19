# WordPress Importer + System Updater UI/UX Polish Implementation Plan

> For Hermes: implement only after user approval. Use refactoring-ui, ux-heuristics, web-cms-codebase, and test-driven-development. Keep backend importer/updater behavior unchanged except UI-only refinements.

Goal: make `/cms/dashboard/wordpress-import` and `/cms/dashboard/system-updates` feel like polished operational tools instead of plain admin forms.

Architecture: keep existing API/client logic. Improve frontend composition through reusable operation-page components and scoped CSS. Add no new backend behavior. Preserve cPanel-safe update warnings and browser import constraints (`limit <= 20`, `no_media=true`).

Tech Stack: Next.js 16, React 19, TypeScript, existing CMS CSS classes, Laravel API already implemented.

---

## Current UI Score

Refactoring UI score: 5/10
- Good: pages are functional, clear buttons, basic card structure.
- Weak: flat hierarchy, generic cards, little grouping, no process/step guidance, weak data visualization, alerts dominate.

UX Heuristics score: 6/10
- Good: actions visible, loading labels exist, warnings present.
- Weak: users must infer workflow order, risks are text-only, no “where am I in this operation” structure, dry-run/import distinction not visually strong.

Target score: 9/10
- Strong page hero + status summary.
- Clear operation workflow: 1) Analyze → 2) Dry Run → 3) Import Batch.
- Better visual hierarchy for key metrics.
- Risk/constraint cards instead of long warning blocks.
- Consistent operational design across Importer and Updater.

---

## Design Principles

Use Refactoring UI:
- Grayscale first, color for semantic accents only.
- One primary CTA per page/section.
- Labels muted, values emphasized.
- More spacing between groups, less inside groups.
- Cards need depth: subtle border, soft shadow, background gradient.

Use UX Heuristics:
- Visibility of system status: status pills, progress panels, last checked/import run.
- Error prevention: disable invalid import paths; explain why near control.
- Recognition over recall: show workflow steps and constraints inline.
- Help recover: error cards show next action.

---

## Scope

Pages:
- `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`
- `frontend/src/app/cms/dashboard/system-updates/page.tsx`

Optional reusable component file:
- Create `frontend/src/components/cms/operation-console.tsx`

CSS:
- Modify `frontend/src/app/globals.css` with scoped classes only:
  - `.operation-page`
  - `.operation-hero`
  - `.operation-metric-grid`
  - `.operation-metric-card`
  - `.operation-stepper`
  - `.operation-step`
  - `.operation-status-pill`
  - `.operation-risk-grid`
  - `.operation-run-timeline`

Do not modify:
- Backend import behavior.
- Updater install/check/rollback API behavior.
- Sidebar layout except optional label/icon polish if needed.

---

## Acceptance Criteria

1. WordPress importer page has:
   - polished hero with operational status.
   - 3-step workflow: Analyze, Dry Run, Import Batch.
   - metric cards for last run, imported, skipped, failed.
   - risk/constraint cards: browser import no-media, DB backup, queue pending.
   - form controls visually grouped and easier to scan.
   - history table remains available.
2. System updater page has:
   - polished hero with current version, backend version, driver, updater enabled state.
   - clearer update availability panel after checking.
   - risk/constraint cards: cPanel mode, frontend restart, rollback caution.
   - existing status/progress/history components retained.
3. Both pages share consistent visual language.
4. Mobile layout does not overflow horizontally.
5. Targeted ESLint passes.
6. `bun run build` passes.
7. No backend tests required unless backend touched.

---

## Task 1: Add reusable operation UI primitives

Objective: avoid copy-paste and create consistent admin operation UI.

Files:
- Create: `frontend/src/components/cms/operation-console.tsx`

Components:
- `OperationHero`
- `OperationMetricCard`
- `OperationStatusPill`
- `OperationRiskCard`
- `OperationStep`

Implementation sketch:

```tsx
export function OperationHero({ eyebrow, title, description, meta, actions, tone = "blue" }: Props) {
  return (
    <section className={`operation-hero operation-hero--${tone}`}>
      <div>
        <p className="operation-hero__eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
        {meta ? <div className="operation-hero__meta">{meta}</div> : null}
      </div>
      {actions ? <div className="operation-hero__actions">{actions}</div> : null}
    </section>
  );
}
```

Constraints:
- Use plain React + CSS classes.
- No new dependency.
- Keep props simple.

Verification:

```bash
cd frontend
bunx eslint "src/components/cms/operation-console.tsx"
```

---

## Task 2: Add scoped CSS for operation pages

Objective: provide professional visual hierarchy without disrupting other CMS pages.

File:
- Modify: `frontend/src/app/globals.css`

CSS sections:
- hero surface with gradient + border + soft shadow.
- metric cards with label/value hierarchy.
- status pills for success/warning/error/neutral.
- stepper responsive grid.
- risk cards.
- mobile-safe `min-width: 0`, `overflow-wrap: anywhere`.

Guidelines:
- Use existing theme variables if present.
- Keep contrast readable.
- Avoid global table/button rewrites.
- Prefix all classes with `operation-` to avoid regressions.

Verification:

```bash
cd frontend
bun run build
```

---

## Task 3: Polish WordPress Importer page

Objective: turn importer into a guided operational workflow.

File:
- Modify: `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`

New page structure:

1. `OperationHero`
   - eyebrow: `WordPress REST importer`
   - title: `Import WordPress`
   - description: `Migrasi konten lama secara bertahap dan aman.`
   - meta pills:
     - `Mode: Browser batch`
     - `Media: CLI/Queue only`
     - `Limit: 1–20`
   - action: refresh

2. Metric grid:
   - Latest run status.
   - Imported count.
   - Skipped count.
   - Failed count.

3. Workflow stepper:
   - Analyze: reads source, no writes.
   - Dry Run: creates run only, no content writes.
   - Import Batch: content-only, no media.

4. Source card:
   - Base URL + limit side by side.
   - `Tanpa media` locked/visually important.
   - Force reimport as secondary advanced option.
   - Buttons aligned with workflow.

5. Safety cards:
   - Backup DB before real import.
   - Media import needs CLI/Queue.
   - Full import deferred until queue confirmed.

6. Analysis panel:
   - turn counts into metric cards.
   - category chips use muted accent.
   - sample posts as compact list.

7. Latest run + history:
   - keep existing table but polish labels/status pill.

Important UX copy:
- Avoid long warning paragraph.
- Use short actionable phrases.
- Error copy: tell what user should do next.

Verification:

```bash
cd frontend
bunx eslint "src/app/cms/dashboard/wordpress-import/page.tsx" "src/components/cms/operation-console.tsx"
bun run build
```

---

## Task 4: Polish System Updates page

Objective: make updater feel like a release-management console.

File:
- Modify: `frontend/src/app/cms/dashboard/system-updates/page.tsx`

New page structure:

1. `OperationHero`
   - eyebrow: `Release management`
   - title: `Update Sistem`
   - description: `Cek, install, dan rollback release dengan mode cPanel-safe.`
   - meta pills:
     - frontend version
     - backend version
     - driver
     - enabled/disabled
   - actions: Cek Update, Install, Rollback

2. Update availability card after check:
   - if update available: highlighted panel with version and install CTA emphasis.
   - if latest: calm success/neutral state.

3. Risk cards:
   - Updater disabled: show setup action text.
   - cPanel frontend restart required: clear manual step.
   - Rollback: caution, destructive-ish secondary action.

4. Keep existing components:
   - `UpdateStatusCard`
   - `UpdateProgressPanel`
   - `UpdateHistoryTable`

5. Improve layout order:
   - hero
   - status/risk cards
   - latest status/progress
   - history

Constraints:
- Do not change install/check/rollback logic.
- Keep cPanel warning exact in meaning.

Verification:

```bash
cd frontend
bunx eslint "src/app/cms/dashboard/system-updates/page.tsx" "src/components/cms/operation-console.tsx"
bun run build
```

---

## Task 5: Mobile and overflow QA

Objective: ensure polish does not recreate dashboard overflow bugs.

Files:
- `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`
- `frontend/src/app/cms/dashboard/system-updates/page.tsx`
- `frontend/src/app/globals.css`

Checks:
- Use `min-width: 0` on grid children.
- Use `overflow-wrap: anywhere` for URLs, versions, git SHA.
- Make hero actions wrap on small screens.
- Tables remain inside overflow-x containers.

Optional browser check if dev server is running:

```js
document.documentElement.scrollWidth <= document.documentElement.clientWidth
```

---

## Task 6: Final verification

Commands:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint "src/components/cms/operation-console.tsx" "src/app/cms/dashboard/wordpress-import/page.tsx" "src/app/cms/dashboard/system-updates/page.tsx" "src/app/globals.css"
bun run build
```

Backend sanity only if no backend touched:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan route:cache
```

Manual QA:
1. Open `/cms/dashboard/wordpress-import`.
2. Confirm first glance answers:
   - what page is this?
   - current mode?
   - what should I do first?
   - what is safe/unsafe?
3. Run Analyze.
4. Run Dry Run.
5. Confirm Import Batch disabled when `Tanpa media` unchecked.
6. Open `/cms/dashboard/system-updates`.
7. Click Cek Update.
8. Confirm update availability is readable without scanning table.
9. Confirm Rollback looks cautionary, not primary.
10. Check mobile width no horizontal overflow.

---

## Non-goals

- No queue implementation yet.
- No new backend endpoints.
- No redesign of entire dashboard shell/sidebar.
- No changes to WP editor.
- No changes to public site.

---

## Suggested execution mode

Because both pages share CSS/components, implement in one branch/batch:
1. create shared operation components.
2. add scoped CSS.
3. polish importer.
4. polish updater.
5. verify.

Ready for execution after user approval.
