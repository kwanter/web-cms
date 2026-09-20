<?php

/**
 * Web CMS cPanel 500-recovery runner (NO Terminal / SSH required).
 *
 * Use when the site returns 500 on every route right after an upload —
 * almost always stale bootstrap/cache/*.php or storage/framework/views/*.php
 * from the previous release breaking boot (see ops/CPANEL_DEPLOYMENT.md §15).
 *
 * Step 1 (local, before upload): edit $expectedToken below.
 *   Generate with: openssl rand -hex 24
 *
 * Step 2 (cPanel File Manager): upload this file to
 *   /home/CPANEL_USER/web-cms/backend/public/recover-500.php
 *
 * Step 3 (ONE TIME, from your own machine — a plain browser URL cannot send
 * headers; use curl):
 *   curl -sS -H "X-Bootstrap-Token: YOUR_TOKEN_HERE" \
 *     https://api.pn-tanahgrogot.go.id/recover-500.php
 *
 * Step 4 (after success): DELETE this file via File Manager.
 *   The file also self-deletes on success.
 *
 * What it does, in order — raw filesystem first so it works even when the
 * app cannot boot at all:
 *   1. Deletes stale bootstrap/cache/*.php and storage/framework/views/*.php
 *   2. chmod 0775 on storage/ and bootstrap/cache/
 *   3. Boots Laravel and runs config:clear, route:clear, view:clear,
 *      event:clear, package:discover (best-effort; errors are printed)
 *   4. Prints the last 80 lines of storage/logs/laravel.log for diagnosis
 *   5. Self-deletes on success
 *
 * Security:
 *   - Token via X-Bootstrap-Token header, constant-time compared.
 *   - Refuses to run with the placeholder token.
 *   - No secrets echoed; log output is exception text only.
 *   - Cache-Control: no-store so nothing caches it.
 */
$expectedToken = 'CHANGE_ME_SET_RANDOM_TOKEN_BEFORE_UPLOAD';

// Support both layouts: split-domain (this file in backend/public/) and
// public_html-all-in (this file in public_html/, app root in src/).
$appRoot = is_dir(dirname(__DIR__).'/src') && is_file(dirname(__DIR__).'/src/artisan')
    ? dirname(__DIR__).'/src'
    : dirname(__DIR__);

$self = __FILE__;

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('X-Robots-Tag: noindex, nofollow');

if (PHP_SAPI === 'cli') {
    fwrite(STDERR, "Web CMS 500-recovery is web-only. Run from curl/browser.\n");
    exit(1);
}

if ($expectedToken === '' || $expectedToken === 'CHANGE_ME_SET_RANDOM_TOKEN_BEFORE_UPLOAD') {
    http_response_code(500);
    echo "Refusing to run: edit \$expectedToken in this file before uploading.\n";
    exit;
}

$token = $_SERVER['HTTP_X_BOOTSTRAP_TOKEN'] ?? '';

if (! is_string($token) || ! hash_equals($expectedToken, $token)) {
    http_response_code(403);
    echo "Forbidden\n";
    exit;
}

echo "Web CMS 500-recovery runner\n";
echo "Base: {$appRoot}\n";
echo 'PHP:  '.PHP_BINARY."\n\n";

$failed = false;

// ── 1. Raw filesystem cleanup (works even when Laravel cannot boot) ──────
echo "==> Clearing stale caches (filesystem)\n";

$cachePatterns = [
    $appRoot.'/bootstrap/cache/*.php',
    $appRoot.'/storage/framework/views/*.php',
];

foreach ($cachePatterns as $pattern) {
    foreach (glob($pattern) ?: [] as $file) {
        if (is_file($file)) {
            $deleted = @unlink($file);
            echo '  - '.$file.' ... '.($deleted ? 'deleted' : 'FAILED')."\n";

            if (is_file($file)) {
                $failed = true;
            }
        }
    }
}

// ── 2. Permissions ────────────────────────────────────────────────────────
echo "==> chmod 0775 storage/ + bootstrap/cache\n";

$chmodRoots = [$appRoot.'/storage', $appRoot.'/bootstrap/cache'];

foreach ($chmodRoots as $root) {
    if (! is_dir($root)) {
        continue;
    }

    @chmod($root, 0775);

    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST
    );

    foreach ($iterator as $item) {
        @chmod($item->getPathname(), $item->isDir() ? 0775 : 0664);
    }
}

// ── 3. Best-effort artisan clears (needs a bootable app) ─────────────────
echo "==> Booting Laravel + running clears\n";

try {
    require $appRoot.'/vendor/autoload.php';
    $laravel = require $appRoot.'/bootstrap/app.php';
    $kernel = $laravel->make(\Illuminate\Contracts\Console\Kernel::class);
    $kernel->bootstrap();

    foreach (['config:clear', 'route:clear', 'view:clear', 'event:clear', 'package:discover'] as $command) {
        try {
            $code = \Illuminate\Support\Facades\Artisan::call($command);
            echo '  - '.$command.' => exit '.$code."\n";
            echo \Illuminate\Support\Facades\Artisan::output();
        } catch (\Throwable $e) {
            echo '  - '.$command.' => '.get_class($e).': '.$e->getMessage()."\n";
        }
    }
} catch (\Throwable $e) {
    echo '  ! Laravel boot failed: '.get_class($e).': '.$e->getMessage()."\n";
    echo "  (cache files were still cleared above; reload the site and check the log below)\n";
    $failed = true;
}

// ── 4. Log tail (diagnosis without File Manager downloads) ───────────────
echo "\n==> storage/logs/laravel.log (last 80 lines)\n";

$logFile = $appRoot.'/storage/logs/laravel.log';

if (is_file($logFile)) {
    $lines = file($logFile, FILE_IGNORE_NEW_LINES) ?: [];
    echo implode("\n", array_slice($lines, -80))."\n";
} else {
    echo "(no log file at {$logFile})\n";
}

// ── 5. Self-delete on success ────────────────────────────────────────────
echo "\n";

if ($failed) {
    http_response_code(500);
    echo "PARTIAL. Review the output above, then DELETE this file via File Manager: {$self}\n";
    exit;
}

if (! @unlink($self)) {
    http_response_code(500);
    echo "Recovery finished but self-delete failed; DELETE this file manually: {$self}\n";
    exit;
}

echo "SUCCESS. Caches cleared, permissions fixed. Verify: curl -s -o /dev/null -w '%{http_code}\\n' https://api.pn-tanahgrogot.go.id/api/v1/health\n";
