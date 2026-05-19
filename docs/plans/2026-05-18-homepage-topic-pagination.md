# Homepage Topic Pagination Buttons Plan

> For Hermes: implement after user approval. Use TDD for behavior, keep backend/API unchanged unless frontend list lacks enough items.

Goal: Add polished `Sebelumnya` and `Sesudah` controls to homepage `Topik Terkini` tabs (`Berita`, `Pengumuman`, `Relaas`) so users can browse more items per tab, including good mobile UX.

Architecture: Frontend-only pagination inside `HomeTabs`. Keep current `TopicTab` data shape. Paginate each active tab client-side, reset page when switching tabs, and style controls via scoped public CSS. Do not alter public API routes or content mapper except if tests reveal item count is too low.

Tech Stack: Next.js 16, React 19, TypeScript, existing `HomeTabs`, `cms-types`, `globals.css`, Vitest/Testing Library.

---

## Current State

Files inspected:
- `frontend/src/components/home-tabs.tsx`
- `frontend/src/app/globals.css`

Current behavior:
- `HomeTabs` renders all `activeTab.items` at once.
- No pagination state.
- No `Sebelumnya`/`Sesudah` controls.
- CSS already has tab chips and list-card styles.

UX issue:
- Users see a long stack but have no clear browsing controls.
- Mobile needs touch-friendly controls; buttons must be visible, not hover-only.

---

## Design Decision

Use client-side pagination per active tab.

Default page size:
- Desktop/tablet/mobile: 3 cards per page for homepage scanability.
- If active tab has <= 3 items, hide controls.

Button labels:
- `← Sebelumnya`
- `Sesudah →`

Page indicator:
- `Halaman X dari Y`
- On mobile, indicator appears centered between/above buttons depending available width.

Disabled states:
- First page: `Sebelumnya` disabled.
- Last page: `Sesudah` disabled.
- Keep buttons visible when there are multiple pages for stable layout + clear state.

Accessibility:
- Buttons use `<button type="button">`.
- `aria-label`: `Topik sebelumnya`, `Topik sesudah`.
- `aria-live="polite"` for page indicator.
- 44px min touch target.

---

## Acceptance Criteria

1. `Topik Terkini` shows at most 3 cards per active tab page.
2. If a tab has 4+ items, controls appear:
   - `Sebelumnya`
   - `Halaman X dari Y`
   - `Sesudah`
3. `Sesudah` advances page.
4. `Sebelumnya` returns page.
5. Switching tab resets to page 1.
6. Buttons are disabled at bounds.
7. Mobile layout:
   - controls wrap cleanly.
   - buttons are full-width or balanced two-column under 640px.
   - tap target >= 44px.
   - no horizontal overflow.
8. Existing internal/external/no-href card rendering remains unchanged.
9. Targeted tests pass.
10. Targeted ESLint + build pass.

---

## Task 1: Add failing HomeTabs pagination tests

Objective: lock expected behavior before implementation.

File:
- Create: `frontend/src/components/home-tabs.test.tsx`

Test cases:
1. Renders only first 3 items when active tab has 5 items.
2. Clicking `Sesudah` shows item 4/5 and hides item 1.
3. Clicking `Sebelumnya` returns to item 1.
4. Switching from `Berita` page 2 to `Pengumuman` resets to page 1.
5. Controls hidden when active tab has <= 3 items.

Suggested test data:
```ts
const tabs = [
  {
    id: "berita",
    label: "Berita",
    items: Array.from({ length: 5 }, (_, index) => ({
      title: `Berita ${index + 1}`,
      description: `Ringkasan ${index + 1}`,
      meta: "Berita",
      href: `/berita/${index + 1}`,
    })),
  },
  {
    id: "pengumuman",
    label: "Pengumuman",
    items: [
      { title: "Pengumuman 1", meta: "Pengumuman", href: "/pengumuman/1" },
    ],
  },
];
```

Command:
```bash
cd frontend
bunx vitest run src/components/home-tabs.test.tsx --reporter=verbose
```

Expected before implementation: fail because all items render and controls absent.

---

## Task 2: Implement client-side pagination in HomeTabs

Objective: add behavior with minimal component changes.

File:
- Modify: `frontend/src/components/home-tabs.tsx`

Implementation details:
- Add constants:
```ts
const ITEMS_PER_PAGE = 3;
```
- Add state:
```ts
const [page, setPage] = useState(0);
```
- Derive:
```ts
const totalPages = Math.max(1, Math.ceil(activeTab.items.length / ITEMS_PER_PAGE));
const safePage = Math.min(page, totalPages - 1);
const visibleItems = activeTab.items.slice(safePage * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE + ITEMS_PER_PAGE);
const hasPagination = activeTab.items.length > ITEMS_PER_PAGE;
```
- Use `visibleItems.map(...)` instead of `activeTab.items.map(...)`.
- On tab click:
```ts
setActiveTabId(tab.id);
setPage(0);
```
- Buttons:
```tsx
{hasPagination ? (
  <div className="home-topic-pagination" aria-label="Navigasi topik terkini">
    <button ... disabled={safePage === 0}>← Sebelumnya</button>
    <span aria-live="polite">Halaman {safePage + 1} dari {totalPages}</span>
    <button ... disabled={safePage >= totalPages - 1}>Sesudah →</button>
  </div>
) : null}
```

Keep render branches for `<article>`, external `<a>`, internal `<Link>` unchanged except source array.

---

## Task 3: Add responsive UI CSS

Objective: make buttons polished and mobile-friendly.

File:
- Modify: `frontend/src/app/globals.css`

Add scoped classes near `.tabbed-module` styles:
```css
.home-topic-pagination {
  display: grid;
  grid-template-columns: minmax(120px, auto) 1fr minmax(120px, auto);
  align-items: center;
  gap: 10px;
  margin-top: 16px;
}

.home-topic-pagination__button {
  min-height: 44px;
  border: 1px solid rgba(122, 87, 64, 0.14);
  border-radius: 999px;
  padding: 10px 16px;
  background: rgba(255, 251, 246, 0.9);
  color: var(--brand-main);
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(78, 30, 16, 0.08);
}

.home-topic-pagination__button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
  box-shadow: none;
}

.home-topic-pagination__status {
  color: var(--muted);
  font-size: 0.88rem;
  font-weight: 700;
  text-align: center;
}

@media (max-width: 640px) {
  .home-topic-pagination {
    grid-template-columns: 1fr 1fr;
  }
  .home-topic-pagination__status {
    grid-column: 1 / -1;
    order: -1;
  }
  .home-topic-pagination__button {
    width: 100%;
    padding-inline: 12px;
  }
}
```

Refactoring UI notes:
- Buttons secondary, not louder than tabs.
- Keep color warm/brown to match homepage.
- Disabled state visible but not hidden.

UX notes:
- Keep both buttons visible on mobile for recognition.
- 44px minimum height.
- Status centered so user knows page position.

---

## Task 4: Verify behavior and visual safety

Commands:
```bash
cd frontend
bunx vitest run src/components/home-tabs.test.tsx --reporter=verbose
bunx eslint "src/components/home-tabs.tsx" "src/components/home-tabs.test.tsx"
bun run build
```

Optional if browser available:
- Open homepage at desktop/mobile width.
- Confirm no horizontal overflow:
```js
document.documentElement.scrollWidth <= document.documentElement.clientWidth
```

---

## Non-Goals

- No backend pagination/API change.
- No infinite scroll.
- No redesign of entire `Topik Terkini` section.
- No change to post detail/listing pages.
- No change to previous excerpt cleanup behavior.

---

## Risks

- If homepage API only sends 3 items per tab, controls will not appear. If user expects more, backend `HomepagePayload` item limits must be inspected in a separate backend task.
- Existing full `public-pages.test.tsx` may have unrelated failures due `JadwalSidangWidget` async behavior; use targeted `home-tabs.test.tsx` for this component.
