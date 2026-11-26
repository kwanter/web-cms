<?php

/**
 * Backend Bootstrap Runner v1 — Self-Contained No-Terminal Installer.
 *
 * This is the one-time browser runner that an operator uploads via cPanel
 * File Manager and invokes once over HTTPS POST. It performs a complete
 * backend tree install (or rollback) when Laravel is not yet available
 * on the server, and self-deletes after a successful install.
 *
 * Security model:
 *   - Token-protected: high-entropy operator-configured token in POST body,
 *     never in URL/query string.
 *   - Constant-time token comparison; exclusive claim marker ensures exactly
 *     one claimant across concurrent POSTs.
 *   - All durable state written to the external control root (mode 0700).
 *   - Mutations journaled durably before and after each rename.
 *   - On interruption before mutation: live backend untouched.
 *   - On second-rename failure: compensating rename or recovery marker.
 *
 * Usage:
 *   POST to /bootstrap-v1.php with form-data:
 *     mode=install or mode=rollback
 *     token=<high-entropy token>
 *     operation_id=<bootstrap operation id>
 *
 *   The operation id and token must match a previously-armed record in the
 *   control root's tokens/ subdirectory.
 *
 * @noinspection ALL
 */

declare(strict_types=1);

// =============================================================================
// CONSTANTS
// =============================================================================

const RUNNER_VERSION = '1.0.0';
const BOOTSTRAP_PROTOCOL = 1;
const MIN_PHP_VERSION = '8.2.0';
const REQUIRED_DISK_MULTIPLIER = 2;
const TOKEN_MIN_BYTES = 32;
const MAX_FAILED_ATTEMPTS = 5;
const CONTROL_ROOT_MODE = 0700;
const SUBDIRS = ['locks', 'inbox', 'tokens', 'journal', 'identities', 'recovery'];

// =============================================================================
// FATAL GUARD
// =============================================================================

if (PHP_SAPI === 'cli') {
    fwrite(STDERR, "bootstrap-v1 must be invoked via HTTP POST.\n");
    exit(1);
}

if (PHP_VERSION_ID < 80200) {
    http_response_code(500);
    echo 'PHP >= 8.2 required; this server has '.PHP_VERSION."\n";
    exit;
}

// Only POST is accepted.
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    echo "Method not allowed; use POST.\n";
    exit;
}

// Token must come from POST body, never query string.
if (! empty($_SERVER['QUERY_STRING'])) {
    http_response_code(400);
    echo "Query string must be empty; submit all parameters via POST body.\n";
    exit;
}

require_control_root_env();
$controlRoot = rtrim((string) ($_ENV['UPDATER_CONTROL_ROOT'] ?? ''), '/');
if ($controlRoot === '' || ! is_dir($controlRoot)) {
    http_response_code(500);
    echo "UPDATER_CONTROL_ROOT is not configured or does not exist.\n";
    exit;
}

if (function_exists('proc_open') === false) {
    http_response_code(500);
    echo "proc_open is required for post-bootstrap cache regeneration.\n";
    exit;
}

// =============================================================================
// INPUT
// =============================================================================

$mode = strtolower(trim((string) ($_POST['mode'] ?? '')));
$token = (string) ($_POST['token'] ?? '');
$operationId = trim((string) ($_POST['operation_id'] ?? ''));

if (! in_array($mode, ['install', 'rollback'], true)) {
    http_response_code(400);
    echo "mode must be 'install' or 'rollback'.\n";
    exit;
}

if ($token === '' || strlen($token) < TOKEN_MIN_BYTES) {
    http_response_code(400);
    echo 'token must be provided and at least '.TOKEN_MIN_BYTES." characters.\n";
    exit;
}

if ($operationId === '' || ! preg_match('/^[A-Za-z0-9._-]{1,128}$/', $operationId)) {
    http_response_code(400);
    echo "operation_id must be 1-128 characters matching [A-Za-z0-9._-].\n";
    exit;
}

// =============================================================================
// CONTROL ROOT
// =============================================================================

$paths = resolve_paths();
$atomicFile = make_atomic_file();
$controlRootObj = make_control_root($controlRoot, $paths);

// Ensure control root + subdirs exist with 0700.
try {
    $controlRootObj->ensure();
} catch (RuntimeException $e) {
    http_response_code(500);
    echo 'Control root initialization failed: '.$e->getMessage()."\n";
    exit;
}

// =============================================================================
// TOKEN CLAIM
// =============================================================================

$tokenClaim = make_token_claim($controlRoot, $paths);
$tokenRecord = $tokenClaim->record($operationId);

if ($tokenRecord === null) {
    http_response_code(400);
    echo "Token not armed for operation {$operationId}; seed a token first.\n";
    exit;
}

$state = $tokenRecord['state'] ?? null;
$expectedDigest = (string) ($tokenRecord['expected_digest'] ?? '');
$bindings = (array) ($tokenRecord['bindings'] ?? []);

if ($expectedDigest === '') {
    http_response_code(400);
    echo "Token record missing digest for operation {$operationId}.\n";
    exit;
}

$submittedDigest = hash('sha256', $token);

if ($state !== 'seeded') {
    http_response_code(409);
    echo "Token for operation {$operationId} is in state {$state}; cannot claim.\n";
    exit;
}

$markerPath = $controlRoot.'/tokens/'.$operationId.'.json.claim';
$marker = @fopen($markerPath, 'xb');

if ($marker === false) {
    http_response_code(409);
    echo "Token for operation {$operationId} is already claimed by a concurrent request.\n";
    exit;
}

if (fflush($marker) === false || fsync($marker) === false) {
    fclose($marker);
    @unlink($markerPath);
    http_response_code(500);
    echo "Unable to persist token claim marker.\n";
    exit;
}

fclose($marker);

if (! hash_equals($expectedDigest, $submittedDigest)) {
    @unlink($markerPath);
    $tokenClaim->record_failed_attempt($operationId, MAX_FAILED_ATTEMPTS);
    http_response_code(403);
    echo "Invalid recovery credentials.\n";
    exit;
}

$tokenClaim->transition_seeded_to_claimed($operationId);

/**
 * AUD-28: bind the on-disk extracted tree to the checksum-verified ZIP.
 * Every non-directory entry must exist on disk with an identical SHA-256.
 * Best-effort when the zip extension is unavailable (containment + the
 * detached checksum still apply).
 */
function verify_tree_against_zip(string $zipPath, string $treeRoot): void
{
    if (! class_exists('ZipArchive')) {
        return;
    }

    $zip = new ZipArchive;

    if ($zip->open($zipPath) !== true) {
        throw new RuntimeException('Unable to open bootstrap.zip for tree verification.');
    }

    try {
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if ($name === false || str_ends_with($name, '/')) {
                continue;
            }
            $expected = hash('sha256', (string) $zip->getFromIndex($i));
            $diskPath = $treeRoot.'/'.$name;
            if (! is_file($diskPath) || hash_file('sha256', $diskPath) !== $expected) {
                throw new RuntimeException("Extracted tree does not match bootstrap.zip: {$name}");
            }
        }
    } finally {
        $zip->close();
    }
}

// =============================================================================
// LAYOUT + MODE-DEPENDENT SETUP
// =============================================================================

try {
    $layout = resolve_layout($controlRoot, $paths, $bindings);
    $backendPath = $layout['backend_path'];
    $frontendPath = $layout['frontend_path'];
    $parent = dirname($backendPath);
    $mediaIsInTree = ($layout['layout_type'] === 'split-domain');
    $mediaPath = $mediaIsInTree
        ? $backendPath.'/public/storage'
        : dirname($backendPath, 1).'/storage';

    // Preflight
    if ($mode === 'install') {
        // AUD-28: the operator-provided tree and the verified ZIP must both
        // live under one fixed uploads root — never an arbitrary server path.
        $uploadsRoot = dirname(__DIR__).'/bootstrap-uploads';
        $uploadsReal = realpath($uploadsRoot);
        if ($uploadsReal === false || ! is_dir($uploadsReal)) {
            throw new RuntimeException("bootstrap uploads root missing: {$uploadsRoot}");
        }

        $extractedPath = (string) ($_POST['extracted_path'] ?? '');
        $extractedReal = realpath($extractedPath);
        if ($extractedReal === false || ! is_dir($extractedReal)
            || ! str_starts_with($extractedReal.DIRECTORY_SEPARATOR, rtrim($uploadsReal, '/').DIRECTORY_SEPARATOR)) {
            throw new RuntimeException("extracted_path must be an existing directory inside {$uploadsRoot}.");
        }

        $zipPath = $uploadsReal.'/bootstrap.zip';
        if (! is_file($zipPath)) {
            throw new RuntimeException("bootstrap.zip not found in {$uploadsRoot}.");
        }

        $manifestPath = $extractedReal.'/bootstrap-manifest.json';
        if (! is_file($manifestPath)) {
            throw new RuntimeException("bootstrap-manifest.json not found in extracted tree: {$manifestPath}");
        }

        $manifest = json_decode((string) file_get_contents($manifestPath), true, 512, JSON_THROW_ON_ERROR);
        validate_manifest($manifest);

        $checksum = hash_file('sha256', $zipPath);
        $expectedChecksum = (string) ($_POST['checksum'] ?? '');

        if ($expectedChecksum === '') {
            throw new RuntimeException('Checksum required; refusing to proceed without verification.');
        }

        if (! hash_equals($expectedChecksum, $checksum)) {
            throw new RuntimeException('Checksum mismatch; refusing to proceed.');
        }

        // AUD-28: re-verify every on-disk file against the verified ZIP so a
        // tamper after the operator's unzip step cannot slip into staging.
        verify_tree_against_zip($zipPath, $extractedReal);

        journal_append($controlRoot, $operationId, 'bootstrap_preflighted', [
            'package_commit' => $manifest['package_commit'] ?? '',
            'source_version' => $manifest['source_version'] ?? '',
        ]);

        $stageDir = $parent.'/backend.bootstrap-stage.'.$operationId;

        if (is_dir($stageDir)) {
            throw new RuntimeException("Stage directory already exists: {$stageDir}");
        }

        if (! @rename($extractedPath, $stageDir)) {
            throw new RuntimeException("Unable to move extracted tree to staging: {$stageDir}");
        }

        copy_mutable_state($backendPath, $stageDir, $mediaIsInTree, $mediaPath);
        clear_bootstrap_cache($stageDir);

        journal_append($controlRoot, $operationId, 'bootstrap_staged', [
            'stage_dir' => $stageDir,
            'build_id' => $manifest['package_commit'] ?? '',
        ]);

        // Atomic swap: live → snapshot, stage → live
        $snapshotDir = $parent.'/backend.pre-bootstrap.'.$operationId;

        journal_append($controlRoot, $operationId, 'before_live_to_snapshot', [
            'live' => $backendPath,
            'snapshot_target' => $snapshotDir,
        ]);

        if (! @rename($backendPath, $snapshotDir)) {
            journal_append($controlRoot, $operationId, 'aborted_pre_swap');
            throw new RuntimeException("First rename failed (live → snapshot): {$backendPath} → {$snapshotDir}");
        }

        journal_append($controlRoot, $operationId, 'live_moved_to_snapshot');

        journal_append($controlRoot, $operationId, 'before_stage_to_live', [
            'stage' => $stageDir,
            'live_target' => $backendPath,
        ]);

        if (! @rename($stageDir, $backendPath)) {
            journal_append($controlRoot, $operationId, 'compensation_started');

            if (@rename($snapshotDir, $backendPath)) {
                journal_append($controlRoot, $operationId, 'compensation_succeeded');
                throw new RuntimeException("Second rename failed; compensation succeeded. Stage dir retained: {$stageDir}");
            }

            journal_append($controlRoot, $operationId, 'recovery_required');
            write_recovery_marker($controlRoot, $operationId, [
                'reason' => 'second_rename_and_compensation_failed',
                'snapshot' => $snapshotDir,
                'stage' => $stageDir,
            ]);
            throw new RuntimeException("CRITICAL: both renames failed; recovery marker written for {$operationId}.");
        }

        journal_append($controlRoot, $operationId, 'stage_moved_to_live');

        // Post-swap validation
        $validation = post_swap_validate($backendPath);

        journal_append($controlRoot, $operationId, 'bootstrap_post_swap_validated', $validation);

        // Write provisional receipt
        $receiptPath = $controlRoot.'/recovery/'.$operationId.'-receipt.json';
        $receipt = [
            'type' => 'provisional_bootstrap_receipt',
            'operation_id' => $operationId,
            'installed_commit' => $manifest['package_commit'] ?? '',
            'source_version' => $manifest['source_version'] ?? '',
            'bootstrap_checksum' => $checksum,
            'updater_protocol' => $manifest['installs_updater_protocol'] ?? 0,
            'snapshot_identity' => $snapshotDir,
            'journal_phases' => read_journal_phases($controlRoot, $operationId),
            'validation_results' => $validation,
            'provisional' => true,
            'authenticated_by' => null,
            'finalized_at' => null,
            'created_at' => gmdate('c'),
        ];

        $atomicFile->writeJson($receiptPath, $receipt, 0600);

        journal_append($controlRoot, $operationId, 'bootstrap_receipt_written', [
            'receipt_path' => $receiptPath,
            'provisional' => true,
        ]);

        $tokenClaim->consume($operationId);

        // Self-cleanup: collect deletion errors, return 500 if any fail
        $deletionErrors = [];

        if (is_file($markerPath) && ! @unlink($markerPath)) {
            $deletionErrors[] = 'marker';
        }

        if (! @unlink(__FILE__)) {
            $deletionErrors[] = 'runner';
        }

        $inboxPayload = sys_get_temp_dir().'/bootstrap-inbox-'.$operationId;
        if (is_file($inboxPayload) && ! @unlink($inboxPayload)) {
            $deletionErrors[] = 'inbox';
        }

        if (! empty($deletionErrors)) {
            http_response_code(500);
            header('Content-Type: application/json');
            echo json_encode([
                'status' => 'partial_completion',
                'deletion_errors' => $deletionErrors,
            ], JSON_PRETTY_PRINT)."\n";
            exit;
        }

        http_response_code(200);
        header('Content-Type: application/json');
        echo json_encode([
            'status' => 'completed',
            'operation_id' => $operationId,
            'installed_commit' => $manifest['package_commit'] ?? '',
            'source_version' => $manifest['source_version'] ?? '',
            'snapshot' => $snapshotDir,
            'receipt' => $receiptPath,
            'runner_self_deleted' => true,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
        exit;
    }

    if ($mode === 'rollback') {
        $snapshotDir = $parent.'/backend.pre-bootstrap.'.$operationId;

        if (! is_dir($snapshotDir)) {
            throw new RuntimeException("Cannot rollback: snapshot not found: {$snapshotDir}");
        }

        $asideDir = $parent.'/backend.bootstrap-aside.'.$operationId;

        journal_append($controlRoot, $operationId, 'before_live_to_rollback', [
            'live' => $backendPath,
            'rollback_target' => $snapshotDir,
        ]);

        if (! @rename($backendPath, $asideDir)) {
            journal_append($controlRoot, $operationId, 'recovery_required');
            write_recovery_marker($controlRoot, $operationId, [
                'reason' => 'rollback_first_rename_failed',
                'live' => $backendPath,
            ]);
            throw new RuntimeException("Rollback first rename failed: {$backendPath} → {$asideDir}");
        }

        journal_append($controlRoot, $operationId, 'live_moved_to_rollback');

        journal_append($controlRoot, $operationId, 'before_rollback_to_live', [
            'snapshot' => $snapshotDir,
            'live_target' => $backendPath,
        ]);

        if (! @rename($snapshotDir, $backendPath)) {
            journal_append($controlRoot, $operationId, 'compensation_started');

            if (@rename($asideDir, $backendPath)) {
                journal_append($controlRoot, $operationId, 'compensation_succeeded');
                throw new RuntimeException('Rollback second rename failed; compensation succeeded.');
            }

            journal_append($controlRoot, $operationId, 'recovery_required');
            write_recovery_marker($controlRoot, $operationId, [
                'reason' => 'rollback_second_rename_and_compensation_failed',
                'aside' => $asideDir,
                'snapshot' => $snapshotDir,
            ]);
            throw new RuntimeException('CRITICAL: rollback compensation failed; recovery marker written.');
        }

        journal_append($controlRoot, $operationId, 'rollback_moved_to_live');

        clear_bootstrap_cache($backendPath);
        validate_legacy_reads($backendPath);

        journal_append($controlRoot, $operationId, 'rolled_back', [
            'restored_from' => 'pre-bootstrap snapshot',
            'aside_dir' => $asideDir,
        ]);

        $tokenClaim->consume($operationId);
        @unlink($markerPath);

        http_response_code(200);
        header('Content-Type: application/json');
        echo json_encode([
            'status' => 'rolled_back',
            'operation_id' => $operationId,
            'restored_from' => $snapshotDir,
            'aside_dir' => $asideDir,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
        exit;
    }
} catch (Throwable $e) {
    $tokenClaim->invalidate($operationId, 'runner_failure: '.$e->getMessage());
    @unlink($markerPath);

    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode([
        'status' => 'failed',
        'operation_id' => $operationId,
        'mode' => $mode,
        'error' => $e->getMessage(),
    ], JSON_PRETTY_PRINT)."\n";
    exit;
}

// =============================================================================
// HELPER FUNCTIONS (kept inline for self-containment)
// =============================================================================

function require_control_root_env(): void
{
    $envFile = dirname(__DIR__, 3).'/.env';
    if (! is_file($envFile)) {
        return;
    }

    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    foreach ($lines as $line) {
        if (str_starts_with(trim($line), '#') || ! str_contains($line, '=')) {
            continue;
        }
        [$key, $value] = explode('=', $line, 2) + [null, null];
        if ($key === null || $value === null) {
            continue;
        }
        $key = trim($key);
        $value = trim($value, " \t\"'");
        if (getenv($key) === false && ! isset($_ENV[$key])) {
            $_ENV[$key] = $value;
            putenv("{$key}={$value}");
        }
    }
}

function resolve_paths(): object
{
    return new class
    {
        public function normalize(string $p): string
        {
            if ($p === '') {
                return '/';
            }
            $isAbsolute = str_starts_with($p, '/');
            $segments = preg_split('#/+#', $p, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $out = [];
            foreach ($segments as $seg) {
                if ($seg === '.') {
                    continue;
                }
                if ($seg === '..') {
                    if ($out !== []) {
                        array_pop($out);
                    } elseif ($isAbsolute) {
                        continue;
                    }

                    continue;
                }
                $out[] = $seg;
            }
            $result = ($isAbsolute ? '/' : '').implode('/', $out);

            return $result === '' ? ($isAbsolute ? '/' : '.') : $result;
        }

        public function assertSafeSegment(string $segment, string $label): void
        {
            if ($segment === '' || $segment === '.' || $segment === '..') {
                throw new RuntimeException("Unsafe segment for {$label}: empty or relative.");
            }
            if (str_contains($segment, '/') || str_contains($segment, '\\') || str_contains($segment, "\0")) {
                throw new RuntimeException("Unsafe segment for {$label}: contains separator or null byte.");
            }
        }
    };
}

function make_atomic_file(): object
{
    return new class
    {
        public function writeJson(string $path, array $data, ?int $mode = null, bool $exclusive = false): void
        {
            $directory = dirname($path);
            if (! is_dir($directory)) {
                throw new RuntimeException("Directory does not exist: {$directory}");
            }
            if (is_link($path)) {
                throw new RuntimeException("Path is a symlink: {$path}");
            }
            if ($exclusive && is_file($path)) {
                throw new RuntimeException("File already exists: {$path}");
            }

            $encoded = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
            $tmp = $directory.'/.tmp-'.bin2hex(random_bytes(8));
            $handle = @fopen($tmp, 'xb');
            if ($handle === false) {
                throw new RuntimeException("Unable to create temp file: {$tmp}");
            }

            try {
                if (fwrite($handle, $encoded."\n") === false) {
                    throw new RuntimeException("Unable to write temp file: {$tmp}");
                }
                if (fflush($handle) === false) {
                    throw new RuntimeException("Unable to flush temp file: {$tmp}");
                }
                if (fsync($handle) === false) {
                    throw new RuntimeException("Unable to fsync temp file: {$tmp}");
                }
            } finally {
                fclose($handle);
            }

            if ($mode !== null) {
                @chmod($tmp, $mode);
            }

            if ($exclusive) {
                if (@link($tmp, $path)) {
                    @unlink($tmp);

                    return;
                }
                if (file_exists($path)) {
                    @unlink($tmp);
                    throw new RuntimeException("File already exists: {$path}");
                }
                @unlink($tmp);
                throw new RuntimeException("Unable to exclusively create file: {$path}");
            }

            if (! @rename($tmp, $path)) {
                @unlink($tmp);
                throw new RuntimeException("Unable to atomically rename: {$path}");
            }
        }

        public function readJson(string $path): ?array
        {
            if (! is_file($path)) {
                return null;
            }
            $contents = @file_get_contents($path);

            return $contents === false ? null : json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
        }
    };
}

function make_control_root(string $controlRoot, object $paths): object
{
    return new class($controlRoot, $paths)
    {
        public function __construct(
            private readonly string $controlRoot,
            private readonly object $paths,
        ) {}

        public function ensure(): void
        {
            if (! is_dir($this->controlRoot)) {
                throw new RuntimeException("Control root does not exist: {$this->controlRoot}");
            }
            if (is_link($this->controlRoot)) {
                throw new RuntimeException("Control root is a symlink: {$this->controlRoot}");
            }

            if (! @chmod($this->controlRoot, CONTROL_ROOT_MODE)) {
                throw new RuntimeException('Unable to set control root to mode 0700');
            }

            foreach (SUBDIRS as $subdir) {
                $path = $this->controlRoot.'/'.$subdir;
                if (! is_dir($path) && ! @mkdir($path, CONTROL_ROOT_MODE, true) && ! is_dir($path)) {
                    throw new RuntimeException("Unable to create subdirectory: {$subdir}");
                }
                if (! @chmod($path, CONTROL_ROOT_MODE)) {
                    throw new RuntimeException("Unable to set subdirectory to mode 0700: {$subdir}");
                }
            }
        }
    };
}

function make_token_claim(string $controlRoot, object $paths): object
{
    return new class($controlRoot)
    {
        public function __construct(private readonly string $controlRoot) {}

        public function record(string $operationId): ?array
        {
            $path = $this->controlRoot.'/tokens/'.$operationId.'.json';

            return is_file($path) ? json_decode((string) file_get_contents($path), true) : null;
        }

        public function invalidate(string $operationId, string $reason): void
        {
            $path = $this->controlRoot.'/tokens/'.$operationId.'.json';
            if (! is_file($path)) {
                return;
            }
            $record = json_decode((string) file_get_contents($path), true);
            $record['state'] = 'invalidated';
            $record['invalidated_reason'] = $reason;
            $atomic = make_atomic_file();
            $atomic->writeJson($path, $record, 0600);
        }

        public function record_failed_attempt(string $operationId, int $maxAttempts): bool
        {
            $path = $this->controlRoot.'/tokens/'.$operationId.'.json';
            if (! is_file($path)) {
                return false;
            }
            $record = json_decode((string) file_get_contents($path), true);
            $attempts = ((int) ($record['failed_attempts'] ?? 0)) + 1;
            $record['failed_attempts'] = $attempts;
            $invalidated = $attempts >= $maxAttempts;
            if ($invalidated) {
                $record['state'] = 'invalidated';
                $record['invalidated_reason'] = 'claim_token_mismatch_limit';
            }
            $atomic = make_atomic_file();
            $atomic->writeJson($path, $record, 0600);

            return $invalidated;
        }

        public function transition_seeded_to_claimed(string $operationId): void
        {
            $path = $this->controlRoot.'/tokens/'.$operationId.'.json';
            $record = json_decode((string) file_get_contents($path), true);
            $record['state'] = 'claimed';
            $record['claimed_at'] = gmdate('c');
            $atomic = make_atomic_file();
            $atomic->writeJson($path, $record, 0600);
        }

        public function consume(string $operationId): void
        {
            $path = $this->controlRoot.'/tokens/'.$operationId.'.json';
            $record = json_decode((string) file_get_contents($path), true);
            $record['state'] = 'consumed';
            $record['consumed_at'] = gmdate('c');
            $atomic = make_atomic_file();
            $atomic->writeJson($path, $record, 0600);
        }
    };
}

function resolve_layout(string $controlRoot, object $paths, array $bindings): array
{
    $backendPath = trim((string) ($_ENV['UPDATER_BACKEND_PATH'] ?? ''));
    $frontendPath = trim((string) ($_ENV['UPDATER_FRONTEND_PATH'] ?? ''));

    if ($backendPath === '') {
        throw new RuntimeException('UPDATER_BACKEND_PATH is not configured.');
    }
    if ($frontendPath === '') {
        throw new RuntimeException('UPDATER_FRONTEND_PATH is not configured.');
    }

    $backendPath = $paths->normalize($backendPath);
    $frontendPath = $paths->normalize($frontendPath);

    // Detect layout via parent index.php heuristic.
    $parent = dirname($backendPath);
    $parentIndex = rtrim($parent, '/').'/index.php';
    $layoutType = 'split-domain';

    if (is_file($parentIndex)) {
        $contents = (string) file_get_contents($parentIndex);
        if (str_contains($contents, 'src/vendor/autoload.php')) {
            $layoutType = 'public-html';
        }
    }

    return [
        'backend_path' => $backendPath,
        'frontend_path' => $frontendPath,
        'parent' => $parent,
        'layout_type' => $layoutType,
    ];
}

function validate_manifest(array $manifest): void
{
    $required = ['package_kind', 'bootstrap_protocol', 'source_version', 'package_commit', 'installs_updater_protocol', 'file_inventory'];

    foreach ($required as $field) {
        if (! array_key_exists($field, $manifest)) {
            throw new RuntimeException("Manifest missing field: {$field}");
        }
    }

    if ($manifest['package_kind'] !== 'backend-bootstrap') {
        throw new RuntimeException("Invalid package_kind: {$manifest['package_kind']}");
    }

    if (! is_int($manifest['bootstrap_protocol']) || $manifest['bootstrap_protocol'] !== BOOTSTRAP_PROTOCOL) {
        throw new RuntimeException("Invalid bootstrap_protocol: {$manifest['bootstrap_protocol']}");
    }

    if (! is_int($manifest['installs_updater_protocol']) || $manifest['installs_updater_protocol'] < 1) {
        throw new RuntimeException('Invalid installs_updater_protocol');
    }

    if (! preg_match('/^\d+\.\d+\.\d+/', $manifest['source_version'])) {
        throw new RuntimeException("Invalid source_version: {$manifest['source_version']}");
    }

    if (! preg_match('/^[a-f0-9]{40}$/', $manifest['package_commit'])) {
        throw new RuntimeException('Invalid package_commit');
    }

    if (! is_array($manifest['file_inventory']) || $manifest['file_inventory'] === []) {
        throw new RuntimeException('file_inventory must be a non-empty array');
    }
}

function copy_mutable_state(string $source, string $target, bool $mediaInTree, string $mediaPath): void
{
    $envSource = $source.'/.env';
    $envTarget = $target.'/.env';

    if (is_file($envSource)) {
        if (! @copy($envSource, $envTarget)) {
            throw new RuntimeException('Unable to copy .env');
        }
    }

    $storageSource = $source.'/storage';
    $storageTarget = $target.'/storage';

    if (is_dir($storageSource)) {
        recursive_copy($storageSource, $storageTarget);
    }

    if ($mediaInTree) {
        $mediaSource = $source.'/public/storage';
        $mediaTarget = $target.'/public/storage';

        if (is_link($mediaSource)) {
            $linkTarget = readlink($mediaSource);
            if ($linkTarget !== false) {
                @symlink($linkTarget, $mediaTarget);
            }
        } elseif (is_dir($mediaSource)) {
            recursive_copy($mediaSource, $mediaTarget);
        }
    }
}

function clear_bootstrap_cache(string $treeDir): void
{
    $cacheDir = $treeDir.'/bootstrap/cache';
    if (! is_dir($cacheDir)) {
        return;
    }
    foreach (glob($cacheDir.'/*.php') ?: [] as $file) {
        @unlink($file);
    }
}

function post_swap_validate(string $backendPath): array
{
    $results = [];
    $envExists = is_file($backendPath.'/.env');
    $artisanExists = is_file($backendPath.'/artisan');
    $autoloadExists = is_file($backendPath.'/vendor/autoload.php');

    $results['env_exists'] = $envExists;
    $results['artisan_exists'] = $artisanExists;
    $results['autoload_exists'] = $autoloadExists;

    if (! $envExists) {
        throw new RuntimeException('Post-swap: .env is missing from the new live backend.');
    }
    if (! $artisanExists) {
        throw new RuntimeException('Post-swap: artisan is missing.');
    }
    if (! $autoloadExists) {
        throw new RuntimeException('Post-swap: vendor/autoload.php is missing.');
    }

    return $results;
}

function validate_legacy_reads(string $backendPath): void
{
    // The restored snapshot is the previous live backend; .env must be intact.
    if (! is_file($backendPath.'/.env')) {
        throw new RuntimeException('Rollback validation: .env is missing from restored backend.');
    }
    if (! is_file($backendPath.'/artisan')) {
        throw new RuntimeException('Rollback validation: artisan is missing.');
    }
}

function journal_append(string $controlRoot, string $operationId, string $phase, array $payload = []): void
{
    $dir = $controlRoot.'/journal/'.$operationId;
    if (! is_dir($dir) && ! @mkdir($dir, CONTROL_ROOT_MODE, true) && ! is_dir($dir)) {
        throw new RuntimeException("Unable to create journal directory: {$operationId}");
    }

    $existing = glob($dir.'/*.json') ?: [];
    $sequence = count($existing) + 1;
    $id = str_pad((string) $sequence, 6, '0', STR_PAD_LEFT).'-'.$phase;
    $path = $dir.'/'.$id.'.json';

    $entry = [
        'operation_id' => $operationId,
        'sequence' => $sequence,
        'phase' => $phase,
        'recorded_at' => gmdate('c'),
        'payload' => $payload,
    ];

    $atomic = make_atomic_file();
    $atomic->writeJson($path, $entry, 0600);
}

function read_journal_phases(string $controlRoot, string $operationId): array
{
    $dir = $controlRoot.'/journal/'.$operationId;
    if (! is_dir($dir)) {
        return [];
    }
    $files = glob($dir.'/*.json') ?: [];
    $phases = [];
    foreach ($files as $file) {
        $entry = json_decode((string) file_get_contents($file), true);
        if (isset($entry['phase'])) {
            $phases[] = $entry['phase'];
        }
    }

    return $phases;
}

function write_recovery_marker(string $controlRoot, string $operationId, array $context): void
{
    $path = $controlRoot.'/recovery/'.$operationId.'.json';
    $record = [
        'operation_id' => $operationId,
        'status' => 'recovery_required',
        'context' => $context,
        'marked_at' => gmdate('c'),
        'cleared_at' => null,
    ];
    $atomic = make_atomic_file();
    $atomic->writeJson($path, $record, 0600);
}

function recursive_copy(string $source, string $target): void
{
    if (! is_dir($source)) {
        return;
    }
    if (! is_dir($target)) {
        @mkdir($target, 0755, true);
    }

    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($source, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST,
    );

    foreach ($iterator as $item) {
        $relative = substr($item->getPathname(), strlen($source) + 1);
        $destPath = $target.'/'.$relative;

        if ($item->isDir()) {
            if (! is_dir($destPath)) {
                @mkdir($destPath, 0755, true);
            }
        } elseif ($item->isFile()) {
            $destDir = dirname($destPath);
            if (! is_dir($destDir)) {
                @mkdir($destDir, 0755, true);
            }
            @copy($item->getPathname(), $destPath);
        }
    }
}
