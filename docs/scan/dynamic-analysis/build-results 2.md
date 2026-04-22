# Production Build Results

**Scan Date:** 2026-03-27  
**Build Tool:** Next.js 16.1.6 (Turbopack)

## Build Summary

| Metric | Value |
|--------|-------|
| **Build Time** | 3.8s (compile) + 367ms (static generation) |
| **Total Build Duration** | ~4.2s |
| **Build Status** | ✅ Success |
| **TypeScript Check** | ✅ Passed |
| **Static Pages Generated** | 20 |

## Build Output

### Output Directory
```
frontend/.next/
├── server/           # Server-side rendered chunks
├── static/           # Static assets
├── cache/            # Build cache
└── [various manifests]
```

### Build Size
| Directory | Size |
|-----------|------|
| `.next/` (total) | **74 MB** |

### Routes Generated

| Route | Type | Revalidate |
|-------|------|------------|
| `/` | Static | 1m |
| `/_not-found` | Static | 1m |
| `/api/visitors` | Dynamic | - |
| `/aplikasi` | Static | 1m |
| `/berita` | Static | 1m |
| `/berita/[slug]` | Dynamic | - |
| `/dashboard` | Static | 1m |
| `/galeri` | Static | 1m |
| `/halaman/[slug]` | Dynamic | - |
| `/hubungi-kami` | Static | 1m |
| `/jadwal-sidang` | Dynamic | - |
| `/lelang` | Static | 1m |
| `/maklumat-pelayanan` | Static | 1m |
| `/pencarian` | Dynamic | - |
| `/pengumuman` | Static | 1m |
| `/prestasi` | Static | 1m |
| `/preview/404` | Static | 1m |
| `/preview/pages/[id]` | Dynamic | - |
| `/preview/posts/[id]` | Dynamic | - |
| `/preview/sticky-menu` | Static | 1m |
| `/relaas` | Static | 1m |
| `/statistik-perkara` | Static | 1m |
| `/survei` | Static | 1m |

**Static Routes:** 18  
**Dynamic Routes:** 5

## Build Errors

None detected.

## Warnings

None during build process.

## Performance Analysis

| Aspect | Assessment |
|--------|------------|
| Build Speed | ✅ Fast (4.2s total) |
| Static Generation | ✅ Efficient (20 pages in 367ms) |
| Bundle Size | ⚠️ Large (74MB - includes server chunks) |

## Recommendations

1. **Optimize output size:** Consider `output: 'export'` for fully static deployment
2. **Enable compression:** Enable gzip/brotli compression in production
3. **Analyze bundles:** Run `npm run analyze` to identify large dependencies
