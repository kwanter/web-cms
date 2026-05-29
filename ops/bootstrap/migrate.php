<?php
/**
 * Web CMS cPanel Bootstrap Runner
 *
 * Use only when cPanel has NO Terminal / SSH.
 * Upload to: /home/CPANEL_USER/web-cms/backend/public/migrate.php
 * Open once: https://api.pn-tanahgrogot.go.id/migrate.php?token=CHANGE_ME
 * DELETE IMMEDIATELY after success.
 */

$expectedToken = 'CHANGE_ME_SET_RANDOM_TOKEN_BEFORE_UPLOAD';
$token = $_GET['token'] ?? '';

header('Content-Type: text/plain; charset=utf-8');

if (!hash_equals($expectedToken, $token)) {
    http_response_code(403);
    echo "Forbidden\n";
    exit;
}

$basePath = dirname(__DIR__);
$artisan = $basePath . '/artisan';

if (!is_file($artisan)) {
    http_response_code(500);
    echo "artisan not found at {$artisan}\n";
    exit;
}

chdir($basePath);

$commands = [
    'key:generate --force',
    'down',
    'migrate --force',
    'db:seed --force',
    'config:cache',
    'route:cache',
    'view:cache',
    'event:cache',
    'storage:link',
    'up',
];

$php = PHP_BINARY ?: 'php';
$failed = false;

echo "Web CMS Bootstrap Runner\n";
echo "Base: {$basePath}\n";
echo "PHP: {$php}\n\n";

foreach ($commands as $command) {
    echo "==> php artisan {$command}\n";

    $full = escapeshellcmd($php) . ' ' . escapeshellarg($artisan) . ' ' . $command . ' 2>&1';
    $output = [];
    $code = 0;
    exec($full, $output, $code);

    echo implode("\n", $output) . "\n";
    echo "Exit: {$code}\n\n";

    // These are allowed to fail on restrictive shared hosts.
    $nonFatal = [
        'down',
        'event:cache',
        'storage:link',
        'up',
    ];

    $name = explode(' ', $command)[0];
    if ($code !== 0 && !in_array($name, $nonFatal, true)) {
        $failed = true;
        break;
    }
}

if ($failed) {
    http_response_code(500);
    echo "FAILED. Fix error above, then rerun. Do NOT leave this file public.\n";
    exit;
}

// Best-effort self-delete. If it fails, delete manually via File Manager.
$self = __FILE__;
@unlink($self);

echo "SUCCESS. Bootstrap finished.\n";
echo "If this file still exists, DELETE it now: {$self}\n";
echo "Restart Node.js App from cPanel UI.\n";
