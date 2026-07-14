<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use JsonException;

/**
 * Durably writes small control-plane files using the write-temp -> fsync ->
 * atomic-rename pattern.
 *
 * The temp file is always created in the same directory as the destination so
 * the final rename stays on one filesystem and is atomic. This is the backing
 * primitive for token claims, journals, recovery markers, and directory
 * identity records, every one of which must survive a crash or a rename of the
 * live/stage/storage trees (they live under the external control root, which is
 * never renamed with application data).
 */
final class AtomicFile
{
    /**
     * Write durable contents to a path via temp + fsync + rename.
     *
     * @param  string  $path  Absolute destination path.
     * @param  string  $content  Raw bytes to persist.
     * @param  int|null  $mode  Optional octal mode applied to the final file.
     * @param  bool  $exclusive  When true, fail if the destination already exists
     *                           (atomic no-clobber create for concurrent writers).
     *
     * @throws ControlPlaneException When the directory is missing, the write or
     *                               sync fails, the rename cannot complete, or
     *                               an exclusive create finds an existing file.
     */
    public function write(string $path, string $content, ?int $mode = null, bool $exclusive = false): void
    {
        $directory = dirname($path);

        if (! is_dir($directory)) {
            throw new ControlPlaneException("Control-plane directory does not exist: {$directory}");
        }

        // Fail closed on an existing symlink destination so token/journal/recovery
        // writes never follow or replace a link that points outside the control root.
        if (is_link($path)) {
            throw new ControlPlaneException("Control-plane path is a symlink: {$path}");
        }

        if ($exclusive && is_file($path)) {
            throw new ControlPlaneException("Control-plane file already exists (exclusive create): {$path}");
        }

        $tmp = $directory.'/.tmp-'.bin2hex(random_bytes(8));

        $handle = @fopen($tmp, 'xb');

        if ($handle === false) {
            throw new ControlPlaneException("Unable to create control-plane temp file: {$tmp}");
        }

        try {
            if (fwrite($handle, $content) === false) {
                throw new ControlPlaneException("Unable to write control-plane temp file: {$tmp}");
            }

            if (fflush($handle) === false) {
                throw new ControlPlaneException("Unable to flush control-plane temp file: {$tmp}");
            }

            if (fsync($handle) === false) {
                throw new ControlPlaneException("Unable to fsync control-plane temp file: {$tmp}");
            }
        } finally {
            fclose($handle);
        }

        if ($mode !== null) {
            @chmod($tmp, $mode);
        }

        if ($exclusive) {
            // Atomic no-clobber: link(2) fails if the destination already exists.
            // Fall back to rename only when link is unavailable (rare on POSIX).
            if (@link($tmp, $path)) {
                @unlink($tmp);
                $this->syncDirectory($directory);

                return;
            }

            if (file_exists($path)) {
                @unlink($tmp);

                throw new ControlPlaneException("Control-plane file already exists (exclusive create): {$path}");
            }

            // link failed for a non-existence reason (e.g. cross-device); refuse
            // exclusive create rather than race with rename.
            @unlink($tmp);

            throw new ControlPlaneException("Unable to exclusively create control-plane file: {$path}");
        }

        if (! @rename($tmp, $path)) {
            @unlink($tmp);

            throw new ControlPlaneException("Unable to atomically rename control-plane file: {$path}");
        }

        $this->syncDirectory($directory);
    }

    /**
     * Write a JSON-encoded record durably with deterministic formatting.
     *
     * @param  array<string|int, mixed>  $data
     * @param  bool  $exclusive  When true, fail if the destination already exists.
     *
     * @throws ControlPlaneException When encoding or the durable write fails.
     */
    public function writeJson(string $path, array $data, ?int $mode = null, bool $exclusive = false): void
    {
        try {
            $encoded = json_encode(
                $data,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT,
            );
        } catch (JsonException $e) {
            throw new ControlPlaneException("Unable to encode control-plane JSON for {$path}: ".$e->getMessage(), 0, $e);
        }

        $this->write($path, $encoded."\n", $mode, $exclusive);
    }

    /**
     * Read raw bytes from a control-plane file, or null if it does not exist.
     *
     * @throws ControlPlaneException When the path is a symlink (fail closed).
     */
    public function read(string $path): ?string
    {
        if (is_link($path)) {
            throw new ControlPlaneException("Control-plane path is a symlink: {$path}");
        }

        if (! is_file($path)) {
            return null;
        }

        $contents = @file_get_contents($path);

        return $contents === false ? null : $contents;
    }

    /**
     * Decode a control-plane JSON file, or null if it is missing.
     *
     * @return array<string|int, mixed>|null
     *
     * @throws ControlPlaneException When the path is a symlink or the file exists
     *                               but is invalid JSON.
     */
    public function readJson(string $path): ?array
    {
        $contents = $this->read($path);

        if ($contents === null) {
            return null;
        }

        try {
            $decoded = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new ControlPlaneException("Invalid control-plane JSON at {$path}: ".$e->getMessage(), 0, $e);
        }

        if (! is_array($decoded)) {
            throw new ControlPlaneException("Control-plane JSON did not decode to an array: {$path}");
        }

        return $decoded;
    }

    public function exists(string $path): bool
    {
        return is_file($path);
    }

    public function delete(string $path): void
    {
        if (is_file($path)) {
            @unlink($path);
        }
    }

    /**
     * Best-effort directory fsync so the rename becomes durable on disk.
     *
     * Opening a directory handle is not portable (it fails on Linux and macOS),
     * so a failure is intentionally ignored: the file-level fsync plus the
     * same-directory atomic rename remain the authoritative durability guard.
     */
    private function syncDirectory(string $directory): void
    {
        $handle = @fopen(rtrim($directory, '/').'/.', 'r');

        if ($handle !== false) {
            @fsync($handle);
            fclose($handle);
        }
    }
}
