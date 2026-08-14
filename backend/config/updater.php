<?php

return [
    'enabled' => env('UPDATER_ENABLED', false),
    // Legacy in-place (V1) install/rollback gate. Default false since
    // 2026-08-14 (B2): V2 is the only supported deployment path; V1 deletion
    // (B3) is gated on the staging drill in ops/UPDATE-SYSTEM.md Appendix A.
    // Re-enable temporarily with UPDATER_LEGACY_ENABLED=true only per that
    // drill's failure procedure.
    'legacy_enabled' => env('UPDATER_LEGACY_ENABLED', false),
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
    'frontend_service' => env('UPDATER_FRONTEND_SERVICE', ''),
    'node_restart_command' => env('UPDATER_NODE_RESTART_COMMAND', ''),
    'queue' => env('UPDATER_QUEUE', 'updates'),
    'download_timeout' => (int) env('UPDATER_DOWNLOAD_TIMEOUT', 300),
    'process_timeout' => (int) env('UPDATER_PROCESS_TIMEOUT', 600),

    /*
    |--------------------------------------------------------------------------
    | Release authenticity (Ed25519 signature verification)
    |--------------------------------------------------------------------------
    |
    | The updater downloads tar.gz artifacts from GitHub releases. SHA-256
    | verifies integrity (bytes match), but not authenticity (bytes are yours).
    | This Ed25519 public key verifies that the artifact was signed with the
    | matching private key held in GitHub Actions secrets.
    |
    | REQUIRED when UPDATER_ENABLED=true — an empty key fails closed (the
    | updater refuses checksum-only verification). Empty is permitted only
    | when the updater is disabled. When set, signature verification is
    | MANDATORY — fail closed on mismatch.
    |
    | Generate a keypair:
    |   php -r '
    |     $kp = sodium_crypto_sign_keypair();
    |     echo "UPDATER_SIGNING_PRIVATE_KEY=" . base64_encode(sodium_crypto_sign_secretkey($kp)) . "\n";
    |     echo "UPDATER_RELEASE_SIGNING_PUBLIC_KEY=" . base64_encode(sodium_crypto_sign_publickey($kp)) . "\n";
    |   '
    */
    'release_signing_public_key' => env('UPDATER_RELEASE_SIGNING_PUBLIC_KEY', ''),
    'current_version' => env('APP_VERSION', file_exists(base_path('../VERSION')) ? trim((string) file_get_contents(base_path('../VERSION'))) : '0.0.0'),
    'smoke_base_url' => env('UPDATER_SMOKE_BASE_URL', env('APP_URL')),
    'smoke_paths' => array_filter(explode(',', env('UPDATER_SMOKE_PATHS', '/api/v1/health,/admin/login'))),

    /*
    |--------------------------------------------------------------------------
    | Updater v2 external control plane (foundation only)
    |--------------------------------------------------------------------------
    |
    | These values configure the external, layout-aware control root used by
    | the updater-v2 deployment authority for token claims, the process-bound
    | global flock, durable journals, immutable directory identities, and
    | recovery markers. The canonicalized control root must be mode 0700 and
    | live outside every live/stage/snapshot/quarantine tree, Laravel storage,
    | PUBLIC_DISK_ROOT, and any web-accessible root.
    |
    | v2_enabled defaults to true since 2026-08-14 (B2); combined protocol-2
    | release packages and the cutover control plane (CutoverControl /
    | CutoverNonceController / BootstrapService / bootstrap-v1.php runner)
    | consume these values when enabled.
    |
    | Fixed lock order, lease, and deadline mirror the governing tech plan:
    | external flock -> v2 cache lock (120s lease) -> SystemUpdate row lock,
    | with mutation permitted only inside a 45s deadline after preflight.
    */
    'control_root' => env('UPDATER_CONTROL_ROOT'),

    'v2_enabled' => env('UPDATER_V2_ENABLED', true),

    // Single shared mutation lock used by v2 AND legacy. Not separately
    // configurable under two names so the two paths can never diverge.
    'mutation_lock' => env('UPDATER_MUTATION_LOCK', env('UPDATER_LEGACY_CACHE_LOCK', 'system-update')),
    'mutation_lock_lease_seconds' => (int) env('UPDATER_MUTATION_LOCK_LEASE_SECONDS', 1800),
    'mutation_lock_block_seconds' => (int) env('UPDATER_MUTATION_LOCK_BLOCK_SECONDS', 10),

    'v2' => [
        'cache_lock' => env('UPDATER_V2_CACHE_LOCK', 'system-update-v2'),
        'cache_lease_seconds' => (int) env('UPDATER_V2_CACHE_LEASE_SECONDS', 120),
        'mutation_deadline_seconds' => (int) env('UPDATER_V2_MUTATION_DEADLINE_SECONDS', 45),
        'global_lock_name' => env('UPDATER_V2_GLOBAL_LOCK_NAME', 'global.lock'),
        'identity_marker' => env('UPDATER_V2_IDENTITY_MARKER', '.updater-v2-identity.json'),
        'journal_prefix' => env('UPDATER_V2_JOURNAL_PREFIX', 'entry'),
        // Public-html layout only: absolute sibling directory outside public_html
        // that holds complete stage/snapshot/quarantine release trees. When empty,
        // the foundation defaults to <parent-of-public_html>/.web-cms-releases so
        // vendor trees are never web-addressable. Split-domain ignores this and
        // keeps the backend-parent .updater-v2 namespace.
        'release_root' => env('UPDATER_V2_RELEASE_ROOT'),
        'control_root_mode' => 0700,
        // Fixed subdirectory names under the control root. Not operator-configurable:
        // ensure(), assertEntriesSafe(), and every accessor must use the same names.
        'subdir' => [
            'locks' => 'locks',
            'inbox' => 'inbox',
            'tokens' => 'tokens',
            'journal' => 'journal',
            'identities' => 'identities',
            'recovery' => 'recovery',
        ],
        // Legacy in-place updater interop: when v2 acquires authority there must
        // be no queued/running legacy SystemUpdate and no held legacy cache lock.
        // The legacy lock lease is intentionally long (matches RunSystemUpdate's
        // 1800s) so post-first-rename finish/compensation cannot admit a legacy
        // writer after the short 120s v2 hint lease expires.
        // Backward-compat aliases — all resolve to the single shared mutation lock.
        'legacy_cache_lock' => env('UPDATER_MUTATION_LOCK', env('UPDATER_LEGACY_CACHE_LOCK', 'system-update')),
        // Structural split: download/dispatch uses a different lock than Phase B mutation.
        'dispatch_lock' => env('UPDATER_V2_DISPATCH_LOCK', 'system-update-dispatch'),
        'dispatch_lock_lease_seconds' => (int) env('UPDATER_V2_DISPATCH_LOCK_LEASE_SECONDS', 1800),
        'mutation_legacy_lock' => env('UPDATER_MUTATION_LOCK', env('UPDATER_LEGACY_CACHE_LOCK', 'system-update')),
        'mutation_legacy_lease_seconds' => (int) env('UPDATER_MUTATION_LOCK_LEASE_SECONDS', 1800),
        'legacy_cache_lease_seconds' => (int) env('UPDATER_MUTATION_LOCK_LEASE_SECONDS', 1800),
        'legacy_active_statuses' => [
            'queued', 'downloading', 'verifying', 'backing_up', 'installing', 'smoke_testing',
            // v2 lifecycle statuses that also exclude concurrent legacy work
            'staging_backend', 'staging_frontend', 'awaiting_cutover_nonce', 'activating_backend',
            'awaiting_node_restart', 'awaiting_frontend_stop', 'activating_frontend',
            'awaiting_frontend_start', 'awaiting_rollback_stop', 'rolling_back_frontend',
            'awaiting_rollback_start', 'rollback_smoke_testing', 'cutover_recovery_required',
        ],
        // Combined packages that declare requires_updater_protocol >= this value
        // must only proceed when v2_enabled is true. Without capability they fail
        // closed before extraction or live mutation.
        'required_protocol' => (int) env('UPDATER_V2_REQUIRED_PROTOCOL', 2),
        // Direct-origin probe used only as a positive veto during activation.
        // A failed probe is diagnostic and never authorizes cutover.
        'liveness_url' => env('UPDATER_V2_LIVENESS_URL'),
        'liveness_timeout_seconds' => (int) env('UPDATER_V2_LIVENESS_TIMEOUT_SECONDS', 3),
        'backend_probe_url' => env('UPDATER_V2_BACKEND_PROBE_URL'),
        'backend_probe_timeout_seconds' => (int) env('UPDATER_V2_BACKEND_PROBE_TIMEOUT_SECONDS', 5),
        'backend_probe_skip_remote' => env('UPDATER_V2_BACKEND_PROBE_SKIP_REMOTE', false),
        // Files that must exist inside a staged frontend tree before activation.
        'frontend_required_files' => array_values(array_filter(array_map(
            'trim',
            explode(',', (string) env(
                'UPDATER_V2_FRONTEND_REQUIRED_FILES',
                'package.json,BUILD_ID,.next/BUILD_ID,server.js',
            )),
        ))),
        // Relative path of the Full Route Cache ownership tree under the staged frontend.
        'frontend_route_cache_path' => env('UPDATER_V2_FRONTEND_ROUTE_CACHE_PATH', '.next/server/app'),
        // Optional Node process ownership contract for .next/server/app.
        // When set, staging/verification require matching uid/gid (cPanel Node user).
        'node_uid' => env('UPDATER_V2_NODE_UID'),
        'node_gid' => env('UPDATER_V2_NODE_GID'),
        'verify_homepage_path' => env('UPDATER_V2_VERIFY_HOMEPAGE_PATH', '/'),
        // Required non-empty content marker for homepage verification (production).
        'verify_homepage_content_marker' => env('UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER', ''),
        'verify_static_asset_path' => env('UPDATER_V2_VERIFY_STATIC_ASSET_PATH', '/favicon.ico'),
        // Test-only remote verification bypass. Rejected outside app()->environment('testing').
        'verify_skip_remote' => env('UPDATER_V2_VERIFY_SKIP_REMOTE', false),
    ],

    // Backend bootstrap (T08) configuration.
    'bootstrap' => [
        // Single one-time token required by the browser runner. Operator seeds
        // the SHA-256 digest in the control root; the plaintext lives only in
        // the operator's head and is submitted via HTTPS POST body.
        'token_min_bytes' => (int) env('UPDATER_V2_BOOTSTRAP_TOKEN_MIN_BYTES', 32),
        // Required file inventory size sanity floor (rejects empty/stub manifests).
        'min_file_inventory' => (int) env('UPDATER_V2_BOOTSTRAP_MIN_INVENTORY', 10),
        // Public-html layout: the runner uploads to public_html/bootstrap-v1.php;
        // split-domain: backend/public/bootstrap-v1.php. The runner self-deletes
        // after a successful install. Source ships at backend/recovery/bootstrap-v1.php
        // (see ops/UPDATE-SYSTEM.md → Recovery Runner); the upload target is
        // layout-derived (LayoutMap::runnerPath), not env-configurable.
        'require_same_filesystem' => env('UPDATER_V2_BOOTSTRAP_REQUIRE_SAME_FS', true),
        // Disk-space headroom multiplier (free space >= tree size * multiplier).
        'disk_headroom_multiplier' => (int) env('UPDATER_V2_BOOTSTRAP_DISK_HEADROOM', 2),
    ],

    // Nonce authority configuration.
    'nonce' => [
        // Dedicated HMAC key for session binding. No APP_KEY fallback.
        // Generate with: php artisan tinker --execute="echo bin2hex(random_bytes(32));"
        'session_hmac_key' => env('UPDATER_V2_NONCE_SESSION_HMAC_KEY'),
        // Shared cache store for atomic fixed-window rate-limit counters.
        // Must be database-backed in production (database, redis, memcached, dynamodb).
        'cache_store' => env('UPDATER_V2_NONCE_CACHE_STORE', env('CACHE_STORE', 'array')),
        // Whether to require nonce for activate/rollback in testing env.
        'require_in_testing' => env('UPDATER_V2_NONCE_REQUIRE_IN_TESTING', false),
    ],

];
