# Frontend Directory Tree

**Generated**: 2026-03-27
**Project**: PN Tanah Grogot Web CMS (Next.js 16 + React 19)

## Structure (3 levels, excluding node_modules/.next)

```
frontend/
├── public/
│   └── assets/                   # Static images (hero, logos, quick links)
├── src/
│   ├── app/
│   │   ├── (public)/             # Route group (NOT a URL segment)
│   │   │   ├── page.tsx          # /
│   │   │   ├── berita/           # /berita, /berita/[slug]
│   │   │   ├── halaman/          # /halaman/[slug]
│   │   │   ├── galeri/           # /galeri
│   │   │   ├── hubungi-kami/     # /hubungi-kami
│   │   │   ├── aplikasi/         # /aplikasi
│   │   │   ├── pencarian/        # /pencarian
│   │   │   ├── maklumat-pelayanan/ # /maklumat-pelayanan
│   │   │   ├── statistik-perkara/ # /statistik-perkara
│   │   │   ├── survei/           # /survei
│   │   │   ├── pengumuman/       # /pengumuman
│   │   │   ├── prestasi/         # /prestasi
│   │   │   ├── relaas/           # /relaas
│   │   │   ├── lelang/           # /lelang
│   │   │   ├── jadwal-sidang/    # /jadwal-sidang
│   │   │   └── preview/          # /preview/posts/[id], /preview/pages/[id], etc.
│   │   ├── dashboard/
│   │   │   └── page.tsx          # /dashboard
│   │   ├── api/
│   │   │   └── visitors/route.ts # POST /api/visitors
│   │   ├── layout.tsx            # Root layout
│   │   ├── globals.css
│   │   └── not-found.tsx         # 404 page
│   ├── components/               # 14 component files + 2 test files
│   ├── lib/                      # cms-client.ts, cms-types.ts, cms-mappers.ts
│   └── data/                     # site-content.ts
├── .env / .env.example
├── .gitignore
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── vitest.setup.tsx
```

## Key Stats

| Metric | Value |
|--------|-------|
| Page Routes | 21 |
| Dynamic Routes | 4 (/berita/[slug], /halaman/[slug], /preview/posts/[id], /preview/pages/[id]) |
| API Routes | 1 (POST /api/visitors) |
| Components | 14 |
| Test Files | 3 |
| All Pages | Server Components (no 'use client') |
| Route Groups | (public), dashboard |
