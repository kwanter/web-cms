# Sidebar Rearrangement Plan

## Date: 2026-04-04
## Task: Rearrange homepage sidebar widgets

## Current Layout

In `frontend/src/components/public-pages.tsx`, the `HomeScreen` component has:

### Sidebar Column (lines 257-266)
1. `SurfaceCard` with `SidebarInfoSlider` (rotating slides from CMS)
2. `SidebarStack title="RSS MA & Badilum"`
3. `SidebarStack title="Jadwal Sidang Terkini"`
4. `SurfaceCard title="Inovasi & Program"` with `InnovationBannerSlider`

### Content Column
1. `SurfaceCard title="Topik Terkini"` with `HomeTabs`
2. `SurfaceCard title="Statistik Perkara"` with `StatGrid` + `CaseStatisticsChart`
3. `SurfaceCard title="Galeri Foto/Video"` with `MediaGrid`

---

## Requested Changes

### Change 1: Extract "Pengumuman Terkini" as Static Widget
> "move sidebar pengumuman terkini to under sidebar rss ma and badilum"

**Clarification**: "Pengumuman Terkini" content comes from `SidebarInfoSlider` (rotating CMS slides). Extract it as a separate, always-visible widget.

**Action**: Add new `SidebarStack title="Pengumuman Terkini"` widget in sidebar after "RSS MA & Badilum".

**Note**: Need to determine if "Pengumuman Terkini" data:
- Is a separate field in `HomeScreenData`?
- Or should be extracted from `sidebarSlides` array?

### Change 2: Move Jadwal Sidang to Content Column
> "move sidebar widget jadwal sidang terkini to under topik terkini"

**Action**: Move `SidebarStack title="Jadwal Sidang Terkini"` from sidebar to content column, placing it directly under "Topik Terkini" section.

---

## Proposed New Layout

### Content Column
1. `SurfaceCard title="Topik Terkini"` with `HomeTabs`
2. `SidebarStack title="Jadwal Sidang Terkini"` (moved from sidebar)
3. `SurfaceCard title="Statistik Perkara"` with `StatGrid` + `CaseStatisticsChart`
4. `SurfaceCard title="Galeri Foto/Video"` with `MediaGrid`

### Sidebar Column (updated)
1. `SurfaceCard` with `SidebarInfoSlider` (rotating)
2. `SidebarStack title="RSS MA & Badilum"`
3. `SidebarStack title="Pengumuman Terkini"` (NEW - extracted from slider)
4. `SurfaceCard title="Inovasi & Program"` with `InnovationBannerSlider`

---

## Implementation

**Files to modify**:
1. `frontend/src/components/public-pages.tsx` - Rearrange widgets
2. `frontend/src/lib/cms-mappers.ts` - Extract Pengumuman from sidebarSlides
3. `frontend/src/lib/cms-types.ts` - Add `pengumumanItems` to HomeScreenData

### Step 1: Update Types
**File**: `frontend/src/lib/cms-types.ts`
```ts
export type HomeScreenData = {
  // ... existing fields ...
  pengumumanItems: ListItem[];  // NEW: extracted from sidebarSlides
};
```

### Step 2: Update Mappers
**File**: `frontend/src/lib/cms-mappers.ts`
```ts
// Extract "Pengumuman Terkini" from sidebarSlides
const pengumumanSlide = sidebarSlides.find(
  (slide) => slide.title.toLowerCase().includes("pengumuman")
);
```

### Step 3: Rearrange Components
**File**: `frontend/src/components/public-pages.tsx`

```tsx
// Move Jadwal Sidang to content column
<div className="content-column">
  <SurfaceCard title="Topik Terkini">
    <HomeTabs tabs={data.latestTopicTabs} />
  </SurfaceCard>

  <SidebarStack title="Jadwal Sidang Terkini" items={data.scheduleItems} />

  {/* ... statistik, galeri ... */}
</div>

// Add Pengumuman in sidebar
<aside className="sidebar-column">
  <SurfaceCard compact>
    <SidebarInfoSlider items={data.sidebarSlides} />
  </SurfaceCard>
  <SidebarStack title="RSS MA & Badilum" items={data.rssItems} />
  <SidebarStack title="Pengumuman Terkini" items={data.pengumumanItems} />
  <SurfaceCard title="Inovasi & Program" compact>
    <InnovationBannerSlider items={data.innovationBanners} />
  </SurfaceCard>
</aside>
```

---

## Testing
- [ ] Visual verification that "Jadwal Sidang Terkini" appears under "Topik Terkini"
- [ ] Visual verification that "Pengumuman Terkini" appears in sidebar after "RSS MA & Badilum"
- [ ] Verify sidebar still displays correctly with other widgets
- [ ] Run `bun run lint` and `bun run test` to verify no regressions
