# Jadwal Sidang Terkini — Filter + Pagination + All Today's Data

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development

**Goal:** Homepage "Jadwal Sidang Terkini" section fetches all today's schedules from the jadwal-sidang API (not homepage API), shows filter by date, shows pagination, and defaults to today's date.

**Why this approach:**

- Current: homepage uses `integrations.sipp_items` from homepage API (5 items, no filter, no pagination)
- New: homepage "Jadwal Sidang Terkini" becomes a client component that calls `getJadwalSidang({ date: today })` directly, showing all today's items with filter + pagination

**Architecture:**
- `JadwalSidangWidget` — client component, accepts no props, fetches today's schedules on mount, renders filter + cards + pagination
- Homepage `page.tsx` renders `<JadwalSidangWidget />` inside the home grid
- `getJadwalSidang()` already exists and works — just call it from a client component

**Tech Stack:** Next.js App Router, React Client Component, existing API

---

## File Structure

- **Create:** `frontend/src/components/jadwal-sidang-widget.tsx` — Client component with filter + cards + pagination
- **Modify:** `frontend/src/app/(public)/page.tsx` — Replace `HomeScreen` section with `JadwalSidangWidget`
- **Modify:** `frontend/src/app/globals.css` — Add widget-specific styles

---

## Tasks

### Task 1: Create `JadwalSidangWidget` client component

**Files:**
- Create: `frontend/src/components/jadwal-sidang-widget.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { getJadwalSidang } from "@/lib/cms-client";
import { mapScheduleScreenData } from "@/lib/cms-mappers";
import { ScheduleCardList } from "@/components/public-pages";

function Pagination({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  if (lastPage <= 1) return null;

  const params = new URLSearchParams();
  if (currentPage > 1) params.set("page", String(currentPage - 1));
  const prevHref = params.toString() ? `?${params.toString()}` : "";

  return (
    <div className="jadwal-widget-pagination">
      <span className="jadwal-widget-pagination__info">
        Halaman {currentPage} dari {lastPage}
      </span>
      <div className="jadwal-widget-pagination__controls">
        {currentPage > 1 && (
          <a href={prevHref || "/"} className="jadwal-widget-pagination__btn">
            ← Sebelumnya
          </a>
        )}
        {currentPage < lastPage && (
          <a href={`?page=${currentPage + 1}`} className="jadwal-widget-pagination__btn">
            Berikutnya →
          </a>
        )}
      </div>
    </div>
  );
}

export function JadwalSidangWidget() {
  const [items, setItems] = useState<ReturnType<typeof mapScheduleScreenData> | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0]; // "2026-04-08"
  });

  const fetchSchedules = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const res = await getJadwalSidang({ date, page: 1 });
      const mapped = mapScheduleScreenData(res.data, { date }, {
        currentPage: res.current_page,
        lastPage: res.last_page,
        perPage: res.per_page,
        total: res.total,
      });
      setItems(mapped);
    } catch {
      setItems(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSchedules(dateFilter);
  }, [dateFilter, fetchSchedules]);

  return (
    <div className="jadwal-widget">
      <div className="jadwal-widget__filter">
        <label htmlFor="jadwal-date-filter" className="jadwal-widget__filter-label">
          Tanggal Sidang
        </label>
        <input
          id="jadwal-date-filter"
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="jadwal-widget__date-input"
        />
      </div>
      <div className="jadwal-widget__results">
        {loading ? (
          <p className="jadwal-widget__loading">Memuat...</p>
        ) : items && items.items.length > 0 ? (
          <>
            <div className="schedule-results-header">
              <span className="schedule-results-count">
                {items.pagination ? `${items.pagination.total} jadwal sidang` : `${items.items.length} jadwal sidang`}
              </span>
            </div>
            <ScheduleCardList items={items.items} />
            {items.pagination && items.pagination.lastPage > 1 && (
              <Pagination
                currentPage={items.pagination.currentPage}
                lastPage={items.pagination.lastPage}
              />
            )}
          </>
        ) : (
          <p className="jadwal-widget__empty">
            Tidak ada jadwal sidang pada tanggal ini.
          </p>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && bunx tsc --noEmit
```
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/jadwal-sidang-widget.tsx
git commit -m "feat: add JadwalSidangWidget client component with filter + pagination"
```

---

### Task 2: Add CSS for widget

**Files:**
- Modify: `frontend/src/app/globals.css` (add after schedule-empty styles)

- [ ] **Step 1: Add widget CSS**

In `globals.css`, add after the `.schedule-empty` styles (around line 1072):

```css
/* Jadwal Sidang Widget (homepage) */
.jadwal-widget {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.jadwal-widget__filter {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.jadwal-widget__filter-label {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--muted, #765947);
  white-space: nowrap;
}
.jadwal-widget__date-input {
  font-size: 0.8125rem;
  padding: 0.375rem 0.625rem;
  border: 1px solid var(--line, rgba(115, 74, 45, 0.12));
  border-radius: 8px;
  background: var(--surface, #f6f1eb);
  color: var(--text, #362722);
  cursor: pointer;
}
.jadwal-widget__date-input:focus {
  outline: none;
  border-color: var(--brand-main, #8d1f16);
}

.jadwal-widget__results {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.jadwal-widget__loading,
.jadwal-widget__empty {
  font-size: 0.875rem;
  color: var(--muted, #765947);
  padding: 1.5rem 0;
  text-align: center;
}

/* Pagination */
.jadwal-widget-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 0 0;
}
.jadwal-widget-pagination__info {
  font-size: 0.8125rem;
  color: var(--muted, #765947);
}
.jadwal-widget-pagination__controls {
  display: flex;
  gap: 0.5rem;
}
.jadwal-widget-pagination__btn {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--brand-main, #8d1f16);
  text-decoration: none;
  padding: 0.375rem 0.875rem;
  border: 1px solid var(--brand-main, #8d1f16);
  border-radius: 8px;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.jadwal-widget-pagination__btn:hover {
  background-color: var(--brand-main, #8d1f16);
  color: white;
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/app/globals.css
git commit -m "style: add jadwal sidwidget CSS"
```

---

### Task 3: Replace homepage section with widget

**Files:**
- Modify: `frontend/src/app/(public)/page.tsx`

- [ ] **Step 1: Update homepage**

```tsx
import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { HomeScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";

export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return (
    <HomeScreen data={homeData}>
      <JadwalSidangWidget />
    </HomeScreen>
  );
}
```

Wait — `HomeScreen` doesn't accept children. Let me look at its signature again.

Looking at `HomeScreen` (line 295-301), it accepts `{ data, forceStickyPreview? }`. We can't easily inject children. Better approach: keep `HomeScreen` as-is for most content, but override the schedule section.

**Alternative approach:** Modify `HomeScreen` to accept optional `scheduleOverride` prop, or check if `data.scheduleItems` has a special "widget mode" flag.

Simpler: just override the schedule section directly in `page.tsx` without changing `HomeScreen`.

**Revised approach:** Add the widget as a sibling in the page, replacing the `SurfaceCard` from `HomeScreen`.

Actually, the cleanest approach: modify `HomeScreen` to conditionally render `ScheduleCardList` OR the widget based on a flag. Since we want the widget on homepage, we add a prop.

**Final approach:**

Step 1: Update `HomeScreen` to accept optional `scheduleWidget` slot:

```tsx
export function HomeScreen({
  data,
  forceStickyPreview = false,
  scheduleWidget,
}: {
  data: HomeScreenData;
  forceStickyPreview?: boolean;
  scheduleWidget?: React.ReactNode;
}) {
```

Then in the schedule section (line 332-334):
```tsx
<SurfaceCard title="Jadwal Sidang Terkini" compact>
  {scheduleWidget ?? <ScheduleCardList items={data.scheduleItems} />}
</SurfaceCard>
```

Step 2: Update `page.tsx` to pass the widget:
```tsx
export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return (
    <HomeScreen data={homeData}>
      <JadwalSidangWidget />
    </HomeScreen>
  );
}
```

Wait — `HomeScreen` accepts `scheduleWidget` not `children`. Fix `page.tsx`:

```tsx
export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return <HomeScreen data={homeData} scheduleWidget={<JadwalSidangWidget />} />;
}
```

And update `HomeScreen` signature:
- Add `scheduleWidget?: React.ReactNode` to props
- Replace `<ScheduleCardList items={data.scheduleItems} />` with `{scheduleWidget ?? <ScheduleCardList items={data.scheduleItems} />}`

- [ ] **Step 1: Update `HomeScreen` signature in `public-pages.tsx`**

Find `HomeScreen` function (line 295). Update props:

```tsx
export function HomeScreen({
  data,
  forceStickyPreview = false,
  scheduleWidget,
}: {
  data: HomeScreenData;
  forceStickyPreview?: boolean;
  scheduleWidget?: React.ReactNode;
}) {
```

Then update the schedule section (line 332-334):

```tsx
<SurfaceCard title="Jadwal Sidang Terkini" compact>
  {scheduleWidget ?? <ScheduleCardList items={data.scheduleItems} />}
</SurfaceCard>
```

- [ ] **Step 2: Update `page.tsx` to pass the widget**

```tsx
import { JadwalSidangWidget } from "@/components/jadwal-sidang-widget";
import { HomeScreen } from "@/components/public-pages";
import { getHomepage } from "@/lib/cms-client";
import { mapHomeScreenData } from "@/lib/cms-mappers";

export default async function HomePage() {
  const homepage = await getHomepage();
  const homeData = mapHomeScreenData(homepage);

  return <HomeScreen data={homeData} scheduleWidget={<JadwalSidangWidget />} />;
}
```

- [ ] **Step 3: Verify**

```bash
cd frontend && bunx tsc --noEmit && bun run test
```
Expected: 0 errors, 16 tests pass

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/\(public\)/page.tsx frontend/src/components/public-pages.tsx
git commit -m "feat: inject JadwalSidangWidget into homepage"
```

---

## Progress

- [ ] Task 1: Create `JadwalSidangWidget` client component
- [ ] Task 2: Add CSS for widget
- [ ] Task 3: Replace homepage section with widget

---

## Verification

After all tasks:
1. Homepage "Jadwal Sidang Terkini" shows date filter input
2. Default date is today (2026-04-08)
3. All today's schedules shown (not just 5)
4. "X jadwal sidang" count visible
5. Pagination visible when multiple pages
6. Changing date filter reloads results
7. `bun run test` — 16 tests pass

---

## Out of Scope

- `/jadwal-sidang` page (separate, already has its own pagination)
- Homepage sidebar items (5-item limit stays for other sidebar widgets)
- Backend changes (API already supports date filter + pagination)