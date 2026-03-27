# Models and Relationships

**Generated:** 2026-03-27  
**Total Models:** 21

## Models Overview

| Model | Table | Relationships | Fillable Fields Count |
|-------|-------|---------------|----------------------|
| User | users | 2 | 5 |
| Post | posts | 3 | 14 |
| PostMedia | post_media | 1 | 9 |
| Application | applications | 0 | 9 |
| Menu | menus | 3 | 10 |
| GalleryItem | gallery_items | 1 | 10 |
| Setting | settings | 0 | 4 |
| AuditLog | audit_logs | 1 | 7 |
| Survey | surveys | 0 | 5 |
| CaseStatistic | case_statistics | 0 | 4 |
| VisitorStat | visitor_stats | 0 | 3 |
| VisitorEvent | visitor_events | 0 | 6 |
| RssItem | rss_items | 0 | 8 |
| YoutubeItem | youtube_items | 0 | 9 |
| SippSchedule | sipp_schedules | 0 | 10 |
| IntegrationRun | integration_runs | 0 | 8 |
| ImportRun | import_runs | 1 | 9 |
| ImportMapping | import_mappings | 1 | 7 |
| ScanResult | scan_results | 1 | 11 |
| ScanFinding | scan_findings | 1 | 14 |

---

## Detailed Model Specifications

### User
**Table:** `users`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| HasMany | `posts()` | Post | author_id |
| HasMany | `auditLogs()` | AuditLog | user_id |

**Fillable:**
```php
['nip', 'name', 'role', 'password', 'last_login_at']
```

---

### Post
**Table:** `posts`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `author()` | User | author_id |
| HasMany | `media()` | PostMedia | post_id |
| HasMany | `galleryItems()` | GalleryItem | source_post_id |

**Fillable:**
```php
['title', 'slug', 'excerpt', 'content', 'post_type', 'type_category', 'status', 'author_id', 'featured_image_path', 'featured_image_disk', 'video_url', 'sync_to_gallery', 'is_featured', 'seo_title', 'seo_description', 'published_at']
```

---

### PostMedia
**Table:** `post_media`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `post()` | Post | post_id |

**Fillable:**
```php
['post_id', 'media_type', 'title', 'file_path', 'disk', 'embed_url', 'caption', 'alt_text', 'mime_type', 'size', 'sort_order']
```

---

### Application
**Table:** `applications`

**Relationships:** None

**Fillable:**
```php
['name', 'slug', 'description', 'url_link', 'icon_path', 'banner_path', 'disk', 'category', 'location', 'sort_order', 'is_active']
```

---

### Menu
**Table:** `menus`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `parent()` | Menu | parent_id |
| HasMany | `children()` | Menu | parent_id |
| BelongsTo | `linkedPost()` | Post | linked_post_id |

**Fillable:**
```php
['parent_id', 'label', 'url', 'target', 'menu_location', 'link_type', 'route_name', 'linked_post_id', 'sort_order', 'is_active']
```

---

### GalleryItem
**Table:** `gallery_items`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `sourcePost()` | Post | source_post_id |

**Fillable:**
```php
['title', 'media_type', 'file_path', 'disk', 'thumbnail_path', 'embed_url', 'source_post_id', 'is_featured', 'is_active', 'published_at', 'sort_order']
```

---

### Setting
**Table:** `settings`

**Relationships:** None

**Fillable:**
```php
['group', 'key', 'value', 'is_public']
```

---

### AuditLog
**Table:** `audit_logs`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `user()` | User | user_id |

**Fillable:**
```php
['user_id', 'action_type', 'module', 'record_type', 'record_id', 'ip_address', 'user_agent', 'changes_json']
```

---

### Survey
**Table:** `surveys`

**Relationships:** None

**Fillable:**
```php
['survey_type', 'period', 'score', 'link_detail', 'summary']
```

---

### CaseStatistic
**Table:** `case_statistics`

**Relationships:** None

**Fillable:**
```php
['period', 'case_type', 'classification', 'count']
```

---

### VisitorStat
**Table:** `visitor_stats`

**Relationships:** None

**Fillable:**
```php
['date', 'count', 'type']
```

---

### VisitorEvent
**Table:** `visitor_events`

**Relationships:** None

**Fillable:**
```php
['session_hash', 'path', 'ip_address', 'user_agent', 'referer', 'visited_at']
```

---

### RssItem
**Table:** `rss_items`

**Relationships:** None

**Fillable:**
```php
['source_name', 'source_url', 'guid', 'title', 'link_url', 'summary', 'published_at', 'is_active']
```

---

### YoutubeItem
**Table:** `youtube_items`

**Relationships:** None

**Fillable:**
```php
['source_name', 'source_url', 'video_id', 'title', 'watch_url', 'embed_url', 'thumbnail_url', 'summary', 'published_at', 'is_active']
```

---

### SippSchedule
**Table:** `sipp_schedules`

**Relationships:** None

**Fillable:**
```php
['external_id', 'hearing_date', 'hearing_time', 'case_number', 'agenda', 'courtroom', 'parties_summary', 'source_url', 'raw_payload', 'is_active']
```

---

### IntegrationRun
**Table:** `integration_runs`

**Relationships:** None

**Fillable:**
```php
['integration_name', 'source', 'status', 'items_synced', 'started_at', 'finished_at', 'error_message', 'meta_json']
```

---

### ImportRun
**Table:** `import_runs`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| HasMany | `mappings()` | ImportMapping | import_run_id |

**Fillable:**
```php
['source_type', 'source_path', 'status', 'imported_count', 'skipped_count', 'failed_count', 'started_at', 'finished_at', 'error_message', 'meta_json']
```

---

### ImportMapping
**Table:** `import_mappings`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `importRun()` | ImportRun | import_run_id |

**Fillable:**
```php
['import_run_id', 'source_type', 'source_id', 'entity_type', 'entity_id', 'checksum', 'meta_json']
```

---

### ScanResult
**Table:** `scan_results`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| HasMany | `findingsList()` | ScanFinding | scan_result_id |

**Fillable:**
```php
['scan_id', 'scan_type', 'status', 'severity', 'findings', 'metadata', 'execution_time_ms', 'started_at', 'completed_at', 'triggered_by', 'error_message']
```

---

### ScanFinding
**Table:** `scan_findings`

**Relationships:**
| Type | Method | Related Model | Foreign Key |
|------|--------|---------------|-------------|
| BelongsTo | `scanResult()` | ScanResult | scan_result_id |

**Fillable:**
```php
['scan_result_id', 'finding_id', 'category', 'severity', 'title', 'description', 'file_path', 'line_number', 'column_number', 'evidence', 'recommendation', 'references', 'metadata', 'is_resolved', 'resolved_at', 'resolved_by']
```

---

## Relationship Summary

### HasMany Relationships (7)
- User → Posts
- User → AuditLogs
- Post → PostMedia
- Post → GalleryItems
- Menu → Children (self-referential)
- ImportRun → ImportMappings
- ScanResult → ScanFindings

### BelongsTo Relationships (7)
- Post → User (author)
- PostMedia → Post
- Menu → Menu (parent, self-referential)
- Menu → Post (linkedPost)
- GalleryItem → Post (sourcePost)
- AuditLog → User
- ImportMapping → ImportRun
- ScanFinding → ScanResult

### Models Without Relationships (12)
- Application
- Setting
- Survey
- CaseStatistic
- VisitorStat
- VisitorEvent
- RssItem
- YoutubeItem
- SippSchedule
- IntegrationRun
