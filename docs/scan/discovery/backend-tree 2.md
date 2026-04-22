# Backend Directory Tree

**Generated:** 2026-03-27
**Project:** PN Tanah Grogot Web CMS (Laravel 12 + Filament 4)

## Structure (Depth 3, Excluding vendor/node_modules/storage)

```
backend/
├── app/
│   ├── Console/
│   │   └── Commands/
│   ├── Exceptions/
│   │   └── ScanException.php
│   ├── Filament/
│   │   ├── Pages/
│   │   ├── Resources/
│   │   ├── Support/
│   │   └── Widgets/
│   ├── Http/
│   │   └── Controllers/
│   ├── Models/
│   │   ├── Application.php
│   │   ├── AuditLog.php
│   │   ├── CaseStatistic.php
│   │   ├── GalleryItem.php
│   │   ├── ImportMapping.php
│   │   ├── ImportRun.php
│   │   ├── IntegrationRun.php
│   │   ├── Menu.php
│   │   ├── Post.php
│   │   ├── PostMedia.php
│   │   ├── RssItem.php
│   │   ├── ScanFinding.php
│   │   ├── ScanResult.php
│   │   ├── Setting.php
│   │   ├── SippSchedule.php
│   │   ├── Survey.php
│   │   ├── User.php
│   │   ├── VisitorEvent.php
│   │   ├── VisitorStat.php
│   │   └── YoutubeItem.php
│   ├── Observers/
│   │   ├── AuditObserver.php
│   │   └── PostObserver.php
│   ├── Providers/
│   │   ├── AppServiceProvider.php
│   │   └── Filament/
│   ├── Services/
│   │   └── Scan/
│   └── Support/
│       ├── AdminAccess.php
│       ├── AuditLogger.php
│       ├── HomepagePayload.php
│       ├── Imports/
│       └── Integrations/
├── bootstrap/
│   ├── app.php
│   ├── cache/
│   └── providers.php
├── config/
│   ├── app.php
│   ├── auth.php
│   ├── cache.php
│   ├── database.php
│   ├── filesystems.php
│   ├── logging.php
│   ├── mail.php
│   ├── queue.php
│   ├── services.php
│   └── session.php
├── database/
│   ├── database.sqlite
│   ├── factories/
│   │   └── UserFactory.php
│   ├── migrations/
│   │   ├── 0001_01_01_000000_create_users_table.php
│   │   ├── 0001_01_01_000001_create_cache_table.php
│   │   ├── 0001_01_01_000002_create_jobs_table.php
│   │   ├── 2026_03_13_015940_create_posts_table.php
│   │   ├── 2026_03_13_015941_create_applications_table.php
│   │   ├── 2026_03_13_015941_create_gallery_items_table.php
│   │   ├── 2026_03_13_015941_create_menus_table.php
│   │   ├── 2026_03_13_015941_create_post_media_table.php
│   │   ├── 2026_03_13_015942_create_case_statistics_table.php
│   │   ├── 2026_03_13_015942_create_settings_table.php
│   │   ├── 2026_03_13_015942_create_surveys_table.php
│   │   ├── 2026_03_13_015942_create_visitor_events_table.php
│   │   ├── 2026_03_13_015942_create_visitor_stats_table.php
│   │   ├── 2026_03_13_015943_create_audit_logs_table.php
│   │   ├── 2026_03_13_120000_create_rss_items_table.php
│   │   ├── 2026_03_13_120100_create_youtube_items_table.php
│   │   ├── 2026_03_13_120200_create_sipp_schedules_table.php
│   │   ├── 2026_03_13_120300_create_integration_runs_table.php
│   │   ├── 2026_03_13_120400_create_import_runs_table.php
│   │   ├── 2026_03_13_120500_create_import_mappings_table.php
│   │   └── 2026_03_27_000000_create_scan_results_table.php
│   └── seeders/
│       └── DatabaseSeeder.php
├── public/
│   ├── css/
│   │   └── filament/
│   ├── favicon.ico
│   ├── fonts/
│   │   └── filament/
│   ├── index.php
│   ├── js/
│   │   └── filament/
│   ├── robots.txt
│   └── .htaccess
├── resources/
│   ├── css/
│   │   └── app.css
│   ├── js/
│   │   ├── app.js
│   │   └── bootstrap.js
│   └── views/
│       ├── filament/
│       └── welcome.blade.php
├── routes/
│   ├── api.php
│   ├── console.php
│   └── web.php
├── tests/
│   ├── Feature/
│   │   ├── AdminAccessTest.php
│   │   ├── AdminWorkflowTest.php
│   │   ├── BackupCommandTest.php
│   │   ├── ExampleTest.php
│   │   ├── IntegrationSyncTest.php
│   │   ├── PostObserverTest.php
│   │   ├── PreviewApiTest.php
│   │   ├── PublicApiTest.php
│   │   ├── VisitorRollupCommandTest.php
│   │   └── WordPressImportTest.php
│   ├── Unit/
│   │   └── ExampleTest.php
│   └── TestCase.php
├── artisan
├── composer.json
├── composer.lock
├── package.json
├── phpunit.xml
├── README.md
├── vite.config.js
├── web-cms
├── .editorconfig
├── .env
├── .env.example
├── .gitattributes
├── .gitignore
├── .phpunit.result.cache
└── .DS_Store
```

## Key Stats

| Metric | Value |
|--------|-------|
| Models | 18 |
| Migrations | 23 |
| Feature Tests | 10 |
| Unit Tests | 1 |
| Config Files | 10 |
| Routes | api.php, web.php, console.php |
