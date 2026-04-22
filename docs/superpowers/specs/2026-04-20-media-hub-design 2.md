# Full-Featured Media Hub Design

**Project:** PN Tanah Grogot Web CMS  
**Date:** 2026-04-20  
**Status:** Design Complete  
**Approach:** Option 3 - Full-Featured Media Hub

---

## Executive Summary

Transform the existing Media Files management system into a comprehensive media hub with advanced filtering, trash/restore, file details panel, bulk operations, quick actions, enhanced UX, advanced search, image editing, and batch operations. This creates a production-ready media library competitive with dedicated DAM (Digital Asset Management) systems.

---

## Current State Assessment

**✅ Already Built:**
- `/cms/dashboard/files` page with grid layout
- File upload with drag-drop and progress indicators
- Basic filtering by type (image, video, pdf, document)
- Search functionality
- Stats display
- Bulk delete and favorites
- File preview modal
- Metadata editing in preview

**❌ Missing Gaps:**
1. Trash/Restore UI (backend has it, no frontend)
2. Enhanced file management (usage info, add to collections, quick actions)
3. Advanced filtering (date range, size, uploader, collections)
4. Polish & UX improvements (thumbnails, details panel, bulk actions)

---

## Architecture Overview

### Navigation Structure

```
/cms/dashboard/files                    # Main media library (existing)
  ├── ?type=image|video|pdf|document   # Filter by type
  ├── ?search=query                     # Search files
  ├── ?favorites=true                   # Show only favorites
  ├── ?collection=id                    # Filter by collection
  └── ?date_from=&date_to=&size_min=&size_max=&uploader=&collections=  # Advanced filters

/cms/dashboard/files/trash              # Trash view (NEW)
  ├── ?search=query                     # Search in trash
  └── ?type=image|video|pdf|document   # Filter trash by type

/cms/dashboard/files/new                # Upload page (existing, enhanced with editor)

/cms/dashboard/files/[id]               # Single file details (NEW - optional, using panel instead)
```

### Component Hierarchy

```
FileGrid (enhanced)
├── FileHeader (stats display)
├── FileFilters (existing, with AdvancedFilters toggle)
├── BulkActionsBar (NEW - contextual, appears on selection)
├── AdvancedFiltersPanel (NEW - collapsible)
├── FileCard (enhanced with hover, badges, quick actions)
│   └── QuickActionsDropdown (NEW)
│   ├── FileDetailsPanel (NEW - slide-out)
│   │   ├── DetailsTab
│   │   ├── UsageTab
│   │   ├── CollectionsTab
│   │   └── HistoryTab
│   ├── FileRenameModal (NEW)
│   └── FileReplaceModal (NEW)
└── Pagination

TrashGrid (NEW)
├── TrashHeader (stats + empty trash button)
├── TrashCard (expiration warnings, restore button)
└── BulkActionsBar (restore + permanent delete)

UploadPage (enhanced)
├── UploadZone (existing)
├── UploadList (existing)
└── ImageEditorModal (NEW - pre-upload editing)

BatchOperations (NEW)
├── BatchRenameModal
└── BatchReplaceModal
```

---

## Feature Specifications

### 1. Trash & Restore System

**Components:**
- `TrashPage` - `/cms/dashboard/files/trash`
- `TrashHeader` - Stats display + "Empty Trash" button (admin_it only)
- `TrashGrid` - Modified FileGrid for trash view
- `TrashCard` - File card with expiration countdown, restore button

**Key Features:**
- 30-day auto-expiration with countdown
- Visual urgency indicators (red badges for files expiring within 7 days)
- Bulk restore and individual restore
- Empty trash (admin_it only) with confirmation
- Same filtering as main view (type, search)
- Stats: total in trash, expiring soon count

**Backend Endpoints:**
```php
GET    /api/v1/admin/media-files/trash           // List trashed files
POST   /api/v1/admin/media-files/{id}/restore     // Restore single
POST   /api/v1/admin/media-files/bulk-restore     // Restore multiple
POST   /api/v1/admin/media-files/empty-trash      // Delete all expired (admin_it)
```

**State Management:**
- Server component for initial load
- Optimistic updates for restore actions
- Router refresh on bulk operations

---

### 2. File Details Panel

**Component:** `FileDetailsPanel` - Right-side slide-out panel

**Tabs:**

**Details Tab:**
- File preview (image/video/pdf/document icon)
- File name, size, type, upload date, uploader
- Metadata editor (alt text, description)
- Action buttons: download, replace, delete
- Inline editing with save/cancel

**Usage Tab:**
- Shows where file is used across CMS
- Posts with links to edit pages
- Pages with links to edit pages
- Collections with links to collection view
- Empty state with "delete file" CTA when unused

**Collections Tab:**
- Multi-select to add/remove from collections
- Shows all collections with membership status
- Create new collection from this view

**History Tab:**
- Upload date and uploader
- Last modified date
- Replacement history (if file was replaced)

**API Endpoints:**
```php
GET /api/v1/admin/media-files/{id}/usage  // Get usage data
```

---

### 3. Bulk Actions System

**Component:** `BulkActionsBar` - Contextual action bar

**Main View Actions:**
- Add to collection (with modal to select/create collection)
- Remove from collection
- Toggle favorite/unfavorite
- Download as ZIP (selected files)
- Move to trash

**Trash View Actions:**
- Restore (per file and bulk)
- Permanent delete (admin_it only, with confirmation)

**Component:** `AddToCollectionModal`
- Choose existing collection or create new
- Shows file count per collection
- Adds selected files to chosen collection

**API Endpoints:**
```php
POST /api/v1/admin/media-files/bulk-favorite     // Toggle favorite
POST /api/v1/admin/media-files/bulk-trash         // Move to trash
POST /api/v1/admin/media-files/bulk-restore       // Restore from trash
POST /api/v1/admin/media-files/bulk-download      // Download as ZIP
POST /api/v1/admin/collections/{id}/media         // Add to collection
DELETE /api/v1/admin/collections/{id}/media      // Remove from collection
```

---

### 4. Quick Actions Menu

**Component:** `QuickActionsDropdown` - Per-file dropdown menu

**Menu Items:**
- View Details → opens FileDetailsPanel
- Toggle Favorite (shows "Add Favorite" or "Remove Favorite")
- Replace File → opens FileReplaceModal
- Rename → opens FileRenameModal
- Download → triggers browser download
- Delete (red text) → moves to trash with confirmation

**FileRenameModal:**
- Edit filename (extension preserved)
- Input validation
- Save/Cancel buttons

**FileReplaceModal:**
- Upload new file
- Preview current and new files
- "Keep metadata" checkbox (alt text, description)
- Warning: "All references will remain pointing to the same URL"
- Save/Cancel buttons

**API Endpoints:**
```php
PATCH /api/v1/admin/media-files/{id}           // Update metadata/rename
POST  /api/v1/admin/media-files/{id}/replace     // Replace file
GET   /api/v1/admin/media-files/{id}/download     // Download single file
```

---

### 5. Enhanced Grid & UX

**FileCard Enhancements:**

**Visual Improvements:**
- Better thumbnails with lazy loading
- File type badges (image, video, PDF, document)
- Collection membership badges (first 2 + overflow count)
- Favorite star badge (always visible, top-right)
- Hover scale effect (scale-[1.02])
- Selected state with ring-2 ring-primary

**HoverPreviewCard:**
- Appears on hover (with slight delay)
- Portal-rendered to avoid z-index issues
- Shows larger preview
- Displays file metadata
- Shows alt text if present

**QuickActionsDropdown:**
- Appears on hover (top-right of card)
- Three-dot menu button
- Persists on hover within menu

**Responsive Grid:**
```css
/* Mobile: 2 columns */
@media (max-width: 768px) {
  grid-template-columns: repeat(2, 1fr);
}

/* Tablet: 3 columns */
@media (min-width: 768px) {
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
}

/* Desktop: 4 columns */
@media (min-width: 1024px) {
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}
```

---

### 6. Advanced Search & Filters

**Component:** `AdvancedFilters` - Collapsible filter panel

**Filter Sections:**

**1. Date Range (Tanggal Unggah)**
- DateRangePicker component
- From/To calendar selection
- Shows formatted dates when selected

**2. Size Range (Ukuran Berkas)**
- SizeRangeSlider component
- Min/max inputs (in MB)
- Slider for visual adjustment
- Range: 0-100 MB

**3. Uploader Filter**
- Select dropdown with all uploaders
- Shows uploader names
- "All uploaders" default option

**4. Collection Filter**
- MultiSelect component
- Search within collections
- Checkbox selection
- Shows count of selected collections

**5. Other Filters**
- "Favorites only" checkbox
- Hides non-favorited files when checked

**Filter Count Badge:**
- Shows number of active filters
- Appears on filter button
- Updates in real-time

**Clear Filters Button:**
- Resets all filters to default
- Updates URL params

**Backend Enhancements:**
```php
// Enhanced index() method with new query parameters:
// ?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
// ?size_min=10&size_max=50 (in MB)
// ?uploader=123
// ?collections=1,2,3
// ?favorites=true
```

---

### 7. Image Editor Integration

**Library:** `react-image-crop` + HTML5 Canvas

**Component:** `ImageEditorModal`

**Three Tabs:**

**Crop Tab:**
- Aspect ratio presets: Free, 16:9, 4:3, 1:1, 9:16
- Visual crop region on image
- Drag corners to resize
- Maintain aspect ratio option

**Rotate Tab:**
- Rotate -90° / +90° buttons
- Flip horizontal / Flip vertical buttons
- Reset rotation button
- Live preview

**Adjust Tab:**
- Brightness slider (0-200%, default 100)
- Contrast slider (0-200%, default 100)
- Saturation slider (0-200%, default 100)
- Reset adjustments button
- Real-time preview using Canvas

**Integration Points:**
1. **Before Upload** - Upload page shows "Edit" button on each queued image
2. **Existing Files** - Quick actions menu has "Edit Image" option (for images only)

**Workflow:**
1. User selects file to edit
2. Modal opens with image loaded
3. User applies edits (crop, rotate, adjust)
4. Click "Save" - Canvas processes and produces edited File
5. Edited File replaces original in upload queue or updates existing file

**Technical Notes:**
- All processing client-side using HTML5 Canvas
- No server load for image operations
- Output as JPEG with 0.9 quality
- Preserves original file extension

---

### 8. Batch Operations

#### Batch Rename

**Component:** `BatchRenameModal`

**Two Modes:**

**1. Pattern Mode**
- Pattern input with variables:
  - `{name}` - Original filename without extension
  - `{counter}` - Sequential number (001, 002, etc.)
  - `{date}` - Current date (YYYY-MM-DD)
- Example: `{name}-{counter}-{date}` → `photo-001-2026-04-20.jpg`
- Live preview table showing all changes

**2. Find & Replace Mode**
- Find input (text to search)
- Replace input (replacement text)
- Case-sensitive matching
- Live preview table

**Preview Table:**
- Shows original name → new name
- Scrollable for many files
- Visual diff with arrow between columns

**API Endpoint:**
```php
POST /api/v1/admin/media-files/bulk-rename
// Body: { ids: [], mode: 'pattern'|'replace', pattern?: string, find?: string, replace?: string }
```

#### Batch Replace

**Component:** `BatchReplaceModal`

**Features:**
- List of all selected files
- Per-file upload input
- Shows current file preview (thumbnail + metadata)
- "Keep metadata" checkbox per file
- Global "Keep all metadata" toggle
- Progress bar showing files selected
- Apply All button (only enabled when all files have replacements)

**Workflow:**
1. Select multiple files in grid
2. Click "Batch Replace" in bulk actions
3. Modal opens with file list
4. Upload replacement files for each
5. Choose metadata preservation per file
6. Click "Apply All" to replace all at once

**API Endpoint:**
```php
POST /api/v1/admin/media-files/bulk-replace
// Body: multipart/form-data with files array and metadata array
```

---

## Data Flow

### Upload Flow with Editing

```
1. User drops files in upload zone
2. Files added to queue (show progress at 0%)
3. User clicks "Edit" button on an image
4. ImageEditorModal opens
5. User applies edits (crop, rotate, adjust)
6. User clicks "Save"
7. Edited file replaces original in queue
8. User clicks "Upload All"
9. Files uploaded with edited versions
```

### File Replacement Flow

```
1. User opens FileReplaceModal for existing file
2. Uploads new file
3. System shows current and new file preview
4. User chooses "Keep metadata" or not
5. User clicks "Replace"
6. Backend uploads new file
7. Backend updates file record (preserves or clears metadata)
8. Backend deletes old physical file
9. All references in CMS remain intact (same URL path)
```

### Bulk Add to Collection Flow

```
1. User selects multiple files
2. BulkActionsBar appears
3. User clicks "Add to Collection"
4. AddToCollectionModal opens
5. User chooses: "Existing Collection" or "New Collection"
6. For new: enters collection name
7. User clicks "Add"
8. Files added to collection via pivot table
9. Grid refreshes to show collection badges
```

---

## Backend Implementation Requirements

### New Endpoints

```php
// Trash Management
GET    /api/v1/admin/media-files/trash
POST   /api/v1/admin/media-files/{id}/restore
POST   /api/v1/admin/media-files/bulk-restore
POST   /api/v1/admin/media-files/empty-trash

// File Management
GET    /api/v1/admin/media-files/{id}/usage
PATCH  /api/v1/admin/media-files/{id}/rename
POST   /api/v1/admin/media-files/{id}/replace
GET    /api/v1/admin/media-files/{id}/download
POST   /api/v1/admin/media-files/bulk-download

// Bulk Operations
POST   /api/v1/admin/media-files/bulk-favorite
POST   /api/v1/admin/media-files/bulk-trash
POST   /api/v1/admin/media-files/bulk-rename
POST   /api/v1/admin/media-files/bulk-replace

// Collection Integration (already exists, verify)
POST   /api/v1/admin/collections/{id}/media
DELETE /api/v1/admin/collections/{id}/media

// Uploaders (new endpoint)
GET    /api/v1/admin/media-files/uploaders
```

### Model Enhancements

**MediaFile:**
- Add `usage` relationship method (posts, pages)
- Add scope `withUsage($relation)` for eager loading
- Add accessor for `is_used` attribute

**Policy Updates:**
- `MediaFilePolicy` - Add `emptyTrash()` ability for admin_it
- Ensure `restore()` and `bulkRestore()` authorized correctly

### Controller Enhancements

**MediaFileController:**
- `index()` - Add advanced filter parameters (date_from, date_to, size_min, size_max, uploader, collections, favorites)
- `usage()` - Return usage data (posts, pages, collections using file)
- `rename()` - Update original_name
- `replace()` - Upload new file, preserve or clear metadata, delete old
- `download()` - Stream file download
- `bulkDownload()` - Create ZIP, stream download
- `getTrash()` - Query with `onlyTrashed()`
- `emptyTrash()` - Delete expired files permanently
- Add `getUploaders()` - Return list of unique uploaders

---

## Frontend Implementation Requirements

### New Components

1. `FileDetailsPanel` - Slide-out panel with tabs
2. `TrashPage`, `TrashHeader`, `TrashGrid`, `TrashCard`
3. `BulkActionsBar` - Contextual action bar
4. `AddToCollectionModal` - Collection selector
5. `QuickActionsDropdown` - Per-file menu
6. `FileRenameModal`, `FileReplaceModal`
7. `AdvancedFilters` - Collapsible filter panel
8. `DateRangePicker`, `SizeRangeSlider`, `MultiSelect`
9. `ImageEditorModal` - Three-tab editor
10. `BatchRenameModal`, `BatchReplaceModal`
11. `HoverPreviewCard` - Enhanced hover preview
12. `FileTypeBadge` - Visual type indicator

### Enhanced Components

1. `FileCard` - Add badges, hover effects, quick actions
2. `FileGrid` - Integrate BulkActionsBar, AdvancedFilters
3. `UploadPage` - Add image editor integration
4. `FileHeader` - Add "Advanced Filters" toggle button

### API Client Functions

```typescript
// frontend/src/lib/cms-admin-client.ts

// Trash
getTrashedMediaFiles(params)
restoreMediaFile(id)
bulkRestoreMediaFiles(ids)
emptyTrash()

// File Management
getFileUsage(id): Promise<FileUsage>
renameMediaFile(id, data): Promise<AdminMediaFile>
replaceMediaFile(id, data): Promise<AdminMediaFile>
downloadMediaFile(id): Promise<Blob>
bulkDownloadMediaFiles(ids): Promise<Blob>

// Bulk Operations
bulkToggleFileFavorite(ids, isFavorite)
bulkTrashMediaFiles(ids)
bulkRenameMediaFiles(data): Promise<void>
bulkReplaceMediaFiles(formData): Promise<void>

// Uploaders
getUploaders(): Promise<Array<{ id: number; name: string }>>

// Collection Integration (verify existing)
addMediaToCollection(collectionId, fileIds)
removeMediaFromCollection(collectionId, fileIds)
```

### Type Definitions

```typescript
// frontend/src/lib/cms-admin-types.ts

export type FileUsage = {
  file: {
    id: number;
    filename: string;
  };
  usage: {
    posts: Array<{ id: number; title: string }>;
    pages: Array<{ id: number; title: string }>;
    collections: Array<{ id: number; name: string }>;
  };
};

export type TrashStats = {
  trash_count: number;
  expiring_soon: number; // Files expiring within 7 days
};

export type Uploader = {
  id: number;
  name: string;
};
```

---

## CSS/Styling

### New Styles Required

```css
/* File Card Enhancements */
.file-card {
  @apply relative transition-all duration-200;
}

.file-card:hover {
  @apply shadow-md scale-[1.02];
}

.file-card--selected {
  @apply ring-2 ring-primary;
}

.file-card__thumbnail {
  @apply w-full h-full object-cover;
}

.file-card__favorite-badge {
  @apply absolute top-2 right-2 p-1;
}

/* Hover Preview */
.hover-preview-card {
  @apply fixed z-50 p-4 bg-background border rounded-lg shadow-xl pointer-events-none;
  animation: fadeIn 0.2s ease-out;
}

/* Bulk Actions Bar */
.bulk-actions-bar {
  @apply flex items-center justify-between gap-4 p-4 bg-muted rounded-lg;
}

/* Advanced Filters Panel */
.advanced-filters__panel {
  @apply space-y-6 p-6 border rounded-lg bg-background;
}

/* Image Editor */
.image-editor__canvas {
  @apply max-w-full h-auto border rounded;
}

/* Animations */
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

---

## Dependencies

### New Packages

```json
{
  "dependencies": {
    "react-image-crop": "^11.0.7",
    "date-fns": "^3.0.0"  // For date formatting
  }
}
```

### Already Installed (verify)

- `lucide-react` - Icons
- `shadcn/ui` components - Dialog, Dropdown, Slider, Calendar, Tabs, Badge, Checkbox, Input, Label, Button, Progress, Alert, Popover, ScrollArea, Separator

---

## Testing Strategy

### Frontend Tests (Vitest)

```typescript
// components/cms/file-details-panel.test.tsx
describe('FileDetailsPanel', () => {
  it('should display file information', () => {});
  it('should switch between tabs', () => {});
  it('should load usage data', () => {});
  it('should update metadata', () => {});
});

// components/cms/trash-grid.test.tsx
describe('TrashGrid', () => {
  it('should display trashed files', () => {});
  it('should restore single file', () => {});
  it('should bulk restore selected files', () => {});
  it('should show expiration warnings', () => {});
});

// components/cms/bulk-actions-bar.test.tsx
describe('BulkActionsBar', () => {
  it('should appear when files selected', () => {});
  it('should show different actions in trash view', () => {});
  it('should add files to collection', () => {});
  it('should download selected files as ZIP', () => {});
});

// components/cms/image-editor-modal.test.tsx
describe('ImageEditorModal', () => {
  it('should crop image', () => {});
  it('should rotate image', () => {});
  it('should apply adjustments', () => {});
  it('should save edited file', () => {});
});
```

### Backend Tests (PHPUnit)

```php
// MediaFileTrashTest.php
test_user_can_view_trash();
test_user_can_restore_file();
test_admin_can_empty_trash();
test_files_expire_after_30_days();

// MediaFileUsageTest.php
test_returns_usage_in_posts_and_pages();
test_returns_empty_usage_for_unused_files();
test_returns_collection_memberships();

// MediaFileBulkOperationsTest.php
test_bulk_favorite_updates_multiple_files();
test_bulk_download_creates_zip_archive();
test_bulk_rename_applies_pattern_to_all();
test_bulk_replace_preserves_metadata_when_requested();
```

---

## Migration Path

### Phase 1: Foundation (1-2 hours)
1. Create TrashView page and components
2. Implement TrashController endpoints
3. Add trash link to sidebar navigation
4. Test trash/restore functionality

### Phase 2: Details & Bulk (2-3 hours)
1. Build FileDetailsPanel with all tabs
2. Implement usage tracking endpoint
3. Create BulkActionsBar component
4. Add bulk operation endpoints
5. Test details panel and bulk actions

### Phase 3: Quick Actions & Enhanced UX (1-2 hours)
1. Create QuickActionsDropdown
2. Build FileRenameModal and FileReplaceModal
3. Enhance FileCard with badges and hover effects
4. Add HoverPreviewCard
5. Test all quick actions and UX improvements

### Phase 4: Advanced Filters (1 hour)
1. Build AdvancedFilters component
2. Create DateRangePicker, SizeRangeSlider, MultiSelect
3. Enhance MediaFileController index() with advanced filters
4. Test all filter combinations

### Phase 5: Image Editor (1-2 hours)
1. Install react-image-crop
2. Build ImageEditorModal with three tabs
3. Integrate with upload page
4. Test all editing operations

### Phase 6: Batch Operations (1-2 hours)
1. Create BatchRenameModal
2. Create BatchReplaceModal
3. Implement backend endpoints
4. Test batch operations

### Total: 6-8 hours

---

## Success Criteria

1. ✅ Users can view and restore files from trash
2. ✅ Users can see where files are used across the CMS
3. ✅ Users can perform bulk operations (favorite, trash, restore, download)
4. ✅ Users can rename and replace files easily
5. ✅ Users can edit images before upload (crop, rotate, adjust)
6. ✅ Users can batch rename and replace multiple files
7. ✅ Users can filter by date, size, uploader, collections, favorites
8. ✅ All features tested and documented
9. ✅ Responsive design works on mobile, tablet, desktop
10. ✅ Performance acceptable (no significant page load degradation)

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Image editor performance on large files | Medium | Add file size warning (max 10MB for editing), show loading spinner |
| Bulk operations timeout | Medium | Process in batches of 50, show progress updates |
| ZIP download for many files | Medium | Limit to 100 files, stream download, show progress |
| Usage tracking query performance | Low | Add database index on JSON columns, cache results |
| Trash accumulation | Low | Automated cleanup via scheduled task (already in backend) |

---

## Future Enhancements (Out of Scope)

- Version history for files (track all replacements)
- AI-powered auto-tagging of images
- Face detection and recognition in photos
- Duplicate file detection
- CDN integration for file delivery
- Video transcoding and thumbnail generation
- Advanced image adjustments (filters, presets)
- Folder/nested collection structure
- File sharing with external users
- Advanced EXIF/IPTC metadata editing
- Watermarking images
- PDF page extraction and merging

---

## References

- Existing MediaFile model: `backend/app/Models/MediaFile.php`
- Existing Collection model: `backend/app/Models/Collection.php`
- Existing files page: `frontend/src/app/(cms)/dashboard/files/page.tsx`
- Existing FileGrid: `frontend/src/components/cms/file-grid.tsx`
- shadcn/ui components: `frontend/src/components/ui/`
- React Image Crop: https://www.npmjs.com/package/react-image-crop

---

**Design Status:** ✅ Complete  
**Next Step:** Create implementation plan using writing-plans skill
