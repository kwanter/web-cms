# Plan: Fix WordPress Import Base URL + Empty State/Table UI

## Goal
Fix ugly UI/UX in `/cms/dashboard/wordpress-import` based on screenshots:
1. Source panel Base URL display is broken.
2. Run/latest + history area feels too bare.
3. History table header collapses visually into `IDStatusImportedSkippedFailedSelesai`.
4. Empty state lacks guidance/action.

Keep backend/API unchanged. Frontend-only polish.

## Screenshot issues

### Source panel
- Label + input/value visually collapse: `Base URLhttps://www.pn-tanah{`
- URL appears as plain text, not a proper field.
- Field width/overflow/truncation bad.
- Huge whitespace makes form feel unfinished.

### Latest run + history panel
- “Run terbaru / Belum ada import” card is technically clear but visually weak.
- “Idle” pill floats without enough structure.
- History table header text appears concatenated: `IDStatusImportedSkippedFailedSelesai`.
- Empty state says “Belum ada riwayat.” only; no next action.
- Table needs spacing/padding/scoped operation table styles.

## Diagnosis
Likely causes:
1. Existing labels use generic `className="space-y-2"`; if Tailwind utility spacing is unavailable/not applied in this CSS setup, label + input stack spacing fails.
2. `cms-input` and `cms-table` are generic; operation pages need operation-scoped form/table styles.
3. URL field needs explicit `display`, `gap`, `min-width: 0`, and a full-width input wrapper.
4. Table cells/headers need explicit padding, text alignment, border separation, and muted uppercase header styling.
5. Empty states should guide the user to the next step (“Mulai dari Analisis sumber”).

## Proposed fix

### 1. Replace generic source field markup
File:
- `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`

Change Base URL field from generic `space-y-2` label to operation field:
```tsx
<label className="operation-field operation-field--url">
  <span className="operation-field__label">Base URL</span>
  <input className="cms-input operation-field__input" ... />
  <span className="operation-field-hint">Contoh: https://www.pn-tanahgrogot.go.id</span>
</label>
```

Change Limit field similarly:
```tsx
<label className="operation-field operation-field--limit">
  <span className="operation-field__label">Limit batch</span>
  <input className="cms-input operation-field__input" ... />
  <span className="operation-field-hint">Maks. 20 agar aman dari timeout cPanel.</span>
</label>
```

### 2. Add operation-scoped field CSS
File:
- `frontend/src/app/globals.css`

Add/adjust:
```css
.operation-form-grid {
  display: grid;
  grid-template-columns: minmax(280px, 1fr) minmax(120px, 180px);
  gap: 1rem;
  align-items: start;
}

.operation-field {
  display: grid;
  gap: .45rem;
  min-width: 0;
}

.operation-field__label {
  color: var(--muted-foreground);
  font-size: .78rem;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.operation-field__input {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  border-radius: 14px;
  border: 1px solid color-mix(in oklch, var(--border) 85%, transparent);
  background: rgba(255,255,255,.88);
  color: var(--foreground);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.65), 0 1px 2px rgba(62,34,22,.04);
}

.operation-field--url .operation-field__input {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: .92rem;
}
```

### 3. Improve latest run empty state
File:
- `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`

In `RunCard` when no run:
- Keep heading but make it more helpful:
  - label: `Run terbaru`
  - title: `Belum ada import berjalan`
  - helper: `Mulai dengan Analisis sumber, lalu Dry Run sebelum import nyata.`
- Add compact checklist/list inside the card:
  - `1. Analisis sumber`
  - `2. Simulasi dry run`
  - `3. Import batch kecil`
- Keep `Idle` pill.

### 4. Replace history table with operation-scoped table
File:
- `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`

Change table class:
```tsx
<table className="operation-table">
```

Improve empty state row:
```tsx
<tr>
  <td colSpan={6}>
    <div className="operation-empty-state">
      <strong>Belum ada riwayat import.</strong>
      <span>Jalankan Analisis atau Dry Run untuk mulai mencatat run.</span>
    </div>
  </td>
</tr>
```

Optional: wrap status pill in table cell but keep compact.

### 5. Add operation table/empty CSS
File:
- `frontend/src/app/globals.css`

Add:
```css
.operation-table {
  width: 100%;
  min-width: 640px;
  border-collapse: separate;
  border-spacing: 0;
}

.operation-table th,
.operation-table td {
  padding: .85rem .95rem;
  border-bottom: 1px solid color-mix(in oklch, var(--border) 82%, transparent);
  text-align: left;
  vertical-align: middle;
  white-space: nowrap;
}

.operation-table th {
  color: var(--muted-foreground);
  font-size: .72rem;
  font-weight: 850;
  letter-spacing: .08em;
  text-transform: uppercase;
  background: color-mix(in oklch, var(--secondary) 72%, white);
}

.operation-table tbody tr:last-child td { border-bottom: 0; }

.operation-empty-state {
  display: grid;
  gap: .25rem;
  padding: 1.25rem;
  text-align: center;
  color: var(--muted-foreground);
}

.operation-empty-state strong { color: var(--foreground); }
```

Also add:
```css
.operation-mini-steps {
  display: grid;
  gap: .5rem;
  margin-top: 1rem;
}
.operation-mini-steps li { ... }
```

### 6. Mobile behavior
- URL/limit fields stack at <=760px.
- Table stays horizontally scrollable via existing `overflow-x-auto` wrapper.
- Empty state remains readable.

### 7. Verify
Commands:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint "src/app/cms/dashboard/wordpress-import/page.tsx" "src/components/cms/operation-console.tsx"
bun run build
```

Backend regression not needed; no API changes.

Manual visual QA:
- Open `/cms/dashboard/wordpress-import`.
- Base URL appears inside a real input box.
- Label has visible spacing above input.
- URL is readable, not merged with label.
- Limit field compact to the right on desktop.
- Latest-run empty card gives clear next steps.
- History table headers have visible column spacing; no concatenated text.
- Empty table state gives action guidance.
- Mobile stacks fields; table scrolls; no horizontal page overflow.

## Success criteria
- No `Base URLhttps://...` merged text.
- URL field visually clear and editable.
- “Run terbaru” empty state guides user.
- History table header no longer visually concatenated.
- Empty state tells user what to do next.
- Targeted lint + build pass.
