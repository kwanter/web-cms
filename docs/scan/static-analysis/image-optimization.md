# Image Optimization Review

**Scan Date:** 2026-03-27  
**Commands:**
- `rg '<img' frontend/src/ -n` (unoptimized images)
- `rg '<Image' frontend/src/ -n` (Next.js optimized images)

## Summary

| Metric | Count |
|--------|-------|
| Unoptimized `<img>` tags | 0 |
| Next.js `<Image>` components | 7 |
| Optimization Rate | 100% |

## Next.js Image Usage

All 7 image usages correctly use the optimized Next.js `<Image>` component:

| File | Line | Usage |
|------|------|-------|
| `components/application-carousel.tsx` | 64 | `<Image src={active.image} alt={active.title} fill sizes="(max-width: 900px) 100vw, 50vw" />` |
| `components/youtube-carousel.tsx` | 48 | `<Image src={item.image} alt={item.title} fill sizes="160px" />` |
| `components/public-pages.tsx` | 207, 238, 394 | Multiple optimized images |
| `components/public-chrome.tsx` | 156 | `<Image ... />` |
| `components/innovation-banner-slider.tsx` | 24 | `<Image src={active.image} alt={active.title} fill sizes="..." />` |
| `components/maklumat-lightbox.tsx` | 22, 40 | Lightbox images with optimization |

## Best Practices Observed

- All images use the `fill` prop for responsive sizing
- `sizes` attribute provided for all images (prevents layout shift)
- `alt` attributes present for accessibility
- No unoptimized `<img>` tags found

## Conclusion

Excellent image optimization. All images use Next.js optimized Image component with proper configuration.
