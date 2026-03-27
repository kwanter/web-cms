# Next.js App Router Route Map

**Project**: Web CMS Frontend  
**Generated**: 2026-03-27  
**Router Type**: App Router (Next.js 15+)  
**Route Groups**: (public), dashboard, api

---

## Route Structure Overview

```
app/
├── (public)/              # Public route group (no URL prefix)
│   ├── page.tsx           # /
│   ├── berita/
│   │   ├── page.tsx       # /berita
│   │   └── [slug]/
│   │       └── page.tsx   # /berita/:slug
│   ├── halaman/[slug]/
│   │   └── page.tsx       # /halaman/:slug
│   └── ...
├── dashboard/
│   └── page.tsx           # /dashboard
├── api/
│   └── visitors/
│       └── route.ts       # /api/visitors (POST)
├── layout.tsx             # Root layout
└── not-found.tsx          # 404 page
```

---

## Public Routes `(public)`

| Route | File | Type | Description |
|-------|------|------|-------------|
| `/` | `app/(public)/page.tsx` | Static | Homepage |
| `/berita` | `app/(public)/berita/page.tsx` | Static | News list |
| `/berita/[slug]` | `app/(public)/berita/[slug]/page.tsx` | Dynamic | News detail |
| `/halaman/[slug]` | `app/(public)/halaman/[slug]/page.tsx` | Dynamic | Page detail |
| `/aplikasi` | `app/(public)/aplikasi/page.tsx` | Static | Applications |
| `/galeri` | `app/(public)/galeri/page.tsx` | Static | Gallery |
| `/jadwal-sidang` | `app/(public)/jadwal-sidang/page.tsx` | Static | Court schedule |
| `/lelang` | `app/(public)/lelang/page.tsx` | Static | Auction info |
| `/relaas` | `app/(public)/relaas/page.tsx` | Static | Relaas/announcements |
| `/prestasi` | `app/(public)/prestasi/page.tsx` | Static | Achievements |
| `/pengumuman` | `app/(public)/pengumuman/page.tsx` | Static | Announcements |
| `/hubungi-kami` | `app/(public)/hubungi-kami/page.tsx` | Static | Contact us |
| `/survei` | `app/(public)/survei/page.tsx` | Static | Survey |
| `/statistik-perkara` | `app/(public)/statistik-perkara/page.tsx` | Static | Case statistics |
| `/pencarian` | `app/(public)/pencarian/page.tsx` | Static | Search |
| `/maklumat-pelayanan` | `app/(public)/maklumat-pelayanan/page.tsx` | Static | Service charter |

### Preview Routes `(public)/preview`

| Route | File | Type | Description |
|-------|------|------|-------------|
| `/preview/posts/[id]` | `app/(public)/preview/posts/[id]/page.tsx` | Dynamic | Post preview |
| `/preview/pages/[id]` | `app/(public)/preview/pages/[id]/page.tsx` | Dynamic | Page preview |
| `/preview/sticky-menu` | `app/(public)/preview/sticky-menu/page.tsx` | Static | Sticky menu preview |
| `/preview/404` | `app/(public)/preview/404/page.tsx` | Static | 404 preview |

---

## Admin Routes

| Route | File | Type | Description |
|-------|------|------|-------------|
| `/dashboard` | `app/dashboard/page.tsx` | Static | Admin dashboard |

---

## API Routes

| Route | File | Methods | Description |
|-------|------|---------|-------------|
| `/api/visitors` | `app/api/visitors/route.ts` | POST | Visitor tracking proxy |

**Handler Details**:
```typescript
POST /api/visitors
- Accepts: { path: string, referer?: string }
- Returns: { status: "recorded" } | { error: string }
- Proxies to: trackVisitor() from @/lib/cms-client
```

---

## Layout Files

| File | Scope | Type |
|------|-------|------|
| `app/layout.tsx` | Root | Server Component |
| `app/(public)/layout.tsx` | Public group | Server Component |

## Special Files

| File | Purpose |
|------|---------|
| `app/not-found.tsx` | Global 404 page |

---

## Route Conventions

- **Static routes**: Direct folder with `page.tsx`
- **Dynamic routes**: Folder with `[param]/page.tsx`
- **Route groups**: `(group)` folders for organization without URL segment
- **API routes**: `route.ts` with HTTP method handlers

---

*Note: This map was generated from filesystem scan of `frontend/src/app/`.*
