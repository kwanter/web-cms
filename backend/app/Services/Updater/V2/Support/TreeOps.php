<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Support;

/**
 * Shared filesystem tree primitives for the updater.
 *
 * Collected from BootstrapService and the phase classes so copy/delete/size/
 * cache-clear logic lives in exactly one place. Methods preserve the original
 * error-handling semantics (silent best-effort vs caller-throws) per call site.
 */
final class TreeOps
{
    /**
     * Recursively copy a directory tree. Best-effort on individual entries;
     * callers that require strict failure (e.g. .env) check separately.
     */
    public function recursiveCopy(string $source, string $target): void
    {
        if (! is_dir($source)) {
            return;
        }

        if (! is_dir($target)) {
            @mkdir($target, 0755, true);
        }

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($source, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::SELF_FIRST,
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

    /**
     * Recursively delete a directory tree. Symlinks to directories are unlinked,
     * not traversed. Best-effort; never throws.
     */
    public function deleteTree(string $dir): void
    {
        if (! is_dir($dir)) {
            return;
        }
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );
        foreach ($iterator as $file) {
            $path = $file->getPathname();
            if ($file->isDir() && ! is_link($path)) {
                @rmdir($path);
            } else {
                @unlink($path);
            }
        }
        @rmdir($dir);
    }

    /**
     * Total size in bytes of all regular files under a path.
     */
    public function directorySize(string $path): int
    {
        $size = 0;
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS),
        );

        foreach ($iterator as $file) {
            if ($file->isFile()) {
                $size += $file->getSize();
            }
        }

        return $size;
    }

    /**
     * Remove cached bootstrap PHP files under bootstrap/cache. Best-effort.
     */
    public function clearBootstrapCache(string $treeDir): void
    {
        $cacheDir = $treeDir.'/bootstrap/cache';

        if (! is_dir($cacheDir)) {
            return;
        }

        $files = glob($cacheDir.'/*.php') ?: [];

        foreach ($files as $file) {
            @unlink($file);
        }
    }
}
