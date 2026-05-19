# Plan: Polish Update System + WordPress Import Button UI/UX

## Goal
Fix terrible button UI/UX on:
- `/cms/dashboard/system-updates`
- `/cms/dashboard/wordpress-import`

Keep backend/API behavior unchanged. Improve visual hierarchy, action clarity, spacing, disabled/loading states, danger affordance, mobile tap targets, and operation flow confidence.

## Current context
Existing implementation already has:
- shared `frontend/src/components/cms/operation-console.tsx`
- scoped `.operation-*` CSS in `frontend/src/app/globals.css`
- WordPress import page with Analyze / Dry Run / Import Batch actions
- System updater page with Check / Install / Rollback actions
- admin_it menu visibility already implemented
- targeted lint/build currently passes

Current pain points from audit:
1. Buttons use generic `cms-button` styles → cramped, inconsistent, weak hierarchy.
2. Hero actions mix primary + danger side-by-side → rollback looks equally available/normal.
3. Import workflow buttons are crowded, text-only, weak step meaning.
4. Disabled state is unclear; user may not understand why import/install blocked.
5. Loading state is just label change, no visual feedback/spinner.
6. Destructive actions lack risk framing near the actual button.
7. Mobile layout likely wraps awkwardly; tap targets need 44px+.
8. Actions are scattered: hero action area vs source panel vs risk cards.

## Design direction
Use Refactoring UI + UX heuristics:
- One obvious primary CTA per task stage.
- Secondary actions muted/outline.
- Danger action separated and visually lower priority, not beside primary install.
- Use verb + noun labels: “Cek update”, “Install rilis”, “Rollback terakhir”, “Analisis sumber”, “Simulasi dry run”, “Import 10 konten”.
- Add helper text below button groups explaining constraints.
- Add consistent min-height, focus ring, hover, active, disabled, loading spinner.
- Keep color system restrained: blue=check/analyze, green=install/import, amber=dry-run/manual, red=rollback/danger.
- Mobile: full-width buttons, clear stacking, no squeezed row.

## Proposed implementation

### 1. Add shared operation action primitives
File: `frontend/src/components/cms/operation-console.tsx`

Add:
- `OperationActionBar`
  - wraps actions with optional `hint`
  - class: `operation-action-bar`
- `OperationButton`
  - props:
    - `children`
    - `tone?: "primary" | "secondary" | "blue" | "green" | "amber" | "danger" | "ghost"`
    - `isLoading?: boolean`
    - `disabled?: boolean`
    - `icon?: ReactNode`
    - normal button props
  - class: `operation-button operation-button--{tone}`
  - spinner if loading
- optional `OperationDangerZone`
  - visually separates rollback with title/description/action
  - class: `operation-danger-zone`

Keep existing components backward-compatible.

### 2. Replace generic action buttons on WordPress Import page
File: `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`

Change hero action:
- Current: generic Refresh button in hero
- New: `OperationButton tone="ghost"` → “Refresh status”

Change source panel action row:
- Use `OperationActionBar`
- Buttons:
  1. `OperationButton tone="blue" isLoading={action === "analyze"}` → “Analisis sumber”
  2. `OperationButton tone="amber" isLoading={action === "dry-run"}` → “Simulasi dry run”
  3. `OperationButton tone="green" isLoading={action === "import"} disabled={!canImport || !!action}` → “Import {limit} konten”
- Hint copy:
  - if blocked: “Import browser wajib limit 1–20 dan Tanpa media aktif.”
  - if ready: “Aman untuk batch kecil. Jalankan dry run sebelum import nyata.”

Improve inputs near actions:
- Add inline help text under limit input: “Maks. 20 untuk mencegah timeout cPanel.”
- Make `Tanpa media` option visually selected/required; if unchecked, show warning near checkbox.
- Force reimport as quieter advanced option, not visually equal to no-media.

### 3. Replace generic action buttons on System Update page
File: `frontend/src/app/cms/dashboard/system-updates/page.tsx`

Hero action area:
- `OperationButton tone="blue" isLoading={action === "check"}` → “Cek update”
- `OperationButton tone="green" isLoading={action === "install"} disabled={!index?.enabled || !!action}` → “Install rilis”
- Remove rollback from hero primary cluster.

Add rollback as separate danger zone after risk cards or after status/progress:
- `OperationDangerZone`
  - title: “Rollback rilis terakhir”
  - description: “Gunakan hanya setelah membaca log. Rollback mengembalikan artefak backup terakhir.”
  - action: `OperationButton tone="danger" isLoading={action === "rollback"}` → “Rollback terakhir”

Add hint under hero action bar:
- if disabled: “Updater disabled. Aktifkan `UPDATER_ENABLED=true` di cPanel.”
- if enabled: “Cek update dulu sebelum install.”

### 4. CSS polish scoped to operation buttons
File: `frontend/src/app/globals.css`

Add styles:
- `.operation-action-bar`
  - flex wrap, gap 10–12px, align center
  - nested hint full-width small muted text
- `.operation-button`
  - inline-flex center, gap 8px
  - min-height 44px
  - border-radius 14–16px
  - padding 10px 16px
  - font-weight 800
  - border, shadow-sm, transition
  - focus-visible ring
  - disabled opacity + cursor not-allowed
- tone variants:
  - secondary/ghost muted neutral
  - blue for check/analyze
  - green for install/import primary operation
  - amber for dry-run/manual caution
  - danger for rollback only
- `.operation-button__spinner`
  - small CSS spinner
- `.operation-danger-zone`
  - red-tinted border/background, but not screaming
  - action aligned right desktop, full-width mobile
- mobile media:
  - `.operation-button { width: 100%; justify-content: center; }`
  - `.operation-action-bar { align-items: stretch; }`

### 5. Optional UI tests (only if cheap)
No backend changes needed.
Add/adjust tests only if existing frontend test harness can easily render pages without auth/API complexity. Otherwise rely on lint/build + visual/browser QA.

## Verification
Frontend:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint "src/components/cms/operation-console.tsx" "src/app/cms/dashboard/wordpress-import/page.tsx" "src/app/cms/dashboard/system-updates/page.tsx" "src/components/cms/system-updates/*.tsx"
bun run build
```

Backend not needed unless API changes, but optional regression:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WordPressRestImportApiTest
php artisan test --filter=SystemUpdateApiTest
```

Manual browser QA:
1. Login as `admin_it`.
2. Open `/cms/dashboard/wordpress-import`.
   - Confirm main flow visually obvious: Analyze → Dry Run → Import.
   - Uncheck “Tanpa media” → import button clearly disabled + reason visible.
   - Set limit >20 impossible/blocked by input + warning remains clear.
   - Trigger analyze/dry-run → button loading state visible.
3. Open `/cms/dashboard/system-updates`.
   - Check + Install are primary operation actions.
   - Rollback is separated in danger zone.
   - If updater disabled, install disabled reason visible.
   - Restart/manual cPanel info still clear.
4. Mobile viewport ~390px:
   - Buttons full-width, 44px+ height, no overflow.
   - Danger zone readable.

## Risks / tradeoffs
- Visual-only change should avoid backend regressions.
- Existing `.cms-button` still used elsewhere; do not globally change it to avoid broad regressions.
- Avoid overusing red. Rollback must be cautious but not visually overwhelming.
- If browser QA reveals operation hero still too crowded, move all actions out of hero into dedicated first panel.

## Success criteria
- UI score target: 8.5+/10.
- Primary action obvious on each page.
- Rollback no longer appears as normal peer of Install.
- Loading/disabled states self-explanatory.
- Mobile button layout clean.
- Targeted lint + build pass.
