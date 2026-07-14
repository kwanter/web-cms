<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use function in_array;

/**
 * Shared path-safety checks for the updater-v2 control plane.
 *
 * The control root, every live/stage/snapshot/quarantine tree, PUBLIC_DISK_ROOT,
 * Laravel storage, and the web root must not overlap, must not be reached
 * through symlinks, and (for swap targets) must share a filesystem. These checks
 * fail closed before any maintenance or rename so a misconfigured layout can
 * never mutate the wrong tree.
 *
 * Path-component validation is centralized here so every derived token, journal,
 * recovery, identity, stage, snapshot, and quarantine path is contained under
 * its approved root and cannot escape via '..', absolute segments, or null bytes.
 */
final class PathValidator
{
    /**
     * Lexically normalize a path to an absolute form with no '.'/'..' segments
     * and no trailing slash. Works whether or not the path exists.
     */
    public function normalize(string $path): string
    {
        if ($path === '') {
            return '/';
        }

        $isAbsolute = str_starts_with($path, '/');
        $segments = preg_split('#/+#', $path, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $out = [];

        foreach ($segments as $segment) {
            if ($segment === '.') {
                continue;
            }
            if ($segment === '..') {
                if ($out !== []) {
                    array_pop($out);
                } elseif ($isAbsolute) {
                    // '..' above root is clamped to root for absolute paths.
                    continue;
                }

                continue;
            }
            $out[] = $segment;
        }

        $normalized = ($isAbsolute ? '/' : '').implode('/', $out);

        return $normalized === '' ? ($isAbsolute ? '/' : '.') : $normalized;
    }

    /**
     * True when the path is absolute (POSIX leading slash). Relative and empty
     * paths are never accepted as a control root or protected root.
     */
    public function isAbsolute(string $path): bool
    {
        return $path !== '' && str_starts_with($path, '/');
    }

    /**
     * Assert a configured path is absolute. Relative control roots would resolve
     * against the process cwd and could land inside a protected tree.
     *
     * @throws ControlPlaneException When the path is empty or not absolute.
     */
    public function assertAbsolute(string $path, string $label): void
    {
        if (! $this->isAbsolute($path)) {
            throw new ControlPlaneException("Control-plane path must be absolute: {$label} ({$path})");
        }
    }

    /**
     * Validate a single path segment used as an operation id, lock name, marker
     * name, or control-root subdirectory. Rejects empty, '.', '..', separators,
     * and null bytes so join/normalize cannot escape the approved parent.
     *
     * @throws ControlPlaneException When the segment is unsafe.
     */
    public function assertSafeSegment(string $segment, string $label): void
    {
        if ($segment === '' || $segment === '.' || $segment === '..') {
            throw new ControlPlaneException("Unsafe control-plane path segment for {$label}: empty or relative.");
        }

        if (str_contains($segment, '/') || str_contains($segment, '\\') || str_contains($segment, "\0")) {
            throw new ControlPlaneException("Unsafe control-plane path segment for {$label}: contains a path separator or null byte.");
        }

        // Reject absolute-looking Windows drive segments just in case a host ever
        // surfaces them through a misconfigured name.
        if (preg_match('/^[A-Za-z]:/', $segment) === 1) {
            throw new ControlPlaneException("Unsafe control-plane path segment for {$label}: drive-letter form.");
        }
    }

    /**
     * Join a base path with one or more validated segments and assert the result
     * remains strictly inside the base. Every derived control-plane path goes
     * through this so a hostile operation id or lock name cannot escape.
     *
     * @throws ControlPlaneException When a segment is unsafe or the result escapes.
     */
    public function joinContained(string $base, string $label, string ...$segments): string
    {
        $this->assertAbsolute($base, $label);

        $baseNormalized = $this->normalize($base);
        $parts = [];

        foreach ($segments as $segment) {
            $this->assertSafeSegment($segment, $label);
            $parts[] = $segment;
        }

        if ($parts === []) {
            return $baseNormalized;
        }

        $joined = $this->normalize($baseNormalized.'/'.implode('/', $parts));

        $this->assertInsideParent($joined, $baseNormalized, $label);

        return $joined;
    }

    /**
     * Resolve an existing path through the filesystem, rejecting a symlink at
     * the leaf so authority never binds to a link that could be repointed.
     *
     * Ancestor OS aliases (for example macOS `/var` -> `/private/var`) are
     * resolved by realpath and are not rejected.
     *
     * @throws ControlPlaneException When the path does not exist or its leaf is a symlink.
     */
    public function canonicalize(string $path, string $label): string
    {
        $this->assertAbsolute($path, $label);
        $this->assertNoSymlink($path, $label);

        $real = realpath($path);

        if ($real === false) {
            throw new ControlPlaneException("Control-plane path does not exist on disk: {$label} ({$path})");
        }

        return $real;
    }

    /**
     * Canonical comparison form for roots that may or may not exist yet.
     *
     * - Existing path whose leaf is a symlink: rejected (escape risk).
     * - Existing path: realpath of the leaf.
     * - Planned (missing) path: realpath of the nearest existing ancestor + the
     *   remaining lexical suffix, so a symlink parent that lands under a web or
     *   mutable tree is visible to overlap checks.
     *
     * @throws ControlPlaneException When the path is relative or a leaf symlink.
     */
    public function resolveForComparison(string $path, string $label = 'path'): string
    {
        $this->assertAbsolute($path, $label);
        $normalized = $this->normalize($path);

        if (file_exists($normalized) || is_link($normalized)) {
            $this->assertNoSymlink($normalized, $label);
            $real = realpath($normalized);

            if ($real === false) {
                throw new ControlPlaneException("Control-plane path could not be resolved: {$label} ({$path})");
            }

            return $real;
        }

        // Walk up to the nearest existing ancestor, rejecting a symlink leaf at
        // every step, then append the remaining suffix.
        $current = $normalized;
        $suffix = [];

        while ($current !== '/' && $current !== '' && $current !== '.') {
            $parent = $this->normalize(dirname($current));
            $suffix[] = basename($current);
            $current = $parent;

            if (file_exists($current) || is_link($current)) {
                $this->assertNoSymlink($current, $label.' ancestor');
                $realParent = realpath($current);

                if ($realParent === false) {
                    throw new ControlPlaneException("Control-plane ancestor could not be resolved: {$label} ({$path})");
                }

                $suffix = array_reverse($suffix);

                return $this->normalize($realParent.'/'.implode('/', $suffix));
            }
        }

        // Nothing on disk at all (e.g. synthetic test paths): lexical form.
        return $normalized;
    }

    /**
     * Canonicalize when a path exists, otherwise resolve via nearest existing
     * parent. Leaf symlinks always fail.
     *
     * @throws ControlPlaneException When the path is relative or a leaf symlink.
     */
    public function canonicalOrNormalized(string $path): string
    {
        return $this->resolveForComparison($path, 'path');
    }

    /**
     * Assert an existing path is not a symlink and, when $mustBeInside is set,
     * that its realpath remains strictly inside that parent. Used for control-
     * root subdirectories and lock/control files that must never redirect
     * outside the root.
     *
     * @throws ControlPlaneException When the entry is a symlink, missing when
     *                               required, or escapes the parent.
     */
    public function assertExistingEntrySafe(string $path, string $label, ?string $mustBeInside = null, bool $mustExist = false): void
    {
        if (! file_exists($path) && ! is_link($path)) {
            if ($mustExist) {
                throw new ControlPlaneException("Control-plane path is missing: {$label} ({$path})");
            }

            return;
        }

        $this->assertNoSymlink($path, $label);

        if ($mustBeInside !== null) {
            $real = realpath($path);

            if ($real === false) {
                throw new ControlPlaneException("Control-plane path could not be resolved: {$label} ({$path})");
            }

            $parent = $this->canonicalize($mustBeInside, 'containment parent');

            if (! $this->isInside($real, $parent)) {
                throw new ControlPlaneException(
                    "Control-plane path escapes its approved root: {$label} ({$real}) not inside {$parent}",
                );
            }
        }
    }

    /**
     * Return true when a candidate path is the same as, or lives beneath, base.
     * Both inputs are lexically normalized first.
     */
    public function isInside(string $candidate, string $base): bool
    {
        $c = $this->normalize($candidate);
        $b = $this->normalize($base);

        if ($c === $b) {
            return true;
        }

        return str_starts_with($c, rtrim($b, '/').'/');
    }

    /**
     * @param  array<int, string>  $bases
     *
     * @throws ControlPlaneException When the candidate is inside any base.
     */
    public function assertOutsideAll(string $candidate, array $bases, string $label): void
    {
        foreach ($bases as $base) {
            if ($base !== '' && $this->isInside($candidate, $base)) {
                throw new ControlPlaneException(
                    "Control-plane path overlaps a protected root: {$label} ({$candidate}) is inside {$base}",
                );
            }
        }
    }

    /**
     * Reject a control-plane path whose own directory entry is a symlink. A
     * control or live/stage path that is itself a link can be repointed
     * underneath the operator, so authority must never bind to the link itself.
     *
     * Ancestor symlinks are resolved by realpath and are not rejected here, so
     * operating-system path aliases do not produce false failures.
     *
     * @throws ControlPlaneException When the path's own entry is a symlink.
     */
    public function assertNoSymlink(string $path, string $label): void
    {
        if (is_link($path)) {
            throw new ControlPlaneException("Control-plane path is a symlink: {$label} ({$path})");
        }
    }

    /**
     * Assert two existing directories share the same filesystem device so a
     * rename between them is atomic.
     *
     * @throws ControlPlaneException When either path is missing or they differ.
     */
    public function assertSameFilesystem(string $a, string $b, string $labelA, string $labelB): void
    {
        // Check existence first so we never call stat() on a missing path
        // (PHPUnit would surface a warning even under @). Failure mode is
        // unchanged: missing paths still abort before mutation.
        if ((! is_dir($a) && ! is_file($a)) || (! is_dir($b) && ! is_file($b))) {
            throw new ControlPlaneException(
                "Unable to stat filesystem for same-device check: {$labelA} ({$a}) / {$labelB} ({$b})",
            );
        }

        $statA = stat($a);
        $statB = stat($b);

        if ($statA === false || $statB === false) {
            throw new ControlPlaneException(
                "Unable to stat filesystem for same-device check: {$labelA} ({$a}) / {$labelB} ({$b})",
            );
        }

        // stat() returns the full named-keyed array (or false), so after the
        // false guard the 'dev' device id is always present.
        if ($statA['dev'] !== $statB['dev']) {
            throw new ControlPlaneException(
                "{$labelA} ({$a}) and {$labelB} ({$b}) are on different filesystems; atomic rename is impossible.",
            );
        }
    }

    /**
     * Assert a path points strictly beneath an allowed parent (no escape via '..').
     *
     * @throws ControlPlaneException When the path escapes the parent.
     */
    public function assertInsideParent(string $path, string $parent, string $label): void
    {
        $c = $this->normalize($path);
        $p = $this->normalize($parent);

        if (! $this->isInside($c, $p) || $c === $p) {
            throw new ControlPlaneException("Control-plane path escapes allowed parent: {$label} ({$path}) not inside {$parent}");
        }
    }

    /**
     * @param  array<int, string>  $haystack
     */
    public function contains(array $haystack, string $needle): bool
    {
        return in_array($this->normalize($needle), array_map(fn (string $p): string => $this->normalize($p), $haystack), true);
    }
}
