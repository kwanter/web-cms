# Entity Relationship Diagram

**Generated:** 2026-03-27  
**Format:** Mermaid ER Diagram

---

## Core Entities

```mermaid
erDiagram
    %% Core User Management
    users ||--o{ posts : "authors"
    users ||--o{ audit_logs : "performs"
    
    users {
        bigint id PK
        string nip
        string name
        string role
        string password
        timestamp last_login_at
    }
```

---

## Content Management

```mermaid
erDiagram
    %% Content Hierarchy
    posts ||--o{ post_media : "has"
    posts ||--o{ gallery_items : "sources"
    posts ||--o{ menus : "linked_by"
    
    posts {
        bigint id PK
        string title
        string slug
        text excerpt
        longtext content
        string post_type
        string type_category
        string status
        bigint author_id FK
        string featured_image_path
        string featured_image_disk
        string video_url
        boolean sync_to_gallery
        boolean is_featured
        string seo_title
        text seo_description
        timestamp published_at
        timestamp deleted_at
    }
    
    post_media {
        bigint id PK
        bigint post_id FK
        string media_type
        string title
        string file_path
        string disk
        string embed_url
        text caption
        string alt_text
        string mime_type
        bigint size
        int sort_order
    }
    
    gallery_items {
        bigint id PK
        string title
        string media_type
        string file_path
        string disk
        string thumbnail_path
        string embed_url
        bigint source_post_id FK
        boolean is_featured
        boolean is_active
        timestamp published_at
        int sort_order
    }
    
    menus {
        bigint id PK
        bigint parent_id FK
        string label
        string url
        string target
        string menu_location
        string link_type
        string route_name
        bigint linked_post_id FK
        int sort_order
        boolean is_active
    }
    
    applications {
        bigint id PK
        string name
        string slug
        text description
        string url_link
        string icon_path
        string banner_path
        string disk
        string category
        string location
        int sort_order
        boolean is_active
    }
```

---

## System & Configuration

```mermaid
erDiagram
    settings {
        bigint id PK
        string group
        string key UK
        text value
        boolean is_public
    }
    
    audit_logs {
        bigint id PK
        bigint user_id FK
        string action_type
        string module
        string record_type
        bigint record_id
        string ip_address
        text user_agent
        json changes_json
    }
```

---

## Statistics & Analytics

```mermaid
erDiagram
    case_statistics {
        bigint id PK
        string period
        string case_type
        string classification
        int count
    }
    
    surveys {
        bigint id PK
        string survey_type
        string period
        decimal score
        string link_detail
        text summary
    }
    
    visitor_stats {
        bigint id PK
        date date
        int count
        string type
    }
    
    visitor_events {
        bigint id PK
        string session_hash
        string path
        string ip_address
        text user_agent
        string referer
        timestamp visited_at
    }
```

---

## Integration Entities

```mermaid
erDiagram
    %% Import/Integration
    import_runs ||--o{ import_mappings : "has"
    
    rss_items {
        bigint id PK
        string source_name
        string source_url
        string guid UK
        string title
        string link_url
        text summary
        timestamp published_at
        boolean is_active
    }
    
    youtube_items {
        bigint id PK
        string source_name
        string source_url
        string video_id
        string title
        string watch_url
        string embed_url
        string thumbnail_url
        text summary
        timestamp published_at
        boolean is_active
    }
    
    sipp_schedules {
        bigint id PK
        string external_id
        date hearing_date
        time hearing_time
        string case_number
        text agenda
        string courtroom
        text parties_summary
        string source_url
        json raw_payload
        boolean is_active
    }
    
    integration_runs {
        bigint id PK
        string integration_name
        string source
        string status
        int items_synced
        timestamp started_at
        timestamp finished_at
        text error_message
        json meta_json
    }
    
    import_runs {
        bigint id PK
        string source_type
        string source_path
        string status
        int imported_count
        int skipped_count
        int failed_count
        timestamp started_at
        timestamp finished_at
        text error_message
        json meta_json
    }
    
    import_mappings {
        bigint id PK
        bigint import_run_id FK
        string source_type
        string source_id
        string entity_type
        bigint entity_id
        string checksum
        json meta_json
    }
```

---

## Security Scanning

```mermaid
erDiagram
    %% Security Scanning
    scan_results ||--o{ scan_findings : "contains"
    
    scan_results {
        bigint id PK
        string scan_id UK
        string scan_type
        string status
        string severity
        json findings
        json metadata
        int execution_time_ms
        timestamp started_at
        timestamp completed_at
        string triggered_by
        text error_message
    }
    
    scan_findings {
        bigint id PK
        bigint scan_result_id FK
        string finding_id
        string category
        string severity
        string title
        text description
        string file_path
        int line_number
        int column_number
        text evidence
        text recommendation
        json references
        json metadata
        boolean is_resolved
        timestamp resolved_at
        string resolved_by
    }
```

---

## Complete ER Diagram

```mermaid
erDiagram
    %% Core
    users ||--o{ posts : "authors"
    users ||--o{ audit_logs : "performs"
    
    %% Content
    posts ||--o{ post_media : "has"
    posts ||--o{ gallery_items : "sources"
    posts ||--o{ menus : "linked_by"
    
    %% Self-referential Menu
    menus ||--o{ menus : "parent_of"
    
    %% Import/Integration
    import_runs ||--o{ import_mappings : "has"
    
    %% Security
    scan_results ||--o{ scan_findings : "contains"
    
    users {
        bigint id PK
        string nip
        string name
        string role
        string password
        timestamp last_login_at
    }
    
    posts {
        bigint id PK
        string title
        string slug
        text excerpt
        longtext content
        string post_type
        string type_category
        string status
        bigint author_id FK
        string featured_image_path
        string featured_image_disk
        string video_url
        boolean sync_to_gallery
        boolean is_featured
        string seo_title
        text seo_description
        timestamp published_at
        timestamp deleted_at
    }
    
    post_media {
        bigint id PK
        bigint post_id FK
        string media_type
        string title
        string file_path
        string disk
        string embed_url
        text caption
        string alt_text
        string mime_type
        bigint size
        int sort_order
    }
    
    gallery_items {
        bigint id PK
        string title
        string media_type
        string file_path
        string disk
        string thumbnail_path
        string embed_url
        bigint source_post_id FK
        boolean is_featured
        boolean is_active
        timestamp published_at
        int sort_order
    }
    
    menus {
        bigint id PK
        bigint parent_id FK
        string label
        string url
        string target
        string menu_location
        string link_type
        string route_name
        bigint linked_post_id FK
        int sort_order
        boolean is_active
    }
    
    applications {
        bigint id PK
        string name
        string slug
        text description
        string url_link
        string icon_path
        string banner_path
        string disk
        string category
        string location
        int sort_order
        boolean is_active
    }
    
    settings {
        bigint id PK
        string group
        string key
        text value
        boolean is_public
    }
    
    audit_logs {
        bigint id PK
        bigint user_id FK
        string action_type
        string module
        string record_type
        bigint record_id
        string ip_address
        text user_agent
        json changes_json
    }
    
    case_statistics {
        bigint id PK
        string period
        string case_type
        string classification
        int count
    }
    
    surveys {
        bigint id PK
        string survey_type
        string period
        decimal score
        string link_detail
        text summary
    }
    
    visitor_stats {
        bigint id PK
        date date
        int count
        string type
    }
    
    visitor_events {
        bigint id PK
        string session_hash
        string path
        string ip_address
        text user_agent
        string referer
        timestamp visited_at
    }
    
    rss_items {
        bigint id PK
        string source_name
        string source_url
        string guid
        string title
        string link_url
        text summary
        timestamp published_at
        boolean is_active
    }
    
    youtube_items {
        bigint id PK
        string source_name
        string source_url
        string video_id
        string title
        string watch_url
        string embed_url
        string thumbnail_url
        text summary
        timestamp published_at
        boolean is_active
    }
    
    sipp_schedules {
        bigint id PK
        string external_id
        date hearing_date
        time hearing_time
        string case_number
        text agenda
        string courtroom
        text parties_summary
        string source_url
        json raw_payload
        boolean is_active
    }
    
    integration_runs {
        bigint id PK
        string integration_name
        string source
        string status
        int items_synced
        timestamp started_at
        timestamp finished_at
        text error_message
        json meta_json
    }
    
    import_runs {
        bigint id PK
        string source_type
        string source_path
        string status
        int imported_count
        int skipped_count
        int failed_count
        timestamp started_at
        timestamp finished_at
        text error_message
        json meta_json
    }
    
    import_mappings {
        bigint id PK
        bigint import_run_id FK
        string source_type
        string source_id
        string entity_type
        bigint entity_id
        string checksum
        json meta_json
    }
    
    scan_results {
        bigint id PK
        string scan_id
        string scan_type
        string status
        string severity
        json findings
        json metadata
        int execution_time_ms
        timestamp started_at
        timestamp completed_at
        string triggered_by
        text error_message
    }
    
    scan_findings {
        bigint id PK
        bigint scan_result_id FK
        string finding_id
        string category
        string severity
        string title
        text description
        string file_path
        int line_number
        int column_number
        text evidence
        text recommendation
        json references
        json metadata
        boolean is_resolved
        timestamp resolved_at
        string resolved_by
    }
```

---

## Relationship Summary

### One-to-Many Relationships

| Parent | Child | Foreign Key |
|--------|-------|-------------|
| users | posts | author_id |
| users | audit_logs | user_id |
| posts | post_media | post_id |
| posts | gallery_items | source_post_id |
| posts | menus | linked_post_id |
| menus | menus | parent_id |
| import_runs | import_mappings | import_run_id |
| scan_results | scan_findings | scan_result_id |

### Many-to-Many Relationships
None identified in current schema.

### Self-Referential Relationships
- **menus → menus**: Parent-child menu structure (parent_id)

---

## Entity Groups

### Core (3 entities)
- users
- audit_logs
- settings

### Content Management (4 entities)
- posts
- post_media
- gallery_items
- menus
- applications

### Statistics (4 entities)
- case_statistics
- surveys
- visitor_stats
- visitor_events

### Integrations (6 entities)
- rss_items
- youtube_items
- sipp_schedules
- integration_runs
- import_runs
- import_mappings

### Security (2 entities)
- scan_results
- scan_findings
