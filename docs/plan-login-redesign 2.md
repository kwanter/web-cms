# Plan: CMS Login UI/UX Redesign

Date: 2026-04-06

## Objective

Redesign the CMS login page to be more accessible, intuitive, and visually polished. Improve user experience while maintaining security and functionality.

## Current State Analysis

**Current:** Plain HTML inputs with CSS module styling. Basic form with NIP + password fields, error display, loading text.

**Issues:**
- No password visibility toggle
- Minimal loading feedback (just text)
- No visual branding/identity
- Basic error display

**Good practices already in place:**
- Accessible attributes (aria-invalid, autoComplete, autoFocus)
- Form validation
- Error role="alert" for screen readers

## Affected Files

- `frontend/src/app/cms/login/page.tsx` — Login form component
- `frontend/src/app/cms/login/login.module.css` — Current styles (to be refactored)

## Steps

- [ ] 1. **Migrate to shadcn/ui components**
  - Replace plain `<input>` with shadcn `Input` component
  - Replace `<button>` with shadcn `Button` component

- [ ] 2. **Add password visibility toggle**
  - Eye/eye-off icon button (lucide-react)
  - Accessible: associate toggle with password input via aria-describedby

- [ ] 3. **Enhance loading state**
  - Spinner icon in button during submission
  - Clear loading text: "Memproses..."

- [ ] 4. **Improve visual branding**
  - Court emblem image at top
  - Institution name + "Sistem Manajemen Konten" subtitle
  - Subtle brand colors

- [ ] 5. **Improve error handling UI**
  - Inline field errors with warning icon
  - Alert box with X icon and dismiss capability

- [ ] 6. **Add helpful context**
  - "Kembali ke halaman utama" link
  - Hint text for NIP format

- [ ] 7. **Responsive polish**
  - Better mobile layout
  - Touch-friendly targets (min 44px)

## Design Direction

**Clean, professional, institutional feel:**
```
┌─────────────────────────────────┐
│         [Court Emblem]          │
│                                 │
│    Sistem Manajemen Konten      │
│    Pengadilan Negeri            │
│    Tanah Grogot                 │
│                                 │
│  ┌─────────────────────────┐    │
│  │  Form fields here       │    │
│  └─────────────────────────┘    │
│                                 │
│    [ ← Kembali ke Beranda ]     │
└─────────────────────────────────┘
```

## Decisions Confirmed

1. **Icon style:** Use existing `lucide-react` icons (already in project)
2. **Branding:** Court emblem image + institution name (from public site assets)
3. **Back link:** Link to public homepage `/`

## Out of Scope

- Backend auth logic changes
- Adding "remember me" feature
- Multi-step/factor authentication
- Adding new dependencies (use existing shadcn components)

## Progress

- [x] Step 1: Migrate to shadcn components
- [x] Step 2: Add password toggle
- [x] Step 3: Enhance loading state
- [x] Step 4: Improve visual branding
- [x] Step 5: Improve error handling
- [x] Step 6: Add helpful context
- [x] Step 7: Responsive polish