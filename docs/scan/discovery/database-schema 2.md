# Database Schema Documentation

**Generated:** 2026-03-27  
**Source:** Migration files analysis  
**Note:** MySQL MCP not connected; schema inferred from migrations and models.

---

## Tables Overview

| # | Table | Category | Description |
|---|-------|----------|-------------|
| 1 | users | Core | User authentication and profiles |
| 2 | password_reset_tokens | Core | Password reset functionality |
| 3 | sessions | Core | User session storage |
| 4 | cache | System | Application cache |
| 5 | cache_locks | System | Cache locking |
| 6 | jobs | System | Queue jobs |
| 7 | job_batches | System | Job batching |
| 8 | failed_jobs | System | Failed job tracking |
| 9 | posts | Content | Blog posts and articles |
| 10 | post_media | Content | Media attachments for posts |
| 11 | gallery_items | Content | Gallery/media items |
| 12 | menus | Content | Navigation menus |
| 13 | applications | Content | Application listings |
| 14 | settings | System | Application settings |
| 15 | audit_logs | System | Audit trail |
| 16 | case_statistics | Statistics | Case statistics |
| 17 | surveys | Statistics | Survey results |
| 18 | visitor_stats | Analytics | Visitor statistics |
| 19 | visitor_events | Analytics | Visitor event tracking |
| 20 | rss_items | Integrations | RSS feed items |
| 21 | youtube_items | Integrations | YouTube video items |
| 22 | sipp_schedules | Integrations | SIPP hearing schedules |
| 23 | integration_runs | Integrations | Integration sync runs |
| 24 | import_runs | Integrations | Import job tracking |
| 25 | import_mappings | Integrations | Import entity mappings |
| 26 | scan_results | Security | Security scan results |
| 27 | scan_findings | Security | Scan findings details |

---

## Table Schemas

### users
Core user authentication table.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| nip | varchar(255) | Yes | NULL | Employee NIP |
| name | varchar(255) | No | - | User name |
| role | varchar(255) | No | - | User role |
| password | varchar(255) | No | - | Hashed password |
| last_login_at | timestamp | Yes | NULL | Last login timestamp |
| remember_token | varchar(100) | Yes | NULL | Remember token |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)

---

### posts
Blog posts and content articles.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| title | varchar(255) | No | - | Post title |
| slug | varchar(255) | No | - | URL slug |
| excerpt | text | Yes | NULL | Short excerpt |
| content | longtext | Yes | NULL | Full content |
| post_type | varchar(50) | No | - | Type: article, news, etc. |
| type_category | varchar(100) | Yes | NULL | Sub-category |
| status | varchar(50) | No | draft | draft/published/archived |
| author_id | bigint unsigned | Yes | NULL | FK → users.id |
| featured_image_path | varchar(500) | Yes | NULL | Image path |
| featured_image_disk | varchar(50) | Yes | NULL | Storage disk |
| video_url | varchar(500) | Yes | NULL | Video URL |
| sync_to_gallery | boolean | No | false | Auto-sync flag |
| is_featured | boolean | No | false | Featured flag |
| seo_title | varchar(255) | Yes | NULL | SEO title |
| seo_description | text | Yes | NULL | SEO description |
| published_at | timestamp | Yes | NULL | Publication date |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |
| deleted_at | timestamp | Yes | NULL | Soft delete |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`author_id`)
- INDEX (`slug`)
- INDEX (`status`)
- INDEX (`published_at`)

---

### post_media
Media attachments for posts.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| post_id | bigint unsigned | No | - | FK → posts.id |
| media_type | varchar(50) | No | - | image/video/document |
| title | varchar(255) | Yes | NULL | Media title |
| file_path | varchar(500) | Yes | NULL | File path |
| disk | varchar(50) | Yes | NULL | Storage disk |
| embed_url | varchar(500) | Yes | NULL | Embed URL (YouTube, etc.) |
| caption | text | Yes | NULL | Caption/description |
| alt_text | varchar(255) | Yes | NULL | Alt text for images |
| mime_type | varchar(100) | Yes | NULL | MIME type |
| size | bigint unsigned | Yes | NULL | File size in bytes |
| sort_order | int unsigned | No | 0 | Display order |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`post_id`)

---

### gallery_items
Standalone gallery/media items.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| title | varchar(255) | Yes | NULL | Item title |
| media_type | varchar(50) | No | - | image/video |
| file_path | varchar(500) | Yes | NULL | File path |
| disk | varchar(50) | Yes | NULL | Storage disk |
| thumbnail_path | varchar(500) | Yes | NULL | Thumbnail path |
| embed_url | varchar(500) | Yes | NULL | Embed URL |
| source_post_id | bigint unsigned | Yes | NULL | FK → posts.id |
| is_featured | boolean | No | false | Featured flag |
| is_active | boolean | No | true | Active flag |
| published_at | timestamp | Yes | NULL | Publication date |
| sort_order | int unsigned | No | 0 | Display order |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`source_post_id`)

---

### menus
Navigation menus.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| parent_id | bigint unsigned | Yes | NULL | FK → menus.id (self) |
| label | varchar(255) | No | - | Menu label |
| url | varchar(500) | Yes | NULL | URL/link |
| target | varchar(50) | Yes | NULL | _blank, _self, etc. |
| menu_location | varchar(50) | No | - | header/footer/sidebar |
| link_type | varchar(50) | No | - | internal/external/post |
| route_name | varchar(100) | Yes | NULL | Named route |
| linked_post_id | bigint unsigned | Yes | NULL | FK → posts.id |
| sort_order | int unsigned | No | 0 | Display order |
| is_active | boolean | No | true | Active flag |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`parent_id`)
- INDEX (`linked_post_id`)
- INDEX (`menu_location`)

---

### applications
Application listings.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| name | varchar(255) | No | - | App name |
| slug | varchar(255) | No | - | URL slug |
| description | text | Yes | NULL | Description |
| url_link | varchar(500) | Yes | NULL | External URL |
| icon_path | varchar(500) | Yes | NULL | Icon path |
| banner_path | varchar(500) | Yes | NULL | Banner path |
| disk | varchar(50) | Yes | NULL | Storage disk |
| category | varchar(100) | Yes | NULL | Category |
| location | varchar(100) | Yes | NULL | Display location |
| sort_order | int unsigned | No | 0 | Display order |
| is_active | boolean | No | true | Active flag |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`slug`)

---

### settings
Application settings key-value store.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| group | varchar(100) | Yes | NULL | Setting group |
| key | varchar(255) | No | - | Setting key |
| value | text | Yes | NULL | Setting value (JSON) |
| is_public | boolean | No | false | Public access flag |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- UNIQUE (`key`)

---

### audit_logs
Audit trail for user actions.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| user_id | bigint unsigned | Yes | NULL | FK → users.id |
| action_type | varchar(50) | No | - | create/update/delete |
| module | varchar(100) | No | - | Module name |
| record_type | varchar(100) | No | - | Model class |
| record_id | bigint unsigned | No | - | Record ID |
| ip_address | varchar(45) | Yes | NULL | IP address |
| user_agent | text | Yes | NULL | User agent string |
| changes_json | json | Yes | NULL | Changes snapshot |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`user_id`)
- INDEX (`record_type`, `record_id`)

---

### case_statistics
Case statistics tracking.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| period | varchar(50) | No | - | Period (YYYY-MM) |
| case_type | varchar(100) | No | - | Type of case |
| classification | varchar(100) | No | - | Classification |
| count | int unsigned | No | 0 | Count |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`period`)

---

### surveys
Survey results.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| survey_type | varchar(50) | No | - | Survey type |
| period | varchar(50) | No | - | Period (YYYY-MM) |
| score | decimal(5,2) | Yes | NULL | Score value |
| link_detail | varchar(500) | Yes | NULL | Detail link |
| summary | text | Yes | NULL | Summary text |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)

---

### visitor_stats
Daily visitor statistics.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| date | date | No | - | Date |
| count | int unsigned | No | 0 | Visitor count |
| type | varchar(50) | No | - | Type: pageview/unique |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`date`)

---

### visitor_events
Individual visitor events.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| session_hash | varchar(64) | No | - | Session identifier |
| path | varchar(500) | No | - | Page path |
| ip_address | varchar(45) | Yes | NULL | IP address |
| user_agent | text | Yes | NULL | User agent |
| referer | varchar(500) | Yes | NULL | Referer URL |
| visited_at | timestamp | No | - | Visit timestamp |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`session_hash`)
- INDEX (`visited_at`)

---

### rss_items
RSS feed imported items.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| source_name | varchar(255) | No | - | Source name |
| source_url | varchar(500) | No | - | Source URL |
| guid | varchar(255) | No | - | Unique identifier |
| title | varchar(255) | No | - | Item title |
| link_url | varchar(500) | Yes | NULL | Link URL |
| summary | text | Yes | NULL | Summary/content |
| published_at | timestamp | Yes | NULL | Publication date |
| is_active | boolean | No | true | Active flag |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`guid`)

---

### youtube_items
YouTube video items.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| source_name | varchar(255) | No | - | Channel name |
| source_url | varchar(500) | No | - | Channel URL |
| video_id | varchar(50) | No | - | YouTube video ID |
| title | varchar(255) | No | - | Video title |
| watch_url | varchar(500) | Yes | NULL | Watch URL |
| embed_url | varchar(500) | Yes | NULL | Embed URL |
| thumbnail_url | varchar(500) | Yes | NULL | Thumbnail URL |
| summary | text | Yes | NULL | Description |
| published_at | timestamp | Yes | NULL | Publication date |
| is_active | boolean | No | true | Active flag |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`video_id`)

---

### sipp_schedules
SIPP (Sistem Informasi Penegakan Hukum) hearing schedules.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| external_id | varchar(100) | No | - | External system ID |
| hearing_date | date | No | - | Hearing date |
| hearing_time | time | Yes | NULL | Hearing time |
| case_number | varchar(100) | No | - | Case number |
| agenda | text | Yes | NULL | Hearing agenda |
| courtroom | varchar(100) | Yes | NULL | Courtroom |
| parties_summary | text | Yes | NULL | Parties involved |
| source_url | varchar(500) | Yes | NULL | Source URL |
| raw_payload | json | Yes | NULL | Raw data |
| is_active | boolean | No | true | Active flag |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`external_id`)
- INDEX (`case_number`)
- INDEX (`hearing_date`)

---

### integration_runs
Integration synchronization runs.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| integration_name | varchar(100) | No | - | Integration name |
| source | varchar(255) | Yes | NULL | Source identifier |
| status | varchar(50) | No | pending | pending/running/completed/failed |
| items_synced | int unsigned | No | 0 | Items synced count |
| started_at | timestamp | Yes | NULL | Start time |
| finished_at | timestamp | Yes | NULL | End time |
| error_message | text | Yes | NULL | Error message |
| meta_json | json | Yes | NULL | Metadata |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`integration_name`)
- INDEX (`status`)

---

### import_runs
Data import job tracking.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| source_type | varchar(50) | No | - | Import source type |
| source_path | varchar(500) | Yes | NULL | Source file/path |
| status | varchar(50) | No | pending | pending/running/completed/failed |
| imported_count | int unsigned | No | 0 | Successfully imported |
| skipped_count | int unsigned | No | 0 | Skipped count |
| failed_count | int unsigned | No | 0 | Failed count |
| started_at | timestamp | Yes | NULL | Start time |
| finished_at | timestamp | Yes | NULL | End time |
| error_message | text | Yes | NULL | Error message |
| meta_json | json | Yes | NULL | Metadata |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`status`)

---

### import_mappings
Entity mappings for imports.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| import_run_id | bigint unsigned | No | - | FK → import_runs.id |
| source_type | varchar(50) | No | - | Source entity type |
| source_id | varchar(255) | No | - | Source ID |
| entity_type | varchar(100) | No | - | Target model class |
| entity_id | bigint unsigned | No | - | Target record ID |
| checksum | varchar(64) | Yes | NULL | Data checksum |
| meta_json | json | Yes | NULL | Metadata |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`import_run_id`)
- INDEX (`entity_type`, `entity_id`)

---

### scan_results
Security scan results.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| scan_id | varchar(36) | No | - | UUID for scan |
| scan_type | varchar(50) | No | - | Type of scan |
| status | varchar(50) | No | pending | pending/running/completed/failed/cancelled |
| severity | varchar(20) | Yes | info | info/low/medium/high/critical |
| findings | json | Yes | NULL | Summary findings |
| metadata | json | Yes | NULL | Scan metadata |
| execution_time_ms | int unsigned | Yes | NULL | Execution time |
| started_at | timestamp | Yes | NULL | Start time |
| completed_at | timestamp | Yes | NULL | Completion time |
| triggered_by | varchar(255) | Yes | NULL | Who triggered |
| error_message | text | Yes | NULL | Error message |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- UNIQUE (`scan_id`)
- INDEX (`scan_type`)
- INDEX (`status`)
- INDEX (`severity`)

---

### scan_findings
Security scan findings.

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | bigint unsigned | No | auto_increment | PK |
| scan_result_id | bigint unsigned | No | - | FK → scan_results.id |
| finding_id | varchar(50) | Yes | NULL | Unique finding ID |
| category | varchar(50) | No | general | Finding category |
| severity | varchar(20) | No | info | info/low/medium/high/critical |
| title | varchar(255) | No | - | Finding title |
| description | text | Yes | NULL | Description |
| file_path | varchar(500) | Yes | NULL | Affected file |
| line_number | int unsigned | Yes | NULL | Line number |
| column_number | int unsigned | Yes | NULL | Column number |
| evidence | text | Yes | NULL | Evidence |
| recommendation | text | Yes | NULL | Fix recommendation |
| references | json | Yes | NULL | Reference links |
| metadata | json | Yes | NULL | Additional data |
| is_resolved | boolean | No | false | Resolved flag |
| resolved_at | timestamp | Yes | NULL | Resolution time |
| resolved_by | varchar(255) | Yes | NULL | Resolved by |
| created_at | timestamp | Yes | NULL | - |
| updated_at | timestamp | Yes | NULL | - |

**Indexes:**
- PRIMARY KEY (`id`)
- INDEX (`scan_result_id`)
- INDEX (`category`)
- INDEX (`severity`)
- INDEX (`is_resolved`)

---

## Foreign Key Relationships

| Table | Column | References | On Delete |
|-------|--------|------------|-----------|
| posts | author_id | users.id | SET NULL |
| post_media | post_id | posts.id | CASCADE |
| gallery_items | source_post_id | posts.id | SET NULL |
| menus | parent_id | menus.id | SET NULL |
| menus | linked_post_id | posts.id | SET NULL |
| audit_logs | user_id | users.id | SET NULL |
| import_mappings | import_run_id | import_runs.id | CASCADE |
| scan_findings | scan_result_id | scan_results.id | CASCADE |

---

## Data Types Summary

| Type | Usage |
|------|-------|
| bigint unsigned | Primary keys, IDs |
| varchar | Strings, codes, names |
| text | Long content, JSON |
| longtext | Rich content (posts) |
| int unsigned | Counts, ordering |
| decimal | Scores, measurements |
| boolean | Flags (is_active, etc.) |
| date | Dates without time |
| time | Time without date |
| timestamp | DateTime with timezone |
| json | Structured data |
