# File Manager Enhancement - Design Document

**Date:** 2026-04-19
**Status:** Design Approved
**Approach:** Phased Enhancement (Approach A)

## Executive Summary

Enhance the existing media file management system with a hybrid folder organization (manual collections on top of automatic date-based storage), comprehensive editing capabilities, full UI/UX improvements, and complete performance optimization. Implementation across 4 phases allows testing and refinement at each stage.

## Table of Contents

1. [Requirements](#requirements)
2. [Architecture & Data Model](#architecture--data-model)
3. [Backend API Design](#backend-api-design)
4. [Frontend Components](#frontend-components)
5. [Performance Strategy](#performance-strategy)
6. [Security Considerations](#security-considerations)
7. [Implementation Roadmap](#implementation-roadmap)

---

## Requirements

### Functional Requirements

1. **Collections System**
   - Create virtual collections/albums to organize media
   - Add files to collections during upload or later
   - One file can belong to multiple collections
   - Collections accessible from both file manager and post/page editor

2. **Enhanced Metadata**
   - Editable alt text (accessibility)
   - Editable description (internal notes)
   - Favorite flag for quick access
   - Collection assignment

3. **File Deletion (WordPress-Style)**
   - Soft delete with trash (30-day retention)
   - Usage checking before delete (posts, pages, collections)
   - Restore from trash
   - Permanent delete with safety warnings
   - Automatic cleanup of old trash

4. **Post/Page Integration**
   - Collection selection during upload in editor
   - Browse media library filtered by collection
   - See collection context for each file
   - Optional primary collection per post

5. **Advanced Editing** (Phase 2)
   - Image manipulation: crop, rotate, resize, flip
   - File replacement (keep metadata/ID)
   - Format conversion (WebP, compression)

6. **UX Improvements** (Phase 3)
   - Visual feedback: loading states, animations, notifications
   - Keyboard shortcuts, breadcrumbs, batch operations
   - Responsive design improvements
   - Advanced search and filters
   - Favorites, recent files, file usage tracking

7. **Performance** (Phase 4)
   - Chunked uploads for large files (>10MB)
   - Grid virtualization and lazy loading
   - Thumbnail generation and caching
   - Database query optimization
   - Full-text search with Scout

### Non-Functional Requirements

1. **Security**
   - File type validation (MIME + magic bytes)
   - Size limits (50MB max)
   - Content scanning for threats
   - Policy-based authorization
   - Audit logging for all operations

2. **Performance**
   - Handle 1000+ files without lag
   - Upload progress indicators
   - Sub-100ms response times for API
   - Efficient database queries with proper indexing

3. **Accessibility**
   - Alt text support for images
   - Keyboard navigation
   - Screen reader compatibility
   - ARIA labels on interactive elements

4. **Browser Support**
   - Modern browsers (Chrome, Firefox, Safari, Edge)
   - Mobile responsive (tablets, phones)

---

## Architecture & Data Model

### Database Schema

#### New Tables

```sql
-- Collections
CREATE TABLE collections (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT NULL,
    created_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX idx_slug (slug),
    INDEX idx_created_by (created_by),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Collection-Media Pivot
CREATE TABLE collection_media (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    collection_id BIGINT UNSIGNED NOT NULL,
    media_file_id BIGINT UNSIGNED NOT NULL,
    sort_order INT DEFAULT 0,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_collection_sort (collection_id, sort_order),
    INDEX idx_media_file (media_file_id),
    FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
    FOREIGN KEY (media_file_id) REFERENCES media_files(id) ON DELETE CASCADE
);
```

#### Enhanced Tables

```sql
-- media_files additions
ALTER TABLE media_files
    ADD COLUMN alt_text VARCHAR(255) NULL,
    ADD COLUMN description TEXT NULL,
    ADD COLUMN is_favorite BOOLEAN DEFAULT FALSE,
    ADD COLUMN deleted_at TIMESTAMP NULL,
    ADD COLUMN trash_expires_at TIMESTAMP NULL,
    ADD INDEX idx_deleted_at (deleted_at),
    ADD INDEX idx_is_favorite (is_favorite),
    ADD INDEX idx_mime_type_deleted (mime_type, deleted_at);

-- posts additions (Phase 1)
ALTER TABLE posts
    ADD COLUMN primary_collection_id BIGINT UNSIGNED NULL,
    ADD FOREIGN KEY (primary_collection_id) REFERENCES collections(id) ON DELETE SET NULL;
```

### Relationships

```
Collection ──has_many──> MediaFile (through collection_media)
MediaFile ──belongs_to_many──> Collection (through collection_media)
MediaFile ──belongs_to──> User (uploaded_by)
Collection ──belongs_to──> User (created_by)
Post ──belongs_to──> Collection (primary_collection_id)
```

### Folder Organization Strategy

**Physical Storage (Automatic):**
```
storage/app/public/media/
  ├── 2026/
  │   ├── 01/
  │   │   ├── file1.jpg
  │   │   └── file2.pdf
  │   ├── 02/
  │   └── ...
  └── 2026/
      └── 04/
          └── court-room.jpg
```

**Virtual Organization (Manual Collections):**
- "Press Release 2024" → contains files from various dates
- "Event Photos" → contains files from multiple events
- "Documents for Publication" → contains PDFs and docs
- No file duplication, just references
- One file can be in multiple collections

---

## Backend API Design

### Collections Endpoints

```
GET    /api/v1/admin/collections
POST   /api/v1/admin/collections
GET    /api/v1/admin/collections/{id}
PUT    /api/v1/admin/collections/{id}
DELETE /api/v1/admin/collections/{id}
GET    /api/v1/admin/collections/{id}/files
POST   /api/v1/admin/collections/{id}/files
DELETE /api/v1/admin/collections/{id}/files/{fileId}
```

### Enhanced Media File Endpoints

```
PATCH  /api/v1/admin/media-files/{id}
       // Update: alt_text, description, is_favorite

POST   /api/v1/admin/media-files/{id}/trash
POST   /api/v1/admin/media-files/{id}/restore
GET    /api/v1/admin/media-files/trash
POST   /api/v1/admin/media-files/empty-trash
GET    /api/v1/admin/media-files/{id}/usage

POST   /api/v1/admin/media-files/chunks (Phase 2)
       // Chunked upload for large files

POST   /api/v1/admin/media-files/{id}/replace (Phase 2)
       // Replace file keeping metadata

POST   /api/v1/admin/media-files/{id}/manipulate (Phase 2)
       // Crop, rotate, resize
```

### Request/Response Examples

**Upload with Collection:**
```json
POST /api/v1/admin/media-files
Content-Type: multipart/form-data

{
  "file": <multipart>,
  "alt_text": "Court room during renovation",
  "description": "Main courtroom showing new furniture",
  "collection_id": 5
}

Response 201:
{
  "id": 123,
  "filename": "court-room.jpg",
  "original_name": "court-room.jpg",
  "url": "/storage/media/2026/04/court-room.jpg",
  "alt_text": "Court room during renovation",
  "description": "Main courtroom showing new furniture",
  "is_favorite": false,
  "collections": [{"id": 5, "name": "Press Release 2026"}],
  "created_at": "2026-04-19T10:30:00Z"
}
```

**Check Usage Before Delete:**
```json
GET /api/v1/admin/media-files/123/usage

Response 200:
{
  "file": {"id": 123, "filename": "court-room.jpg"},
  "usage": {
    "posts": [
      {"id": 42, "title": "Press Release - Court Renovation", "type": "image"}
    ],
    "pages": [
      {"id": 8, "title": "Facilities Overview", "type": "image"}
    ],
    "collections": [
      {"id": 5, "name": "Press Release 2026"}
    ],
    "total_references": 3,
    "safe_to_delete": false
  }
}
```

### Authorization

```php
CollectionPolicy:
- view: both roles
- create, update, delete: admin_it only

MediaFilePolicy:
- view: both roles
- update (metadata): both roles (own files), admin_it (all files)
- trash/restore: both roles
- permanent delete: admin_it only
- bulk delete: admin_it only
```

---

## Frontend Components

### New Components

**Collections Management:**
```typescript
collections-manager.tsx    // List all collections, create/edit
collection-card.tsx         // Collection preview with thumbnail grid
collection-selector.tsx     // Reusable dropdown for selecting collections
create-collection-modal.tsx // Inline collection creation
```

**Enhanced File Manager:**
```typescript
file-grid.tsx (enhanced)    // Add collection badges, favorite toggle
file-preview.tsx (enhanced) // Add metadata panel, usage panel, edit button
trash-view.tsx (NEW)        // Filter by trash, restore, empty trash
bulk-action-bar.tsx         // Batch operations toolbar
```

**Upload Flow:**
```typescript
upload-modal.tsx (enhanced) // Collection selector, metadata inputs
chunked-upload.tsx (Phase 2)// Progress for large files
```

### Component Hierarchy

```
files/page.tsx
  ├─ FileHeader.tsx
  │   ├─ Stats
  │   ├─ Filters (type, search, collections, favorites)
  │   └─ View Toggle (grid/list)
  ├─ FileGrid.tsx
  │   ├─ FileCard.tsx
  │   │   ├─ Thumbnail
  │   │   ├─ CollectionBadges
  │   │   ├─ FavoriteButton
  │   │   └─ QuickActionsMenu
  │   └─ BulkActionBar (when files selected)
  └─ FilePreview.tsx (modal)
      ├─ MetadataPanel
      │   ├─ Alt Text Input
      │   ├─ Description Textarea
      │   ├─ CollectionSelector
      │   └─ FavoriteToggle
      ├─ UsagePanel
      │   ├─ Posts List
      │   ├─ Pages List
      │   └─ Collections List
      ├─ EditPanel (Phase 2)
      │   ├─ Crop/Rotate/Resize
      │   └─ Format Options
      └─ DeleteButton
          ├─ Usage Warning
          ├─ Move to Trash
          └─ Permanently Delete

collections/page.tsx (NEW)
  ├─ CollectionHeader
  ├─ CollectionGrid
  │   └─ CollectionCard
  │       ├─ Thumbnails Grid
  │       ├─ File Count
  │       └─ Actions Menu
  └─ CreateCollectionModal
```

### State Management

```typescript
// New hooks for enhanced functionality
hooks/use-media-files.ts
  - Query cache for file lists
  - Optimistic updates
  - Infinite scroll support

hooks/use-collections.ts
  - Collection list caching
  - Add/remove file operations
  - Create/update/delete

hooks/use-file-usage.ts
  - Check where file is used
  - Cache usage data

// Enhanced client functions
cms-admin-client.ts
  + uploadFile(file, options?)
  + updateFileMetadata(id, data)
  + toggleFavorite(id)
  + moveFileToTrash(id)
  + restoreFile(id)
  + getFileUsage(id)
  + listCollections()
  + createCollection(data)
  + addFileToCollection(collectionId, fileId)
```

---

## Performance Strategy

### Phase 1: Database Optimization

**Indexes:**
```sql
-- Optimize common queries
CREATE INDEX idx_files_deleted_created
  ON media_files(deleted_at, created_at);

CREATE INDEX idx_files_mime_deleted
  ON media_files(mime_type, deleted_at);

CREATE INDEX idx_collection_sort
  ON collection_media(collection_id, sort_order);

-- Full-text search (Phase 4)
ALTER TABLE media_files
  ADD FULLTEXT INDEX ft_search(original_name, description);
```

**Query Optimization:**
```php
// Prevent N+1 with eager loading
MediaFile::with(['uploader:id,name', 'collections:id,name'])
  ->whereNull('deleted_at')
  ->latest()
  ->paginate(24);

// Cache collection stats
Cache::remember('collections:stats', 300, fn() =>
  Collection::withCount('mediaFiles')
    ->where('created_by', auth()->id())
    ->get()
);
```

### Phase 2: Upload Performance

**Chunked Upload:**
```typescript
// Frontend: Upload in chunks
const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

async function uploadLargeFile(file: File) {
  const chunks = Math.ceil(file.size / CHUNK_SIZE);
  const uploadId = await initUpload(file.name);

  for (let i = 0; i < chunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    const chunk = file.slice(start, end);

    await uploadChunk(uploadId, chunk, i, chunks);
  }

  return completeUpload(uploadId);
}
```

```php
// Backend: Handle chunks
POST /api/v1/admin/media-files/chunks
- Store chunk in temp directory
- Track progress in cache
- Reassemble when all chunks received
- Return MediaFile record
```

**Parallel Uploads:**
```typescript
// Queue with concurrency limit
import PQueue from 'p-queue';

const uploadQueue = new PQueue({ concurrency: 3 });

files.forEach(file =>
  uploadQueue.add(() => uploadFile(file))
);
```

### Phase 3: Grid Performance

**Virtual Scrolling:**
```typescript
import { FixedSizeGrid } from 'react-window';

// Only render visible items
<FixedSizeGrid
  columnCount={4}
  columnWidth={200}
  height={600}
  rowCount={fileCount}
  rowHeight={200}
  width={800}
>
  {({ columnIndex, rowIndex, style }) => (
    <FileCard file={files[rowIndex * 4 + columnIndex]} style={style} />
  )}
</FixedSizeGrid>
```

**Lazy Loading:**
```typescript
// Lazy load images
const LazyFileCard = React.lazy(() => import('./file-card'));

// Intersection observer for scroll
const observer = new IntersectionObserver((entries) => {
  if (entries[0].isIntersecting) {
    fetchNextPage();
  }
});
```

**Thumbnails:**
```php
// Generate on upload
class ThumbnailJob implements ShouldQueue
{
    public function __construct(public MediaFile $file) {}

    public function handle(): void
    {
        $image = Image::read(Storage::path($this->file->path));
        $image->resize(300, 200)
              ->save($thumbnailPath);

        $this->file->update(['thumbnail_path' => $thumbnailPath]);
    }
}
```

### Phase 4: Search Performance

**Full-Text Search:**
```php
// Laravel Scout with MySQL driver
MediaFile::search('court room')
  ->where('deleted_at', null)
  ->take(20)
  ->get();
```

**Prefetching:**
```typescript
// Prefetch next page
useInfiniteQuery({
  queryKey: ['files', params],
  queryFn: fetchFiles,
  getNextPageParam: (lastPage) => lastPage.next_page,
});

// Intersection observer at bottom
const { hasNextPage, fetchNextPage } = useInfiniteQuery(...);
```

---

## Security Considerations

### File Upload Validation

**Multi-Layer Validation:**
```php
class MediaFileRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'file' => [
                'required',
                'file',
                'max:51200', // 50MB
                function ($attribute, $value, $fail) {
                    // Verify MIME type
                    $allowedMimes = [
                        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
                        'application/pdf',
                        'video/mp4', 'video/webm',
                        'application/msword',
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    ];

                    $mimeType = $value->getMimeType();
                    if (!in_array($mimeType, $allowedMimes)) {
                        $fail("File type not allowed: {$mimeType}");
                    }

                    // Verify file signature (magic bytes)
                    $handle = fopen($value->path(), 'rb');
                    $bytes = fread($handle, 4);
                    fclose($handle);

                    $allowedSignatures = [
                        'image/jpeg' => [0xFF, 0xD8, 0xFF],
                        'image/png' => [0x89, 0x50, 0x4E, 0x47],
                        'application/pdf' => [0x25, 0x50, 0x44, 0x46],
                    ];

                    // Validate signature matches MIME type
                },
            ],
            'alt_text' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
```

**Content Scanning:**
```php
// Optional: ClamAV integration
if (extension_loaded('clamav')) {
    $result = clam_scan_file($filePath);
    if ($result !== 'OK') {
        throw new SecurityException('File contains threats');
    }
}
```

### Storage Security

**Disable PHP Execution:**
```apache
# .htaccess in storage/app/public/media/
<FilesMatch "\.php$">
    Deny from all
</FilesMatch>

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteRule \.php$ - [F,L]
</IfModule>
```

### Access Control

**Policy Authorization:**
```php
class MediaFilePolicy
{
    public function view(User $user, MediaFile $file): bool
    {
        return true; // Both roles can view
    }

    public function update(User $user, MediaFile $file): bool
    {
        return $user->role === 'admin_it'
            || $file->uploaded_by === $user->id;
    }

    public function trash(User $user, MediaFile $file): bool
    {
        return true; // Both roles can trash
    }

    public function permanentDelete(User $user, MediaFile $file): bool
    {
        return $user->role === 'admin_it';
    }
}
```

### XSS Prevention

**Input Sanitization:**
```php
// Backend: Strip tags
$mediaFile->alt_text = strip_tags($request->alt_text);
$mediaFile->description = Purifier::clean($request->description);
```

```typescript
// Frontend: DOMPurify already in use
import DOMPurify from 'dompurify';

const cleanDescription = DOMPurify.sanitize(userInput);
```

### Audit Trail

```php
// Log all critical operations
AuditLogger::log('file_uploaded', [
    'file_id' => $file->id,
    'filename' => $file->original_name,
    'collection_id' => $request->collection_id,
    'user_id' => auth()->id(),
]);

AuditLogger::log('file_deleted', [
    'file_id' => $file->id,
    'permanent' => $permanent,
    'usage_context' => $usageContext,
    'user_id' => auth()->id(),
]);
```

---

## Implementation Roadmap

### Phase 1: Foundation (Week 1)

**Backend: 9 Tasks**
- [ ] Create collections and collection_media migrations
- [ ] Add alt_text, description, is_favorite to media_files
- [ ] Create Collection model with relationships
- [ ] Create CollectionPolicy and update MediaFilePolicy
- [ ] Build CollectionController (CRUD endpoints)
- [ ] Update MediaFileController with metadata endpoints
- [ ] Implement usage checking logic
- [ ] Add trash/restore endpoints (soft delete)
- [ ] Write tests for all new endpoints (30+ tests)

**Frontend: 12 Tasks**
- [ ] Create collections page `/cms/dashboard/collections`
- [ ] Build CollectionCard and CollectionGrid components
- [ ] Add collection selector to upload modal
- [ ] Update FileGrid with collection badges
- [ ] Add favorite toggle to FileCard
- [ ] Build metadata editing panel in FilePreview
- [ ] Implement usage display in FilePreview
- [ ] Add trash/restore UI with confirmation dialogs
- [ ] Update cms-admin-client.ts with new API functions
- [ ] Add TypeScript types for collections
- [ ] Integrate with post/page editor upload flow
- [ ] Write tests for new components (20+ tests)

**Integration:**
- [ ] Fix menu visibility issue (rebuild frontend)
- [ ] Test post ↔ collection workflow
- [ ] End-to-end testing of complete flow

**Deliverables:**
- Working collections system
- Metadata editing
- Trash/restore functionality
- Post/page editor integration
- 50+ new tests passing

---

### Phase 2: Advanced Editing (Week 2)

**Backend: 8 Tasks**
- [ ] Install intervention/image package
- [ ] Create ImageManipulationService
- [ ] Implement crop endpoint (aspect ratio options)
- [ ] Implement rotate endpoint (90°, 180°, 270°, flip)
- [ ] Implement resize endpoint (max dimensions)
- [ ] Add file replacement endpoint
- [ ] Create format conversion queue
- [ ] Write tests for image operations

**Frontend: 8 Tasks**
- [ ] Build image editor modal UI
- [ ] Add crop controls with aspect ratios
- [ ] Add rotate/flip buttons
- [ ] Add resize controls
- [ ] Implement file replacement UI
- [ ] Add format conversion options (WebP, compress PDF)
- [ ] Create progress indicators for conversions
- [ ] Write tests for editor components

**Deliverables:**
- Image manipulation UI
- File replacement workflow
- Format conversion (images → WebP)
- 15+ new tests passing

---

### Phase 3: Experience Polish (Week 3)

**Backend: 8 Tasks**
- [ ] Add favorites filtering to queries
- [ ] Implement Scout driver for full-text search
- [ ] Create file usage tracking service
- [ ] Build statistics aggregation endpoint
- [ ] Add database indexes for common queries
- [ ] Optimize collection queries with eager loading
- [ ] Add recent files endpoint
- [ ] Write tests for search and analytics

**Frontend: 10 Tasks**
- [ ] Implement keyboard shortcuts (Ctrl+A, Delete, arrows)
- [ ] Add breadcrumb navigation
- [ ] Build batch operations toolbar
- [ ] Create favorites quick-access filter
- [ ] Add advanced search modal with filters
- [ ] Build file usage detail view
- [ ] Implement responsive design improvements
- [ ] Add loading skeletons for better perceived performance
- [ ] Create toast notifications (success/error)
- [ ] Write tests for UX components

**Deliverables:**
- Keyboard navigation
- Advanced search and filters
- Favorites system
- Batch operations
- Responsive mobile design
- 20+ new tests passing

---

### Phase 4: Performance (Week 4)

**Backend: 9 Tasks**
- [ ] Implement chunked upload endpoint
- [ ] Create upload state tracking in cache
- [ ] Build thumbnail generation job
- [ ] Add caching layer for collection stats
- [ ] Optimize database queries with EXPLAIN analysis
- [ ] Set up Laravel Scout with MySQL driver
- [ ] Create media:empty-trash console command
- [ ] Add cron job for auto-cleanup
- [ ] Load test with 1000+ files

**Frontend: 8 Tasks**
- [ ] Implement virtual scrolling for file grid
- [ ] Add lazy loading for images
- [ ] Build chunked upload client
- [ ] Create upload queue with progress bars
- [ ] Add thumbnail display in grid
- [ ] Implement next-page prefetching
- [ ] Add service worker for image caching
- [ ] Performance test with 1000+ files

**Deliverables:**
- Chunked uploads for files >10MB
- Virtual scrolling (no lag with 1000+ files)
- Thumbnail generation and caching
- Optimized search with indexing
- Performance benchmarks meeting targets

---

## Success Criteria

### Functional
- ✅ Collections system working with post/page integration
- ✅ Metadata editing (alt text, description, favorites)
- ✅ WordPress-style deletion with trash and usage checking
- ✅ Image manipulation (crop, rotate, resize)
- ✅ File replacement and format conversion
- ✅ Advanced search, filters, and favorites
- ✅ Keyboard shortcuts and batch operations

### Performance
- ✅ Upload files up to 50MB without timeout
- ✅ Scroll through 1000+ files without lag (<100ms response)
- ✅ Search across entire library in <500ms
- ✅ Page load time <2s for file manager
- ✅ Generate thumbnails within 5s of upload

### Security
- ✅ All file uploads validated (MIME + magic bytes)
- ✅ Policy-based authorization enforced
- ✅ Audit trail for all operations
- ✅ No PHP execution in upload directories
- ✅ XSS prevention on all user inputs

### User Experience
- ✅ Intuitive collections workflow
- ✅ Clear feedback for all operations
- ✅ Mobile-responsive design
- ✅ Keyboard navigation support
- ✅ Accessibility (WCAG 2.1 AA)

---

## Out of Scope

These features are intentionally not included in this enhancement but can be considered for future iterations:

1. **Advanced image editing** - Filters, adjustments, watermarks
2. **Version history** - Track file revisions and restore previous versions
3. **Advanced collaboration** - Comments, mentions, approval workflows
4. **CDN integration** - CloudFront, Cloudflare Images
5. **AI features** - Auto-tagging, image recognition, duplicate detection
6. **External storage** - S3, Azure Blob, Google Cloud Storage
7. **Folder nesting** - Subfolders within collections
8. **File sharing** - Public links, expiration, password protection
9. **Bulk import** - Import from URLs, batch unzip
10. **Advanced analytics** - Bandwidth usage, popular files, heatmaps

---

## Risks & Mitigation

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Image manipulation slows server | High | Medium | Queue processing, limit concurrent jobs |
| Chunked uploads complex to implement | Medium | High | Use proven library (tus-js-client), thorough testing |
| Virtual scrolling causes layout issues | Medium | Low | Test with various screen sizes, fallback to standard scrolling |
| Scout search relevance poor | Medium | Low | Manual index tuning, fallback to LIKE queries |
| Performance regression on small libraries | Low | Low | Benchmark before/after, conditional optimization |
| Trash auto-delete removes active files | High | Low | Check references before deletion, grace period |

---

## Dependencies

### Required Packages

**Backend:**
```json
{
  "intervention/image": "^3.0",
  "laravel/scout": "^10.0",
  "spatie/laravel-image-optimizer": "^1.8"
}
```

**Frontend:**
```json
{
  "react-window": "^1.8",
  "p-queue": "^8.0",
  "tus-js-client": "^3.0"
}
```

### External Services (Optional)

- ClamAV for virus scanning
- Redis for caching and queue
- Meilisearch for Scout driver (better search)

---

## Open Questions

1. **Chunked upload threshold** - Should we use chunked uploads for all files or only >10MB? (Recommend: >10MB)
2. **Thumbnail size** - What dimensions? (Recommend: 300x200 for grid, 150x150 for list)
3. **Trash retention** - 30 days default or configurable? (Recommend: 30 days, configurable)
4. **Max collections** - Should there be a limit per user? (Recommend: No limit, but paginate)
5. **Collection ownership** - Can users see each other's collections? (Recommend: Both roles see all, only admin creates/deletes)

---

## Next Steps

1. ✅ Design approved
2. ⏭️ Create detailed implementation plan (writing-plans skill)
3. ⏭️ Begin Phase 1 implementation
4. ⏭️ Weekly review and retrospective

---

**Document Status:** Ready for implementation planning
**Last Updated:** 2026-04-19
**Version:** 1.0
