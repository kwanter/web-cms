<?php

/**
 * Web CMS cPanel Bootstrap Runner
 *
 * Use only when cPanel has NO Terminal / SSH.
 *
 * Step 1 (local, before upload): edit the $expectedToken constant below.
 *   Generate with: openssl rand -hex 24
 *
 * Step 2 (cPanel File Manager): upload this file to
 *   /home/CPANEL_USER/web-cms/backend/public/migrate.php
 *
 * Step 3 (browser, ONE TIME):
 *   https://api.pn-tanahgrogot.go.id/migrate.php (header X-Bootstrap-Token: YOUR_TOKEN_HERE)
 *
 * Step 4 (after success): DELETE this file via File Manager.
 *   The file also self-deletes on success and refuses to run twice.
 *
 * Security:
 *   - Token via X-Bootstrap-Token header, constant-time compared (AUD-35).
 *   - Refuses to run with the default/placeholder token.
 *   - One-shot guard via a marker file in the backend storage dir.
 *   - Sets Cache-Control: no-store so an admin panel never caches it.
 *   - No secrets echoed to the response.
 */
$expectedToken = 'CHANGE_ME_SET_RANDOM_TOKEN_BEFORE_UPLOAD';
// Detect public_html-all-in layout: if migrate.php lives in public_html/ and
// src/artisan exists, the Laravel app root is the src/ subdirectory.
$appRoot = is_dir(dirname(__DIR__).'/src') && is_file(dirname(__DIR__).'/src/artisan')
    ? dirname(__DIR__).'/src'
    : dirname(__DIR__);

$basePath = $appRoot;
$lockFile = $appRoot.'/storage/app/updates/.bootstrap-ran';
$self = __FILE__;

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('X-Robots-Tag: noindex, nofollow');

if (PHP_SAPI === 'cli') {
    fwrite(STDERR, "Web CMS bootstrap is web-only. Run from a browser.\n");
    exit(1);
}

if ($expectedToken === '' || $expectedToken === 'CHANGE_ME_SET_RANDOM_TOKEN_BEFORE_UPLOAD') {
    http_response_code(500);
    echo "Refusing to run: edit \$expectedToken in this file before uploading.\n";
    exit;
}

// AUD-35: token arrives via header, never the query string (query tokens
// land in access logs + Referer).
$token = $_SERVER['HTTP_X_BOOTSTRAP_TOKEN'] ?? '';

if (! is_string($token) || ! hash_equals($expectedToken, $token)) {
    http_response_code(403);
    echo "Forbidden\n";
    exit;
}

if (is_file($lockFile)) {
    http_response_code(409);
    echo 'Bootstrap already ran on '
        .htmlspecialchars((string) file_get_contents($lockFile), ENT_QUOTES)
        .". Delete this file and the lock file to re-run.\n";
    exit;
}

$artisan = $basePath.'/artisan';

if (! is_file($artisan)) {
    http_response_code(500);
    echo "artisan not found at {$artisan}\n";
    exit;
}

chdir($basePath);

$commands = [
    ['key:generate', '--force'],
    ['down'],
    ['migrate', '--force'],
    // AUD-35: no db:seed in the bootstrap path — seeding ships known
    // credentials (see DatabaseSeeder). Create accounts manually instead.
    ['config:cache'],
    ['route:cache'],
    ['view:cache'],
    ['event:cache'],
    ['up'],
];

$nonFatal = [
    'down' => true,
    'event:cache' => true,
    'up' => true,
];

// Run commands in-process: cPanel disables proc_open, so shelling
// `php artisan` here would fail on exactly the hosts this runner exists
// for. Artisan::call() needs no subprocess.
require $basePath.'/vendor/autoload.php';
$laravel = require $basePath.'/bootstrap/app.php';
$kernel = $laravel->make(\Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

$failed = false;

echo "Web CMS Bootstrap Runner\n";
echo "Base: {$basePath}\n";
echo "PHP:  ".PHP_BINARY."\n\n";

foreach ($commands as $argv) {
    $name = $argv[0];
    $label = implode(' ', $argv);
    echo "==> php artisan {$label}\n";

    $options = [];
    foreach (array_slice($argv, 1) as $flag) {
        $options[ltrim($flag, '-')] = true;
    }

    try {
        $code = \Illuminate\Support\Facades\Artisan::call($name, $options);
        echo \Illuminate\Support\Facades\Artisan::output();
    } catch (\Throwable $e) {
        $code = 1;
        echo get_class($e).': '.$e->getMessage()."\n";
    }
    echo "Exit: {$code}\n\n";

    if ($code !== 0 && empty($nonFatal[$name])) {
        $failed = true;
        break;
    }
}

if ($failed) {
    http_response_code(500);
    echo "FAILED. Fix the error above, then re-run after deleting {$lockFile} and this file.\n";
    exit;
}

@mkdir(dirname($lockFile), 0775, true);
@file_put_contents($lockFile, gmdate('c'));

// AUD-35: hard-fail if the self-delete fails — a lingering runner with an
// embedded token is a credential exposure, not a convenience problem.
if (! @unlink($self)) {
    http_response_code(500);
    echo "FAILED. Bootstrap finished but self-delete failed; remove {$self} manually.\n";
    exit;
}

echo "SUCCESS. Bootstrap finished.\n";
echo "If this file is still present, DELETE it now: {$self}\n";
echo "Restart Node.js App from cPanel UI.\n";
echo "One-shot lock written to: {$lockFile}\n";
