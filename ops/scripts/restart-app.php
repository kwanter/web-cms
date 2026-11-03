<?php

declare(strict_types=1);

/**
 * On-demand application restart for the cPanel deployment.
 *
 * The hosting account cannot restart LiteSpeed (the master runs as root and
 * its pid file is invisible inside CageFS), and adding a periodic restart cron
 * would drop in-flight requests for no benefit. This endpoint gives the deploy
 * step an explicit lever instead: it terminates this account's Next.js
 * workers, and LiteSpeed spawns fresh ones — with the freshly extracted
 * `.next` — on the next request.
 *
 * Usage (deploy hook, after the release ZIP has been extracted):
 *
 *     curl -fsS -X POST https://api.pn-tanahgrogot.go.id/ops-restart-app.php \
 *          -H "X-Restart-Token: $(cat ~/.config/web-cms/restart-token)"
 *
 * `?dry_run=1` lists the workers that would be signalled without touching
 * them. Upload the file to `<backend>/public/` and keep the token readable
 * only by the account:
 *
 *     printf '%s' "$(openssl rand -hex 24)" > ~/.restart-app.token
 *     chmod 600 ~/.restart-app.token
 */

header('Content-Type: application/json');

const TOKEN_RELATIVE_PATH = '.restart-app.token';

/**
 * Relative to the account home. A worker is only signalled when its working
 * directory matches one of these exactly, so the endpoint can never reach an
 * unrelated Node process on the shared host.
 */
const APP_ROOTS = [
 'public_html/api.pn-tanahgrogot.go.id',
 'public_html/web-cms/frontend',
 'public_html/new.pn-tanahgrogot.go.id',
];

const SIGNAL_GRACE_MICROSECONDS = 1_500_000;

function accountHome(): string
{
 $home = getenv('HOME');
 if (is_string($home) && $home !== '') {
  return rtrim($home, '/');
 }

 $pw = posix_getpwuid(posix_geteuid());

 return rtrim((string) ($pw['dir'] ?? ''), '/');
}

/** @return list<string> */
function appRoots(): array
{
 $home = accountHome();

 return array_map(static fn(string $relative): string => $home . '/' . $relative, APP_ROOTS);
}

/**
 * Next.js workers owned by this account whose cwd is a known app root.
 *
 * @param  list<string>  $roots
 * @return list<array{pid: int, root: string, cmd: string}>
 */
function appWorkers(array $roots): array
{
 $me = posix_geteuid();
 $self = getmypid();
 $workers = [];

 foreach (glob('/proc/[0-9]*/cmdline') ?: [] as $file) {
  $pid = (int) basename(dirname($file));

  if ($pid === $self) {
   continue;
  }

  $cmd = trim(str_replace("\0", ' ', (string) @file_get_contents($file)));
  if ($cmd === '' || (strpos($cmd, 'next-server') === false && strpos($cmd, 'server.js') === false)) {
   continue;
  }

  $status = (string) @file_get_contents(dirname($file) . '/status');
  if (! preg_match('/^Uid:\s+(\d+)/m', $status, $match) || (int) $match[1] !== $me) {
   continue;
  }

  $cwd = @readlink(dirname($file) . '/cwd');
  if ($cwd === false) {
   continue;
  }

  foreach ($roots as $root) {
   if ($cwd === $root) {
    $workers[] = ['pid' => $pid, 'root' => $root, 'cmd' => substr($cmd, 0, 120)];
    break;
   }
  }
 }

 return $workers;
}

function respond(array $payload, int $status = 200): never
{
 http_response_code($status);
 echo json_encode($payload, JSON_PRETTY_PRINT);
 exit;
}

$tokenPath = accountHome() . '/' . TOKEN_RELATIVE_PATH;
if (! is_file($tokenPath)) {
 respond(['error' => 'restart endpoint is not provisioned (token file missing)'], 503);
}

$expected = trim((string) @file_get_contents($tokenPath));
$presented = (string) ($_SERVER['HTTP_X_RESTART_TOKEN'] ?? '');

if ($expected === '' || ! hash_equals($expected, $presented)) {
 respond(['error' => 'forbidden'], 403);
}

$roots = appRoots();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && ! isset($_GET['dry_run'])) {
 respond(['error' => 'use POST to restart, or GET with ?dry_run=1 to inspect'], 405);
}

$dryRun = isset($_GET['dry_run']);
$targets = appWorkers($roots);
$signalled = [];
$failed = [];

if (! $dryRun) {
 foreach ($targets as $worker) {
  if (posix_kill($worker['pid'], SIGTERM)) {
   $signalled[] = $worker['pid'];
  } else {
   $failed[] = ['pid' => $worker['pid'], 'error' => posix_strerror(posix_get_last_error())];
  }
 }

 usleep(SIGNAL_GRACE_MICROSECONDS);
}

$remaining = appWorkers($roots);

respond([
 'dry_run' => $dryRun,
 'uid' => posix_geteuid(),
 'targets' => array_map(static fn(array $w): array => ['pid' => $w['pid'], 'root' => $w['root']], $targets),
 'signalled' => $signalled,
 'failed' => $failed,
 'remaining' => array_map(static fn(array $w): int => $w['pid'], $remaining),
 'restarted_at' => gmdate('c'),
]);
