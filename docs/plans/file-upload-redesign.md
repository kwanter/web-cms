# Plan: File Upload Page Redesign

## Objective

Redesign `/cms/dashboard/files/new` to match the rest of the CMS UI — shadcn/ui components, consistent spacing/typography, and a modern drag-and-drop upload experience.

## Current State

- Page: `frontend/src/app/cms/dashboard/files/new/page.tsx`
- Uses raw CSS classes (`.upload-page`, `.upload-zone`, `.upload-list`) with no corresponding styles in globals.css → plain browser defaults
- No shadcn/ui components used
- Drag-and-drop logic exists but UI is barebones (emoji icons, basic text)

## Design Direction

Follow the shadcn/ui + Tailwind v4 pattern used across the rest of the CMS. Key improvements:

1. **Dropzone** — Full-width dashed-border zone, lucide-react icon (Upload Cloud), animated hover/drag states
2. **File list** — Cards with icon, name, size, progress bar, status badge, remove button
3. **Header** — Consistent with other CMS pages (breadcrumb, title, back button)
4. **Actions** — shadcn Button components, loading states, success/error feedback
5. **Responsive** — Works on mobile with stacked layout

## Affected Files

- `frontend/src/app/cms/dashboard/files/new/page.tsx` — rewrite with shadcn components
- `frontend/src/app/cms/dashboard/files/new/page.module.css` (new) — any custom styles needed
- `frontend/src/components/cms/file-upload-dropzone.tsx` (new) — extract dropzone as reusable component

## Steps

1. **Create `file-upload-dropzone.tsx`** — extracted dropzone component with:
   - Lucide `UploadCloud` icon
   - Border animation on drag (ring/dashed Tailwind)
   - Click-to-browse fallback
   - Accepts file input change handler

2. **Rewrite `files/new/page.tsx`** — replace plain CSS with:
   - shadcn `Card` for the upload zone wrapper
   - shadcn `Button` for actions
   - Tailwind classes for layout (flex, gap, space-y)
   - Progress bars with Tailwind `w-*` and animated stripes
   - Type icons via lucide-react (`Image`, `Video`, `FileText`, `File`)
   - Status badges with conditional styling

3. **Add `page.module.css`** if Tailwind alone isn't enough for animations

## Constraints

- Keep all existing upload logic (drag/drop, file selection, API call via `uploadMediaFile`)
- Keep Indonesian labels as-is
- Maintain current form state management (files array with progress tracking)
- Mobile-friendly (single column on small screens)

## Out of Scope

- Backend changes to upload API
- Multi-file parallel upload (current sequential is fine)
- Thumbnail preview before upload

## Verification

1. Navigate to `/cms/dashboard/files/new` — dropzone renders
2. Drag a file onto the zone — visual feedback
3. Click to browse — file picker opens
4. Upload a file — progress bar animates, success state shown
5. On mobile viewport — layout stacks correctly