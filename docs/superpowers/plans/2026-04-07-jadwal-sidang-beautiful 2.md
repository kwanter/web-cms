# Jadwal Sidang Redesign — Beautiful Schedule Cards

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan.

**Goal:** Redesign the court schedule card UI on the homepage and `/jadwal-sidang` page to be visually stunning, matching the warm Indonesian court aesthetic (deep maroon, warm beige, gold accents, soft shadows, large border-radius).

**Architecture:** Replace the generic white-bordered schedule cards with richly styled cards that feel like official court documents — warm backgrounds, accent borders, shadow depth, and proper typographic hierarchy. Two pages need redesign: homepage sidebar (compact) and full schedule page.

**Tech Stack:** Next.js + React 19, pure CSS (no framework), CSS custom properties for theming

---

## Current Problem

The `ScheduleCard` component (lines 200-217 in `public-pages.tsx`) uses generic styling:
- White background + gray border → doesn't match the warm beige court theme
- Basic labels ("Nomor Perkara", "Agenda") → too corporate, not elegant
- No court-themed visual identity → looks like generic Bootstrap card
- Missing: shadow depth, warm color accents, proper rounded corners

**Screenshot analysis:** The screenshot shows flat black text on a light beige background — no card styling at all. The current implementation is marginally better (white card with gray border) but still fails to match the court's aesthetic.

---

## Design Direction

**Visual Identity:** Official court document feel — warm, dignified, professional
- **Card background:** `var(--surface-strong, #fffaf5)` (warm off-white)
- **Left accent bar:** `var(--brand-main, #8d1f16)` (court red) — 4px solid border-left
- **Border:** `var(--line, rgba(115, 74, 45, 0.12))` (warm border)
- **Border radius:** `var(--radius-lg, 24px)` (consistent with existing design)
- **Shadow:** `var(--shadow-soft, 0 16px 34px rgba(78, 30, 16, 0.08))`
- **Labels:** Small uppercase with gold accent (`var(--brand-gold, #d67610)`)
- **Date:** Bold with gold color
- **Courtroom:** Subtle muted text
- **Hover:** Subtle lift effect (translate + shadow)
- **Empty state:** Elegant centered message with icon

---

## File Structure

- **`frontend/src/components/public-pages.tsx`** — Replace `ScheduleCard` and `ScheduleCardList` components with redesigned versions
- **`frontend/src/app/globals.css`** — Replace `.schedule-card` CSS with full court-themed styling

---

## Tasks

### Task 1: Redesign `ScheduleCard` Component

**Files:**
- Modify: `frontend/src/components/public-pages.tsx:200-236`

- [ ] **Step 1: Replace `formatDateId` function with richer version**

Update `formatDateId` to include a small calendar icon (inline SVG or Unicode) and day-of-week:

```tsx
function formatDateId(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr + "T00:00:00");
  const dayName = d.toLocaleDateString("id-ID", { weekday: "short" });
  const dateFormatted = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${dayName}, ${dateFormatted}`;
}
```

- [ ] **Step 2: Replace `ScheduleCard` with court-themed version**

```tsx
function ScheduleCard({ item, compact = false }: { item: SippScheduleItem; compact?: boolean }) {
  return (
    <article className={`schedule-card${compact ? " schedule-card--compact" : ""}`}>
      <div className="schedule-card__accent" />
      <div className="schedule-card__body">
        <div className="schedule-card__row">
          <div className="schedule-card__case">
            <span className="schedule-card__label">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                <circle cx="5" cy="5" r="4" fill="var(--brand-gold)" />
              </svg>
              Nomor Perkara
            </span>
            <strong className="schedule-card__case-number">{item.case_number}</strong>
          </div>
          <div className="schedule-card__agenda-col">
            <span className="schedule-card__label">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                <rect x="1" y="2" width="8" height="7" rx="1" stroke="var(--brand-gold)" strokeWidth="1.2" fill="none" />
                <line x1="3" y1="1" x2="3" y2="4" stroke="var(--brand-gold)" strokeWidth="1.2" />
                <line x1="7" y1="1" x2="7" y2="4" stroke="var(--brand-gold)" strokeWidth="1.2" />
              </svg>
              Agenda
            </span>
            <p className="schedule-card__agenda">{item.agenda}</p>
          </div>
          <div className="schedule-card__meta">
            <span className="schedule-card__date">{formatDateId(item.hearing_date)}</span>
            {item.courtroom && (
              <span className="schedule-card__room">
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                  <path d="M5 1 L9 4 L9 8 L5 9 L1 8 L1 4 Z" stroke="var(--muted)" strokeWidth="1" fill="none" />
                </svg>
                {item.courtroom}
              </span>
            )}
          </div>
        </div>
        {item.hearing_time && !compact && (
          <div className="schedule-card__time">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <circle cx="6" cy="6" r="5" stroke="var(--brand-gold)" strokeWidth="1" fill="none" />
              <path d="M6 3.5 L6 6 L4 7.5" stroke="var(--brand-gold)" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            Pukul {item.hearing_time}
          </div>
        )}
      </div>
    </article>
  );
}
```

- [ ] **Step 3: Replace `ScheduleCardList` with elegant version**

```tsx
function ScheduleCardList({ items }: { items: SippScheduleItem[] }) {
  if (items.length === 0) {
    return (
      <div className="schedule-empty">
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <rect x="8" y="10" width="24" height="20" rx="3" stroke="var(--muted)" strokeWidth="1.5" fill="none" />
          <line x1="13" y1="7" x2="13" y2="13" stroke="var(--muted)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="27" y1="7" x2="27" y2="13" stroke="var(--muted)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="8" y1="16" x2="32" y2="16" stroke="var(--muted)" strokeWidth="1" />
          <circle cx="20" cy="23" r="3" stroke="var(--muted)" strokeWidth="1" fill="none" />
          <path d="M18 28 L22 28" stroke="var(--muted)" strokeWidth="1" strokeLinecap="round" />
        </svg>
        <p>Belum ada jadwal sidang tersinkronkan</p>
        <span>Sinkronisasi data dari SIPP terlebih dahulu</span>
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

- [ ] **Step 4: Add a homepage compact variant for the sidebar**

Homepage uses 5 items in the sidebar — these should be compact cards. Add a `compact` prop usage. The homepage already uses `compact` via `SurfaceCard compact`, but we also want the inner cards to be compact:

In `HomeScreen`, change:
```tsx
<ScheduleCardList items={data.scheduleItems} />
```
to:
```tsx
<ScheduleCardList items={data.scheduleItems} />
```

The compact styling will come from CSS (`.schedule-card--compact` shrinks padding and font sizes).

- [ ] **Step 5: Commit**

```bash
cd frontend
git add src/components/public-pages.tsx
git commit -m "refactor: redesign ScheduleCard with court-themed styling"
```

---

### Task 2: Rewrite CSS for Beautiful Schedule Cards

**Files:**
- Modify: `frontend/src/app/globals.css:998-1090`

- [ ] **Step 1: Replace `.schedule-list` and `.schedule-card` CSS**

```css
/* Schedule List */
.schedule-list {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

/* Schedule Card */
.schedule-card {
  position: relative;
  display: flex;
  flex-direction: row;
  background: var(--surface-strong, #fffaf5);
  border: 1px solid var(--line, rgba(115, 74, 45, 0.12));
  border-radius: var(--radius-lg, 24px);
  overflow: hidden;
  box-shadow: var(--shadow-soft, 0 16px 34px rgba(78, 30, 16, 0.08));
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.schedule-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-strong, 0 22px 44px rgba(37, 8, 5, 0.16));
}

/* Left accent bar — court red */
.schedule-card__accent {
  width: 5px;
  flex-shrink: 0;
  background: linear-gradient(180deg, var(--brand-bright, #bf3d1f) 0%, var(--brand-deep, #6b1111) 100%);
}

.schedule-card__body {
  flex: 1;
  padding: 1.125rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.schedule-card__row {
  display: grid;
  grid-template-columns: 1fr 2fr 1fr;
  gap: 1rem;
  align-items: start;
}

/* Labels */
.schedule-card__label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--brand-gold, #d67610);
  margin-bottom: 0.25rem;
}

/* Case number */
.schedule-card__case {
  display: flex;
  flex-direction: column;
}
.schedule-card__case-number {
  font-family: var(--font-display, serif);
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--display, #5a120e);
  line-height: 1.3;
  letter-spacing: 0.01em;
}

/* Agenda */
.schedule-card__agenda-col {
  display: flex;
  flex-direction: column;
}
.schedule-card__agenda {
  font-size: 0.875rem;
  color: var(--text, #362722);
  line-height: 1.4;
  margin: 0;
}

/* Meta (date + room) */
.schedule-card__meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.2rem;
}
.schedule-card__date {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--brand-main, #8d1f16);
  text-align: right;
  line-height: 1.3;
}
.schedule-card__room {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: var(--muted, #765947);
}

/* Time badge */
.schedule-card__time {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--accent-amber, #b97b15);
  background: rgba(215, 118, 16, 0.08);
  padding: 0.25rem 0.625rem;
  border-radius: 20px;
  align-self: flex-start;
}

/* Empty state */
.schedule-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 2rem;
  gap: 0.75rem;
  text-align: center;
}
.schedule-empty p {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text, #362722);
  margin: 0;
}
.schedule-empty span {
  font-size: 0.8125rem;
  color: var(--muted, #765947);
}

/* Compact variant (homepage sidebar) */
.schedule-card--compact {
  border-radius: var(--radius-md, 18px);
}
.schedule-card--compact .schedule-card__body {
  padding: 0.875rem 1rem;
}
.schedule-card--compact .schedule-card__row {
  grid-template-columns: 1fr 1.5fr 1fr;
  gap: 0.75rem;
}
.schedule-card--compact .schedule-card__case-number {
  font-size: 0.8125rem;
}
.schedule-card--compact .schedule-card__agenda {
  font-size: 0.8125rem;
}
.schedule-card--compact .schedule-card__date {
  font-size: 0.8125rem;
}
.schedule-card--compact .schedule-card__time {
  font-size: 0.6875rem;
}

/* Responsive — stack to single column on mobile */
@media (max-width: 640px) {
  .schedule-card__row {
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .schedule-card__meta {
    align-items: flex-start;
    grid-column: 1 / -1;
  }
  .schedule-card__date {
    text-align: left;
  }
  .schedule-card__agenda-col {
    grid-column: 1 / -1;
  }
}

@media (max-width: 400px) {
  .schedule-card__row {
    grid-template-columns: 1fr;
  }
  .schedule-card__case {
    border-bottom: 1px solid var(--line, rgba(115, 74, 45, 0.08));
    padding-bottom: 0.5rem;
    margin-bottom: 0.25rem;
  }
}
```

- [ ] **Step 2: Commit**

```bash
cd frontend
git add src/app/globals.css
git commit -m "style: full court-themed CSS for schedule cards"
```

---

### Task 3: Update Tests

**Files:**
- Modify: `frontend/src/components/public-pages.test.tsx:65`

- [ ] **Step 1: Add test for schedule card rendering**

Add to the existing `public-pages.test.tsx` test suite. The existing test for `HomeScreen` passes `scheduleItems` — verify the schedule cards render correctly:

```tsx
// After the existing test, add:
it("renders schedule cards with correct data", () => {
  render(
    <HomeScreen
      data={{
        heroTitle: "PN Tanah Grogot",
        heroTagline: "Portal Resmi",
        latestPosts: [],
        latestTopics: [],
        latestTopicTabs: [],
        applications: [],
        youtubeItems: [],
        scheduleItems: [
          {
            case_number: "12/Pdt.G/2026/PN.Tgt",
            agenda: "Mediasi",
            hearing_date: "2026-03-13",
            hearing_time: "09:00",
            courtroom: "Ruang Sidang 1",
            parties_summary: null,
          },
        ],
        achievementItems: [],
        pengumumanItems: [],
        surveyItems: [],
        caseStatisticsHighlights: [],
        caseStatisticsChart: [],
      }}
    />
  );
  // Should render the case number
  expect(screen.getByText("12/Pdt.G/2026/PN.Tgt")).toBeInTheDocument();
  // Should render the agenda
  expect(screen.getByText("Mediasi")).toBeInTheDocument();
  // Should render the date formatted in Indonesian
  expect(screen.getByText(/13 Maret 2026/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests**

```bash
cd frontend && npm run test
```
Expected: 16 tests pass (was 15, +1 new)

- [ ] **Step 3: Commit**

```bash
cd frontend
git add src/components/public-pages.test.tsx
git commit -m "test: add schedule card rendering test"
```

---

## Progress

- [ ] Task 1: Redesign `ScheduleCard` + `ScheduleCardList` components
- [ ] Task 2: Rewrite CSS for beautiful court-themed cards
- [ ] Task 3: Update tests

---

## Verification

After all tasks:
1. `npm run build` — no TypeScript errors, no build errors
2. `npm run test` — all tests pass
3. `npm run lint` — 0 errors, warnings only (existing)
4. Open homepage + `/jadwal-sidang` — cards should show warm beige surface, red left accent bar, gold labels, shadow on hover

---

## Out of Scope

- Backend changes (API already returning correct SIPP data)
- Adding pagination to homepage (5-item limit already exists)
- Changes to the SIPP admin sync page (separate concern)