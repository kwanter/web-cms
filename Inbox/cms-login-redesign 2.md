# CMS Login Page Redesign - 2026-04-06

## Changes Made

### New Login UI

**Location:** `frontend/src/app/cms/login/page.tsx`

**Features:**
- Migrated to shadcn/ui components (Button, Input, Label)
- Password visibility toggle (Eye/EyeOff icons)
- Loading spinner in button during submission
- Court emblem image at top
- Institution branding with serif font
- Better error handling with AlertCircle icons
- Inline field validation errors
- "Kembali ke Beranda" link to public homepage

### Files Changed

1. `frontend/src/app/cms/login/page.tsx` - Complete redesign
2. `frontend/src/app/cms/login/login.module.css` - Deleted (no longer needed)
3. `frontend/src/lib/cms-admin-client.ts` - Added 419 status code filtering

### Design

```
┌─────────────────────────────────┐
│       [Court Emblem Logo]       │
│                                 │
│    Sistem Manajemen Konten      │
│    Pengadilan Negeri            │
│    Tanah Grogot                 │
│                                 │
│  ┌─────────────────────────┐    │
│  │  NIP field              │    │
│  │  Password field + toggle│    │
│  │  [Masuk button]         │    │
│  └─────────────────────────┘    │
│                                 │
│    [ ← Kembali ke Beranda ]     │
└─────────────────────────────────┘
```

### Assets Used

- Court emblem: `/assets/pn-tanah-grogot-logo.png`
- Icons: lucide-react (Eye, EyeOff, Loader2, AlertCircle, ArrowLeft)

## Out of Scope

- Backend auth logic changes
- "Remember me" feature
- Multi-factor authentication

## Status

✅ Complete - All tests passing, lint clean

## Tags

#cms #login #ui-redesign #shadcn-ui #accessibility #web-cms