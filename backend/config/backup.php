<?php

return [
    // Optional off-host directory for daily backups (database:backup).
    // Unset → local-only backups.
    'off_host_path' => env('BACKUP_OFFHOST_PATH'),

    'retention_days' => (int) env('BACKUP_RETENTION_DAYS', 7),

    // Off-host directory pruning: keep the N newest backup artifacts.
    'off_host_retention_count' => (int) env('BACKUP_OFFHOST_RETENTION_COUNT', 14),

    'mysqldump_binary' => env('MYSQLDUMP_BINARY', 'mysqldump'),

    // Optional off-site push (public HTTPS receiver). Unset → no-op. Push
    // failures never fail the backup — same fail-soft rule as off_host_path.
    'remote_push_url' => env('BACKUP_REMOTE_PUSH_URL'),
    'remote_push_token' => env('BACKUP_REMOTE_PUSH_TOKEN'),

    // When set, artifacts are AES-256-CBC (PBKDF2) encrypted via openssl
    // before push. Keep a copy outside this host — it must survive host loss.
    'remote_passphrase' => env('BACKUP_REMOTE_PASSPHRASE'),

    // Pinged by database:backup on success; "{url}/fail" on failure.
    'heartbeat_url' => env('BACKUP_HEARTBEAT_URL'),

    // Pinged when a queue job fails permanently ("{url}/fail").
    'queue_fail_heartbeat_url' => env('QUEUE_FAIL_HEARTBEAT_URL'),

    // Pinged when an integration sync command completes (rss/youtube/sipp):
    // "{url}/fail" when the command crashes or the SIPP window fully fails.
    'integration_sync_heartbeat_url' => env('INTEGRATION_SYNC_HEARTBEAT_URL'),

    'openssl_binary' => env('OPENSSL_BINARY', 'openssl'),
];
