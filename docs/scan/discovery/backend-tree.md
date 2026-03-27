# Backend Directory Tree

**Generated**: 2026-03-27
**Project**: PN Tanah Grogot Web CMS (Laravel 12 + Filament 4)

## Structure (3 levels, excluding vendor/storage/cache)

```
backend/
├── app/
│   ├── Console/Commands/         # Artisan commands (sync, backup, import)
│   ├── Filament/
│   │   ├── Pages/                # Custom Filament pages (Login, etc.)
│   │   ├── Resources/            # Filament CRUD resources
│   │   ├── Support/              # Filament helpers
│   │   └── Widgets/              # Dashboard widgets
│   ├── Http/
│   │   └── Controllers/
│   │       └── Api/V1/Public/    # 13 public API controllers
│   ├── Models/                   # 18 Eloquent models
│   ├── Observers/                # AuditObserver, PostObserver
│   ├── Providers/                # AppServiceProvider, Filament/
│   └── Support/
│       ├── Imports/              # WordPress import logic
│       ├── Integrations/         # RSS, YouTube, SIPP sync services
│       ├── AdminAccess.php
│       ├── AuditLogger.php
│       └── HomepagePayload.php
├── bootstrap/
│   ├── app.php
│   └── providers.php
├── config/                       # 10 config files (auth, app, database, etc.)
├── database/
│   ├── factories/                # UserFactory only
│   ├── migrations/               # 20 migration files
│   └── seeders/                  # DatabaseSeeder only
├── public/                       # Web root (Filament assets, .htaccess)
├── resources/
│   ├── css/app.css
│   ├── js/app.js, bootstrap.js
│   └── views/                    # welcome.blade.php, filament/
├── routes/
│   ├── api.php                   # 14 public API routes
│   ├── console.php
│   └── web.php
├── tests/
│   ├── Feature/                  # 10 feature tests
│   └── Unit/                     # 1 unit test (ExampleTest)
├── .editorconfig
├── .env / .env.example
├── .gitignore
├── artisan
├── composer.json
├── package.json
├── phpunit.xml
└── vite.config.js
```

## Key Stats

| Metric | Value |
|--------|-------|
| Models | 18 |
| API Controllers | 13 |
| API Routes | 14 (13 GET + 1 POST) |
| Migrations | 20 |
| Feature Tests | 10 |
| Unit Tests | 1 |
| Filament Resources | TBD (in Phase 2) |
| Artisan Commands | TBD (timeout during discovery) |
