# Jadwal Sidang Redesign — SIPP Schedule Cards

## Goal

Redesign the "Jadwal Sidang" section on the homepage and the `/jadwal-sidang` page to show SIPP schedule data in proper court-themed cards with date/case number filtering, replacing the generic `ListItem` rows.

---

## Current State

| Location | Component | Data | Issue |
|----------|-----------|-------|--------|
| Homepage sidebar | `SidebarStack` → `scheduleItems: ListItem[]` | `title=case_number`, `description=parties_summary`, `meta=date•time•courtroom` | Courtroom now fixed (was "[Detil]"), but generic list layout, no party data |
| `/jadwal-sidang` page | `ScheduleScreen` → `DataRows` | Same mapping | Generic `ListItem[]`, no schedule-specific card design |

## Screenshot Reference

**Homepage:** 5 cards in sidebar layout. Each card: case number (bold) | parties | date • time • courtroom. No filters.

**Full page:** Same card design + GET form with keyword + date filter at top.

---

## Design Decisions

- **Homepage:** 5 latest items, card-based, no filters (link to full page)
- **Full page:** keyword + date filter, full card list, responsive grid
- **Card layout:** 3 columns: case_number | parties | date • courtroom
- **Parties:** show `parties_summary` or fall back to `courtroom` if empty (no real party data yet)
- **Date format:** Indonesian ("7 April 2026") using `toLocaleDateString("id-ID")`

---

## Files to Change

| File | Change |
|------|--------|
| `frontend/src/lib/cms-types.ts` | Add `SippScheduleItem` type; update `ScheduleScreenData.items` from `ListItem[]` to `SippScheduleItem[]`; update `HomeScreenData.scheduleItems` |
| `frontend/src/lib/cms-mappers.ts` | Update `mapScheduleScreenData()` and `mapHomeScreen()` to return `SippScheduleItem[]` |
| `frontend/src/components/public-pages.tsx` | Replace `DataRows` with `ScheduleCardList` in `ScheduleScreen` |
| `frontend/src/components/public-pages.tsx` | Replace `SidebarStack` usage of `scheduleItems` with `ScheduleCardSidebar` in `HomeScreen` |
| `frontend/src/app/(public)/jadwal-sidang/page.tsx` | Update to pass SIPP data to new card component |
| `frontend/src/app/(public)/page.tsx` | Pass SIPP items to new card component |

---

## Task 1: Add `SippScheduleItem` Type + Update Types

**File:** `frontend/src/lib/cms-types.ts`

- [ ] Add new type:

```typescript
export type SippScheduleItem = {
  case_number: string;
  agenda: string;
  hearing_date: string;
  hearing_time: string | null;
  courtroom: string | null;
  parties_summary: string | null;
};
```

- [ ] Update `ScheduleScreenData.items`: `ListItem[]` → `SippScheduleItem[]`
- [ ] Update `HomeScreenData.scheduleItems`: `ListItem[]` → `SippScheduleItem[]`
- [ ] Commit

---

## Task 2: Update Mappers

**File:** `frontend/src/lib/cms-mappers.ts`

- [ ] Update `mapScheduleScreenData()` to return `SippScheduleItem[]`:

```typescript
export function mapScheduleScreenData(
  schedules: ApiSippSchedule[],
  filters: { date?: string; keyword?: string },
): ScheduleScreenData {
  const date = filters.date ?? "";
  const keyword = filters.keyword ?? "";

  return {
    breadcrumb: "Beranda / Jadwal Sidang",
    title: "Pencarian jadwal sidang",
    description: "Data jadwal sidang terbaru yang disinkronkan dari SIPP PN Tanah Grogot.",
    date,
    keyword,
    hasFilters: date.trim().length > 0 || keyword.trim().length > 0,
    items: schedules.map((item): SippScheduleItem => ({
      case_number: item.case_number,
      agenda: item.agenda ?? "-",
      hearing_date: item.hearing_date,
      hearing_time: item.hearing_time ?? null,
      courtroom: item.courtroom ?? null,
      parties_summary: item.parties_summary ?? null,
    })),
  };
}
```

- [ ] Update `mapHomeScreen()` — change `scheduleItems` mapping to `SippScheduleItem[]`:

```typescript
scheduleItems: (homepage?.integrations?.sipp_items ?? []).map(
  (item: ApiSippSchedule): SippScheduleItem => ({
    case_number: item.case_number,
    agenda: item.agenda ?? "-",
    hearing_date: item.hearing_date,
    hearing_time: item.hearing_time ?? null,
    courtroom: item.courtroom ?? null,
    parties_summary: item.parties_summary ?? null,
  })
),
```

- [ ] Commit

---

## Task 3: Build `ScheduleCard` + `ScheduleCardList` Components

**File:** `frontend/src/components/public-pages.tsx`

Add these helper functions/components:

```typescript
function formatDateId(dateStr: string): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function ScheduleCard({ item }: { item: SippScheduleItem }) {
  return (
    <article className="schedule-card">
      <div className="schedule-card__case">
        <span className="schedule-card__case-label">Nomor Perkara</span>
        <strong className="schedule-card__case-number">{item.case_number}</strong>
      </div>
      <div className="schedule-card__parties">
        <span className="schedule-card__parties-label">Agenda</span>
        <p className="schedule-card__agenda">{item.agenda}</p>
      </div>
      <div className="schedule-card__meta">
        <span className="schedule-card__date">{formatDateId(item.hearing_date)}</span>
        {item.courtroom && (
          <span className="schedule-card__room">{item.courtroom}</span>
        )}
      </div>
    </article>
  );
}

function ScheduleCardList({ items }: { items: SippScheduleItem[] }) {
  if (items.length === 0) {
    return (
      <div className="schedule-empty">
        <p>Belum ada jadwal sidang tersinkronkan.</p>
      </div>
    );
  }
  return (
    <div className="schedule-list">
      {items.map((item, i) => (
        <ScheduleCard key={`${item.case_number}-${i}`} item={item} />
      ))}
    </div>
  );
}
```

Then update `ScheduleScreen` to use `<ScheduleCardList items={data.items} />` instead of `<DataRows items={data.items} />`.

---

## Task 4: Update Homepage `scheduleItems` Display

In `HomeScreen`, find:
```tsx
<SidebarStack title="Jadwal Sidang Terkini" items={data.scheduleItems} />
```

Replace with:
```tsx
<SurfaceCard title="Jadwal Sidang Terkini" compact>
  <ScheduleCardList items={data.scheduleItems} />
</SurfaceCard>
```

Note: `ScheduleCardList` renders schedule-specific cards. `SidebarStack` renders generic list items.

---

## Task 5: CSS Styles

**File:** `frontend/src/app/globals.css` (or existing schedule CSS)

Add these styles. Check what CSS class prefix/naming convention the project uses first.

```css
/* Schedule Card */
.schedule-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.schedule-card {
  display: grid;
  grid-template-columns: 1fr 2fr 1fr;
  gap: 1rem;
  padding: 1rem;
  background: white;
  border-radius: 0.5rem;
  border: 1px solid var(--border, #e5e7eb);
  align-items: start;
}

.schedule-card__case {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.schedule-card__case-label {
  font-size: 0.75rem;
  color: var(--muted-foreground, #6b7280);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.schedule-card__case-number {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--foreground, #111827);
}

.schedule-card__parties {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.schedule-card__parties-label {
  font-size: 0.75rem;
  color: var(--muted-foreground, #6b7280);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.schedule-card__agenda {
  font-size: 0.875rem;
  color: var(--foreground, #111827);
  margin: 0;
  line-height: 1.4;
}

.schedule-card__meta {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  text-align: right;
}
.schedule-card__date {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--foreground, #111827);
}
.schedule-card__room {
  font-size: 0.75rem;
  color: var(--muted-foreground, #6b7280);
}

.schedule-empty {
  padding: 2rem;
  text-align: center;
  color: var(--muted-foreground, #6b7280);
  font-size: 0.875rem;
}

/* Responsive */
@media (max-width: 640px) {
  .schedule-card {
    grid-template-columns: 1fr;
    gap: 0.5rem;
  }
  .schedule-card__meta {
    text-align: left;
  }
}
```

---

## Out of Scope

- Backend changes (API already returning correct SIPP data)
- Adding pagination to homepage (5-item limit already exists)
- Real party name fetching from SIPP detail pages (future work)