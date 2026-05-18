<?php

return [
    'enabled' => env('UPDATER_ENABLED', false),
    'github_repo' => env('UPDATER_GITHUB_REPO', 'kwanter/web-cms'),
    'github_token' => env('UPDATER_GITHUB_TOKEN'),
    'channel' => env('UPDATER_CHANNEL', 'stable'),
    'driver' => env('UPDATER_DRIVER', 'cpanel'),
    'base_path' => env('UPDATER_BASE_PATH', dirname(base_path())),
    'backend_path' => env('UPDATER_BACKEND_PATH', base_path()),
    'frontend_path' => env('UPDATER_FRONTEND_PATH', dirname(base_path()).'/frontend'),
    'staging_path' => env('UPDATER_STAGING_PATH', storage_path('app/updates/staging')),
    'backup_path' => env('UPDATER_BACKUP_PATH', storage_path('app/updates/backups')),
    'backup_command' => env('UPDATER_BACKUP_COMMAND'),
    'signature_public_key' => env('UPDATER_SIGNATURE_PUBLIC_KEY'),
    'frontend_service' => env('UPDATER_FRONTEND_SERVICE', ''),
    'node_restart_command' => env('UPDATER_NODE_RESTART_COMMAND', ''),
    'queue' => env('UPDATER_QUEUE', 'updates'),
    'download_timeout' => (int) env('UPDATER_DOWNLOAD_TIMEOUT', 300),
    'process_timeout' => (int) env('UPDATER_PROCESS_TIMEOUT', 600),
    'current_version' => env('APP_VERSION', file_exists(base_path('../VERSION')) ? trim((string) file_get_contents(base_path('../VERSION'))) : '0.0.0'),
    'smoke_base_url' => env('UPDATER_SMOKE_BASE_URL', env('APP_URL')),
    'smoke_paths' => array_filter(explode(',', env('UPDATER_SMOKE_PATHS', '/api/v1/health,/admin/login'))),
];
