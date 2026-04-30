# Plan: Footer Layout Redesign

## Objective

1. Move "Layanan" to its own column beside "Jam Layanan" (desktop)
2. Redesign mobile/tablet layout for better UX

## Target Layouts

### Desktop (1024px+)
```
┌────────────────────────────────────────────────────────────────┐
│  Navigasi          │  Hubungi Kami        │  Jam Layanan     │
│  · Beranda         │  Alamat: Jl...       │  Senin-Kamis:    │
│  · Profil          │  Telepon: (0543)...   │  08:00-16:30    │
│  · Berita          │  Email: pn...         │  Istirahat:      │
│  · Galeri          │  ──────────────────  │  12:00-13:00    │
│  · Aph Terkait     │  · Profil Layanan     │                  │
│                    │  · Hubungi Kami       │  Statistik       │
│                    │  ──────────────────  │  Hari ini: 23    │
│                    │  Layanan:             │  Total: 12,345   │
│                    │  · e-Court            │                  │
│                    │  · SIPP               │                  │
│                    │  · Putusan            │                  │
│  ─────────────────────────────────────────────────────────────  │
│             © 2026 Pengadilan Negeri Tanah Grogot              │
└────────────────────────────────────────────────────────────────┘
```

### Tablet (640px-1023px)
2-column grid:
- **Col 1**: Navigasi (Aph links)
- **Col 2**: Hubungi Kami (contact + footerLinks + Layanan) + Jam Layanan stacked

### Mobile (375-639px)
Accordion with 3 sections:
1. **Navigasi** - Aph links
2. **Hubungi Kami** - Contact info + footerLinks
3. **Jam & Statistik** - Hours + statistics + Layanan links

## Files to Modify

1. **`src/components/public-chrome.tsx`** (lines ~340-520):
   - Desktop: Remove "Layanan" from navigasi column, create new col2
   - Mobile: Reorganize accordion sections

2. **`src/app/globals.css`** (lines ~3058-3217):
   - Tablet: Add 2-column grid for footer
   - Mobile: Reorganize accordion order

## Steps

### Step 1: Desktop JSX restructure
- Remove `<h3 style={{ marginTop: "1.25rem" }}>Layanan</h3>` block from Col1 (navigasi)
- Create new Col2 `<div>` with "Layanan" heading and `settings.footerLayananLinks`
- Keep Jam Layanan in Col3 with Statistik
- Rename "Kontak" → "Hubungi Kami" in Col2 (desktop Kontak column)
- Add `settings.footerLinks` under contact info in "Hubungi Kami" section

### Step 2: Rename Kontak → Hubungi Kami
- Desktop (line ~471): `<h3>Kontak</h3>` → `<h3>Hubungi Kami</h3>`
- Mobile accordion (line ~387): `<summary>Kontak</summary>` → `<summary>Hubungi Kami</summary>`
- Add `settings.footerLinks` list under the `<address>` block in both layouts

### Step 3: Tablet CSS
```css
@media (min-width: 640px) and (max-width: 1023px) {
  .footer-grid {
    grid-template-columns: 1fr 1fr;
  }
}
```

### Step 4: Mobile accordion redesign
- Current: Navigasi, Layanan, Kontak, Jam & Statistik
- New: Navigasi, Hubungi Kami (with footerLinks), Layanan, Jam & Statistik

### Step 5: Spacing polish
- Add gap between sections
- Ensure consistent vertical rhythm

## Notes
- `settings.footerLinks` already mapped in `cms-types.ts:97` and `cms-mappers.ts`
- Seeder has: `['Profil Layanan' => '/halaman/profil-layanan', 'Hubungi Kami' => '/hubungi-kami']`
- These are internal links (use `<Link>`) vs external links in Layanan/Aph (use `<a target="_blank">`)
- Test mobile accordion tap targets (min 44px height)
