# Runtime Error Analysis

**Scan Date:** 2026-03-27  
**Tool:** Playwright Browser Automation  
**Method:** Console log collection across multiple routes

## Summary

| Metric | Value |
|--------|-------|
| Routes Tested | 4 |
| Console Errors | 2 |
| Console Warnings | 2 |
| **Status** | ⚠️ Minor Issues |

## Console Errors Found

### 1. favicon.ico 404 Error
```
[ERROR] Failed to load resource: the server responded with a status of 404 (Not Found)
@ http://localhost:3000/favicon.ico:0
```

**Severity:** Low  
**Impact:** None (browser falls back to default)  
**Fix:** Add `favicon.ico` to `/frontend/public/` directory

### 2. API Visitors Endpoint 502 Error
```
[ERROR] Failed to load resource: the server responded with a status of 502 (Bad Gateway)
@ http://localhost:3000/api/visitors:0
```

**Severity:** Medium  
**Impact:** Visitor statistics not displayed  
**Affected Routes:** All pages (footer component)  
**Fix:** 
- Backend API not running on port 8000
- Start Laravel backend: `cd backend && php artisan serve`
- Or configure fallback for API failures

## Console Warnings Found

### 1. Image Aspect Ratio Warning
```
[WARNING] Image with src "http://localhost:3000/assets/pn-tanah-grogot-logo.png" 
has either width or height modified, but not the other. 
If you use CSS to change the size of your image, also include the 
styles 'width: "auto"' or 'height: "auto"' to maintain the aspect ratio.
```

**Severity:** Low  
**Impact:** Potential layout shift  
**Fix:** Add explicit width/height or use `object-fit: contain`

### 2. LCP Image Loading Warning
```
[WARNING] Image with src "/assets/hero-cleaner.jpg" was detected as the 
Largest Contentful Paint (LCP). Please add the `loading="eager"` 
property if this image is above the fold.
```

**Severity:** Medium  
**Impact:** Delayed LCP affecting performance score  
**Fix:** Add `priority` or `loading="eager"` prop to hero image

## Routes Tested

| Route | Status | Errors |
|-------|--------|--------|
| `/` (Home) | ✅ Loads | 2 errors, 2 warnings |
| `/berita` | ✅ Loads | 2 errors, 2 warnings |
| `/hubungi-kami` | ✅ Loads | 2 errors, 2 warnings |
| `/pengumuman` | ✅ Loads | 2 errors (assumed) |

## JavaScript Errors

No JavaScript runtime errors detected. All React components mount and hydrate successfully.

## React DevTools Warning

```
[INFO] Download the React DevTools for a better development experience
```

This is expected in development mode.

## Hot Module Replacement (HMR)

```
[LOG] [HMR] connected
[LOG] [Fast Refresh] rebuilding
[LOG] [Fast Refresh] done in 373ms
```

HMR is working correctly in development.

## Recommendations

1. **Add favicon.ico** - Prevents 404 noise in logs
2. **Fix LCP image** - Add `priority` prop to hero image for better performance
3. **Handle API failures gracefully** - Add error boundary or fallback for visitor stats
4. **Fix image aspect ratio** - Update logo image styling
5. **Start backend** - For full functionality, ensure Laravel backend is running
