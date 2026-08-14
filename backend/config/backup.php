<?php

return [
    // Optional off-host directory for daily backups (database:backup).
    // Unset → local-only backups.
    'off_host_path' => env('BACKUP_OFFHOST_PATH'),

    'retention_days' => (int) env('BACKUP_RETENTION_DAYS', 7),

    // Off-host directory pruning: keep the N newest backup artifacts.
    'off_host_retention_count' => (int) env('BACKUP_OFFHOST_RETENTION_COUNT', 14),

    'mysqldump_binary' => env('MYSQLDUMP_BINARY', 'mysqldump'),
];
