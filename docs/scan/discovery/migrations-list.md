# Database Migrations List

**Generated:** 2026-03-27  
**Total Migrations:** 22

## Migration Files

| # | Filename | Date | Size |
|---|----------|------|------|
| 1 | `0001_01_01_000000_create_users_table.php` | 0001-01-01 | 1,552 bytes |
| 2 | `0001_01_01_000001_create_cache_table.php` | 0001-01-01 | 867 bytes |
| 3 | `0001_01_01_000002_create_jobs_table.php` | 0001-01-01 | 1,873 bytes |
| 4 | `2026_03_13_015940_create_posts_table.php` | 2026-03-13 | 1,733 bytes |
| 5 | `2026_03_13_015941_create_applications_table.php` | 2026-03-13 | 1,198 bytes |
| 6 | `2026_03_13_015941_create_gallery_items_table.php` | 2026-03-13 | 1,239 bytes |
| 7 | `2026_03_13_015941_create_menus_table.php` | 2026-03-13 | 1,221 bytes |
| 8 | `2026_03_13_015941_create_post_media_table.php` | 2026-03-13 | 1,202 bytes |
| 9 | `2026_03_13_015942_create_case_statistics_table.php` | 2026-03-13 | 804 bytes |
| 10 | `2026_03_13_015942_create_settings_table.php` | 2026-03-13 | 743 bytes |
| 11 | `2026_03_13_015942_create_surveys_table.php` | 2026-03-13 | 849 bytes |
| 12 | `2026_03_13_015942_create_visitor_events_table.php` | 2026-03-13 | 849 bytes |
| 13 | `2026_03_13_015942_create_visitor_stats_table.php` | 2026-03-13 | 769 bytes |
| 14 | `2026_03_13_015943_create_audit_logs_table.php` | 2026-03-13 | 1,049 bytes |
| 15 | `2026_03_13_120000_create_rss_items_table.php` | 2026-03-13 | 824 bytes |
| 16 | `2026_03_13_120100_create_youtube_items_table.php` | 2026-03-13 | 947 bytes |
| 17 | `2026_03_13_120200_create_sipp_schedules_table.php` | 2026-03-13 | 979 bytes |
| 18 | `2026_03_13_120300_create_integration_runs_table.php` | 2026-03-13 | 887 bytes |
| 19 | `2026_03_13_120400_create_import_runs_table.php` | 2026-03-13 | 998 bytes |
| 20 | `2026_03_13_120500_create_import_mappings_table.php` | 2026-03-13 | 923 bytes |
| 21 | `2026_03_27_000000_create_scan_results_table.php` | 2026-03-27 | 2,494 bytes |

## Migration Categories

### Laravel Core (3)
- `users` - User authentication
- `cache` - Cache storage
- `jobs` - Queue jobs

### Content Management (5)
- `posts` - Blog posts/articles
- `post_media` - Media attachments for posts
- `gallery_items` - Gallery/media items
- `menus` - Navigation menus
- `applications` - App listings

### Statistics & Analytics (4)
- `case_statistics` - Case statistics
- `surveys` - Survey results
- `visitor_stats` - Visitor statistics
- `visitor_events` - Visitor event tracking

### System & Admin (3)
- `settings` - Application settings
- `audit_logs` - Audit trail
- `users` (extends core)

### Integrations (6)
- `rss_items` - RSS feed items
- `youtube_items` - YouTube video items
- `sipp_schedules` - SIPP hearing schedules
- `integration_runs` - Integration sync runs
- `import_runs` - Import job tracking
- `import_mappings` - Import entity mappings

### Security Scanning (1)
- `scan_results` - Security scan results (latest addition)
