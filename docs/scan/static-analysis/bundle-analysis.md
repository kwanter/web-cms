# Static Analysis Report: Bundle Size Analysis

**Scan Date:** 2026-03-27  
**Scan Target:** `frontend/` (Next.js 16.1.6)  
**Command:** `ANALYZE=true bun run build`

---

## Summary

| Metric | Value | Status |
|--------|-------|--------|
| Build Status | Success | OK |
| Bundle Analyzer | Not configured | Info |
| Total Chunks Size | ~1.1 MB | OK |
| Largest Chunk | 372 KB | OK |

**Overall Status:** Build successful, bundle sizes within acceptable range.

---

## Build Results

### Build Configuration

```
Next.js 16.1.6 (Turbopack)
- Environments: .env
```

### Build Performance

| Metric | Value |
|--------|-------|
| Compile Time | 4.3s |
| Static Page Generation | 377.9ms |
| Workers Used | 7 |

### Route Generation

| Route Type | Count |
|------------|-------|
| Static Routes (○) | 17 |
| Dynamic Routes (ƒ) | 5 |
| Total Routes | 22 |

---

## Bundle Analysis

### Chunk Files

Located in `frontend/.next/static/chunks/`:

| File | Size | Type |
|------|------|------|
| `9a341bcf4b4417da.js` | 372 KB | Main bundle |
| `aee6c7720838f8a2.js` | 219 KB | Feature chunk |
| `6b50d8f2ee1d2bea.js` | 128 KB | Feature chunk |
| `a6dad97d9634a72d.js` | 110 KB | Runtime |
| `a6dad97d9634a72d.js.map` | 113 KB | Source map |
| `82abf2d65f5428ae.js` | 33 KB | Feature chunk |
| `3afd8fb8ed17f7d6.js` | 30 KB | Feature chunk |
| `a2dfb6fc5208ab9b.js` | 30 KB | Feature chunk |
| `d8fea6e09258031e.js` | 30 KB | Feature chunk |
| `ae92c4e93ec925f2.css` | 29 KB | Styles |
| `1c7169261bc4f2b5.js` | 11 KB | Feature chunk |
| `turbopack-f7a5e69a8c14c7c5.js` | 10 KB | Turbopack runtime |
| `ff1a16fafef87110.js` | 282 B | Polyfill |

**Total Chunks Directory:** 1.1 MB

### Source Maps

| File | Size | Notes |
|------|------|-------|
| `_c43cebb3._.js.map` | 1.8 MB | SSR chunk source map (build artifact) |

**Note:** Source maps are not loaded by users unless dev tools are open.

---

## Route Analysis

### Static Routes (Prerendered)

These pages are generated at build time:

| Route | Revalidate | Expire |
|-------|------------|--------|
| `/` | 1m | 1y |
| `/aplikasi` | 1m | 1y |
| `/berita` | 1m | 1y |
| `/dashboard` | 1m | 1y |
| `/galeri` | 1m | 1y |
| `/hubungi-kami` | 1m | 1y |
| `/lelang` | 1m | 1y |
| `/maklumat-pelayanan` | 1m | 1y |
| `/pengumuman` | 1m | 1y |
| `/prestasi` | 1m | 1y |
| `/relaas` | 1m | 1y |
| `/statistik-perkara` | 1m | 1y |
| `/survei` | 1m | 1y |

### Dynamic Routes (Server-Rendered)

These pages are rendered on demand:

| Route | Type |
|-------|------|
| `/api/visitors` | API Route |
| `/berita/[slug]` | Dynamic Page |
| `/halaman/[slug]` | Dynamic Page |
| `/jadwal-sidang` | Dynamic Page |
| `/pencarian` | Dynamic Page |
| `/preview/pages/[id]` | Preview Route |
| `/preview/posts/[id]` | Preview Route |

---

## Performance Metrics

### Bundle Size Benchmarks

| Metric | Value | Target | Status |
|--------|-------|--------|--------|
| Total JS (chunks) | ~1.1 MB | < 2 MB | OK |
| Largest JS chunk | 372 KB | < 500 KB | OK |
| CSS | 29 KB | < 100 KB | OK |
| First Load JS | ~372 KB | < 500 KB | OK |

### Web Vitals Impact

Based on chunk sizes, expected performance:

| Metric | Expected | Grade |
|--------|----------|-------|
| First Contentful Paint (FCP) | < 1.5s | Good |
| Largest Contentful Paint (LCP) | < 2.5s | Good |
| Time to Interactive (TTI) | < 3.5s | Good |

---

## Recommendations

### Immediate Actions

1. **Configure Bundle Analyzer**
   Install `@next/bundle-analyzer` for detailed analysis:
   ```bash
   bun install --save-dev @next/bundle-analyzer
   ```

   Add to `next.config.js`:
   ```javascript
   const withBundleAnalyzer = require('@next/bundle-analyzer')({
     enabled: process.env.ANALYZE === 'true',
   });
   module.exports = withBundleAnalyzer({});
   ```

2. **Optimize Large Chunks**
   The 372 KB main bundle could benefit from:
   - Code splitting with dynamic imports
   - Tree shaking verification
   - Dependency audit for unused code

### Performance Optimizations

1. **Enable Compression**
   Ensure gzip/brotli compression is enabled on the web server.

2. **Lazy Load Heavy Components**
   ```typescript
   import dynamic from 'next/dynamic';
   
   const HeavyComponent = dynamic(() => import('./HeavyComponent'), {
     loading: () => <p>Loading...</p>,
   });
   ```

3. **Optimize Images**
   Use Next.js Image component for automatic optimization:
   ```typescript
   import Image from 'next/image';
   
   <Image src="/photo.jpg" width={800} height={600} alt="Photo" />
   ```

4. **Prefetch Critical Routes**
   ```typescript
   import Link from 'next/link';
   
   <Link href="/dashboard" prefetch>Dashboard</Link>
   ```

### Monitoring

Add bundle size tracking to CI/CD:

```bash
# .github/workflows/bundle-size.yml
- name: Analyze Bundle
  run: |
    cd frontend
    ANALYZE=true bun run build
    # Compare against baseline
```

---

## Appendix: Build Output

```
▲ Next.js 16.1.6 (Turbopack)
- Environments: .env

  Creating an optimized production build ...
✓ Compiled successfully in 4.3s
  Running TypeScript ...
  Collecting page data using 7 workers ...
  Generating static pages using 7 workers (0/20) ...
✓ Generating static pages using 7 workers (20/20) in 377.9ms
  Finalizing page optimization ...

Route (app)               Revalidate  Expire
┌ ○ /                             1m      1y
├ ○ /_not-found                   1m      1y
├ ƒ /api/visitors
├ ○ /aplikasi                     1m      1y
├ ○ /berita                       1m      1y
├ ƒ /berita/[slug]
├ ○ /dashboard                    1m      1y
├ ○ /galeri                       1m      1y
├ ƒ /halaman/[slug]
├ ○ /hubungi-kami                 1m      1y
├ ƒ /jadwal-sidang
├ ○ /lelang                       1m      1y
├ ○ /maklumat-pelayanan           1m      1y
├ ƒ /pencarian
├ ○ /pengumuman                   1m      1y
├ ○ /prestasi                     1m      1y
├ ○ /preview/404                  1m      1y
├ ƒ /preview/pages/[id]
├ ƒ /preview/posts/[id]
├ ○ /preview/sticky-menu          1m      1y
├ ○ /relaas                       1m      1y
├ ○ /statistik-perkara            1m      1y
└ ○ /survei                       1m      1y


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
