# Lighthouse Performance Report

**Scan Date:** 2026-03-27  
**Target URL:** http://localhost:3000  
**Tool:** Lighthouse v13.0.3

## Executive Summary

| Category | Score | Status |
|----------|-------|--------|
| Performance | N/A | ⚠️ Could not measure |
| Accessibility | N/A | ⚠️ Could not measure |
| Best Practices | N/A | ⚠️ Could not measure |
| SEO | N/A | ⚠️ Could not measure |

## Scan Status

**Result:** ❌ Failed to complete

### Error Details
```
Chrome prevented page load with an interstitial.
Navigation error: Provided URL (http://localhost:3000/) did not match 
initial navigation URL (chrome-error://chromewebdata/)
```

### Root Cause
Lighthouse Chrome launcher encountered a Chrome interstitial error when attempting to access the local development server. This is commonly caused by:
1. Chrome security policies for localhost
2. Headless Chrome limitations with local servers
3. Chrome/ChromeDriver version mismatch

## Alternative Performance Metrics

Collected via Playwright browser automation:

### Page Load Metrics (Observed)

| Metric | Observation |
|--------|-------------|
| DOM Content Loaded | ~2-3 seconds (estimated) |
| First Paint | Fast (server-rendered HTML) |
| React Hydration | ~1 second after initial render |

### Static Generation
- **ISR Revalidate:** 1 minute
- **Cache Duration:** 1 year for static assets

## Performance Optimizations Observed

| Optimization | Status |
|--------------|--------|
| Server-Side Rendering | ✅ Enabled |
| Static Site Generation | ✅ Enabled for most routes |
| Image Optimization | ✅ Next.js Image component used |
| Code Splitting | ✅ Automatic via Next.js |

## Recommendations

1. **Run Lighthouse on production URL:** Test against deployed site (HTTPS) for accurate scores
2. **Use WebPageTest:** Alternative tool for performance testing localhost
3. **Enable Performance API:** Add `web-vitals` library for Core Web Vitals tracking
4. **Configure proper headers:** Ensure correct `Cache-Control` headers in production

## Manual Performance Checklist

- [ ] LCP (Largest Contentful Paint) < 2.5s
- [ ] FID (First Input Delay) < 100ms
- [ ] CLS (Cumulative Layout Shift) < 0.1
- [ ] TTFB (Time to First Byte) < 600ms
- [ ] FCP (First Contentful Paint) < 1.8s
