# Plan: Homepage Hero + Apps Full Width

## Objective

1. Put hero banner at TOP, then Aplikasi Publik below
2. Make BOTH sections full width (edge-to-edge)

## Layout Order (new)

1. Hero Banner (full bleed)
2. Aplikasi Publik carousel (full bleed)

## Files to Modify

1. `src/components/public-pages.tsx` — reorder sections
2. `src/app/globals.css` — full-bleed styles

## Steps

### Step 1: Reorder sections in public-pages.tsx

Move hero banner BEFORE home-apps-section.

### Step 2: Add full-bleed wrapper for hero

```css
.home-hero-wrapper {
  width: 100%;
}

.home-hero-banner {
  position: relative;
  width: 100%;
  aspect-ratio: 21/9;
}
```

### Step 3: Restore full-width wrapper for apps section

Remove `shell-inner` wrapper, use `home-apps-section-wrapper`.

## Verification

1. Build: `npm run build`
2. Browser: homepage shows hero → apps in correct order
3. Both sections edge-to-edge full width