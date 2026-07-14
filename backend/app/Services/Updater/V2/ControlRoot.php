<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * The external, layout-aware updater-v2 control root.
 *
 * Lives outside every live/stage/snapshot/quarantine tree, Laravel storage,
 * PUBLIC_DISK_ROOT, the application code root, and any web-accessible root. It
 * is mode 0700 and holds the process-bound global flock plus operation-scoped
 * inbox, token-claim, journal, identity, and recovery records. Because it is
 * never renamed with application or mutable data, authority bound to files
 * here survives every live/storage rename.
 */
final class ControlRoot
{
    public const REQUIRED_MODE = 0700;

    /**
     * Subdirectories created under the control root, all mode 0700.
     *
     * @var array<int, string>
     */
    public const SUBDIRS = ['locks', 'inbox', 'tokens', 'journal', 'identities', 'recovery'];

    private readonly PathValidator $paths;

    private readonly string $configured;

    public function __construct(string $controlRoot, ?PathValidator $paths = null)
    {
        $this->configured = $controlRoot;
        $this->paths = $paths ?? new PathValidator;
    }

    public static function fromConfig(?PathValidator $paths = null): self
    {
        $paths = $paths ?? new PathValidator;

        return new self((string) config('updater.control_root'), $paths);
    }

    /**
     * The configured, normalized control-root path (not yet validated).
     *
     * @throws ControlPlaneException When the path is configured but not absolute.
     */
    public function configured(): string
    {
        $raw = trim((string) $this->configured);

        if ($raw === '') {
            return '';
        }

        $this->paths->assertAbsolute($raw, 'control root');

        return $this->paths->normalize($raw);
    }

    /**
     * Whether a control root has been configured at all.
     */
    public function isConfigured(): bool
    {
        return trim((string) $this->configured) !== '';
    }

    /**
     * Canonicalize the control root and enforce the layout-overlap and symlink
     * invariants against a resolved layout map. Returns the real path.
     *
     * @throws ControlPlaneException When the root is unset, relative, missing,
     *                               linked, too permissive, or overlaps a
     *                               protected root.
     */
    public function resolve(LayoutMap $layout, ?string $operationId = null): string
    {
        if (! $this->isConfigured()) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT is not configured.');
        }

        $configured = $this->configured();

        // Reject a symlink at the leaf; ancestor OS aliases are resolved by realpath.
        $this->paths->assertNoSymlink($configured, 'control root');

        if (! is_dir($configured)) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT does not exist: '.$configured);
        }

        $real = realpath($configured);

        if ($real === false || is_link($configured)) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT could not be resolved to a real directory: '.$configured);
        }

        $this->assertProtected($real, $layout, $operationId);
        $this->assertMode($real);
        $this->assertEntriesSafe($real);

        return $real;
    }

    /**
     * Create the control root and its subdirectories with 0700 permissions. The
     * root itself is chmod'd to the required mode even when it already existed.
     *
     * @throws ControlPlaneException When a directory cannot be created or
     *                               permissioned, or the root is a symlink.
     */
    public function ensure(): void
    {
        if (! $this->isConfigured()) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT is not configured.');
        }

        $configured = $this->configured();

        $this->paths->assertNoSymlink($configured, 'control root');

        if (! is_dir($configured) && ! @mkdir($configured, self::REQUIRED_MODE, true) && ! is_dir($configured)) {
            throw new ControlPlaneException('Unable to create control root: '.$configured);
        }

        if (! @chmod($configured, self::REQUIRED_MODE)) {
            throw new ControlPlaneException('Unable to set control root to mode 0700: '.$configured);
        }

        foreach (self::SUBDIRS as $subdir) {
            $this->paths->assertSafeSegment($subdir, 'control-root subdirectory');
            $path = $this->paths->joinContained($configured, 'control-root subdirectory', $subdir);

            if (! is_dir($path) && ! @mkdir($path, self::REQUIRED_MODE, true) && ! is_dir($path)) {
                throw new ControlPlaneException("Unable to create control-root subdirectory: {$subdir}");
            }

            if (! @chmod($path, self::REQUIRED_MODE)) {
                throw new ControlPlaneException("Unable to set control-root subdirectory to mode 0700: {$subdir}");
            }
        }

        $real = realpath($configured);

        if ($real !== false) {
            $this->assertEntriesSafe($real);
        }
    }

    /**
     * Reject any existing control-root subdirectory or lock/control file that is
     * a symlink or whose realpath escapes the control root. Tokens, journals,
     * identities, recovery records, and the global flock must never be redirected.
     *
     * @throws ControlPlaneException When a control entry is unsafe.
     */
    public function assertEntriesSafe(string $realRoot): void
    {
        foreach (self::SUBDIRS as $subdir) {
            $path = $this->paths->joinContained($realRoot, 'control-root subdirectory', $subdir);
            $this->paths->assertExistingEntrySafe($path, 'control-root subdirectory '.$subdir, $realRoot);
        }

        $lockPath = $this->globalLockPath($realRoot);
        $this->paths->assertExistingEntrySafe($lockPath, 'global lock file', $realRoot);
    }

    public function locksDir(?string $root = null): string
    {
        return $this->subdirPath('locks', $root);
    }

    public function globalLockPath(?string $root = null): string
    {
        $name = (string) config('updater.v2.global_lock_name', 'global.lock');
        $this->paths->assertSafeSegment($name, 'global lock name');
        $locks = $this->locksDir($root);
        $path = $this->paths->joinContained($locks, 'global lock', $name);
        // Revalidate on every access so a post-setup symlink swap fails closed.
        $this->paths->assertExistingEntrySafe(
            $path,
            'global lock file',
            is_dir($locks) ? (realpath($locks) ?: null) : null,
        );

        return $path;
    }

    public function inboxDir(?string $root = null): string
    {
        return $this->subdirPath('inbox', $root);
    }

    public function tokenPath(string $tokenId, ?string $root = null): string
    {
        $this->paths->assertSafeSegment($tokenId, 'operation id');
        // Revalidate the tokens/ subdirectory on every write path.
        $tokens = $this->subdirPath('tokens', $root);

        return $this->paths->joinContained($tokens, 'token path', $tokenId.'.json');
    }

    public function journalDir(?string $root = null): string
    {
        return $this->subdirPath('journal', $root);
    }

    public function operationJournalDir(string $operationId, ?string $root = null): string
    {
        $this->paths->assertSafeSegment($operationId, 'operation id');
        // Revalidate journal/ on every write path.
        $journal = $this->subdirPath('journal', $root);
        $path = $this->paths->joinContained($journal, 'operation journal', $operationId);

        // Revalidate an existing operation directory against the canonical journal
        // root so a post-setup symlink at journal/<op> cannot redirect phase writes.
        $journalReal = is_dir($journal) ? (realpath($journal) ?: null) : null;
        $this->paths->assertExistingEntrySafe($path, 'operation journal directory', $journalReal);

        return $path;
    }

    public function identitiesDir(?string $root = null): string
    {
        return $this->subdirPath('identities', $root);
    }

    public function recoveryDir(?string $root = null): string
    {
        return $this->subdirPath('recovery', $root);
    }

    public function recoveryMarkerPath(string $operationId, ?string $root = null): string
    {
        $this->paths->assertSafeSegment($operationId, 'operation id');
        // Revalidate recovery/ on every write path.
        $recovery = $this->subdirPath('recovery', $root);

        return $this->paths->joinContained($recovery, 'recovery marker', $operationId.'.json');
    }

    /**
     * @return array<int, string>
     */
    public function subdirs(): array
    {
        return self::SUBDIRS;
    }

    /**
     * @throws ControlPlaneException When the root overlaps a protected root or
     *                               a protected root lives inside the control root.
     */
    public function assertProtected(string $realRoot, LayoutMap $layout, ?string $operationId = null): void
    {
        // Resolve each protected root via nearest-existing-parent so a symlink
        // parent that lands under a web/mutable tree is visible to overlap
        // checks. Leaf symlinks are rejected by resolveForComparison.
        $protected = [];

        foreach ($layout->protectedRoots($operationId) as $root) {
            if ($root === '' || $root === '/') {
                continue;
            }

            $protected[] = $this->paths->resolveForComparison($root, 'protected root');
        }

        // Also keep authority outside the application code root.
        $protected[] = $this->paths->resolveForComparison(base_path(), 'application root');

        $realNormalized = $this->paths->normalize($realRoot);

        $this->paths->assertOutsideAll($realNormalized, $protected, 'control root');

        // And ensure no protected root is nested inside the control root, which
        // would mean the control root was placed above mutable data.
        foreach ($protected as $root) {
            if ($root !== '' && $this->paths->isInside($root, $realNormalized)) {
                throw new ControlPlaneException(
                    "Protected root lives inside the control root: {$root} is beneath {$realNormalized}",
                );
            }
        }
    }

    /**
     * @throws ControlPlaneException When the control root is too permissive and
     *                               cannot be tightened to 0700.
     */
    public function assertMode(string $realRoot): void
    {
        $current = @fileperms($realRoot);

        if ($current === false) {
            throw new ControlPlaneException('Unable to read control-root permissions: '.$realRoot);
        }

        $mode = $current & 0777;

        if ($mode === self::REQUIRED_MODE) {
            return;
        }

        // Attempt to tighten to 0700; fail closed if we cannot.
        if (! @chmod($realRoot, self::REQUIRED_MODE)) {
            throw new ControlPlaneException(
                'Control root must be mode 0700 (found '.sprintf('%04o', $mode).'): '.$realRoot,
            );
        }
    }

    /**
     * Resolve a control-root subdirectory by the fixed configured name and
     * revalidate it (symlink / escape) on every access. The names used here are
     * the same names ensure() creates and assertEntriesSafe() checks.
     */
    private function subdirPath(string $key, ?string $root = null): string
    {
        $base = $root ?? $this->configured();
        $name = $this->subdir($key);
        $path = $this->paths->joinContained($base, 'control-root subdirectory '.$name, $name);
        $containment = is_dir($base) ? (realpath($base) ?: null) : null;
        $this->paths->assertExistingEntrySafe($path, 'control-root subdirectory '.$name, $containment);

        return $path;
    }

    /**
     * Fixed subdirectory name for a control-root role. ensure(), assertEntriesSafe(),
     * and every accessor use this same map so names cannot drift. Config may only
     * restate the fixed name for a key; any other value is rejected.
     */
    private function subdir(string $key): string
    {
        $defaults = [
            'locks' => 'locks',
            'inbox' => 'inbox',
            'tokens' => 'tokens',
            'journal' => 'journal',
            'identities' => 'identities',
            'recovery' => 'recovery',
        ];

        if (! array_key_exists($key, $defaults)) {
            throw new ControlPlaneException("Unknown control-root subdirectory key: {$key}");
        }

        $expected = $defaults[$key];
        $configured = config('updater.v2.subdir.'.$key);
        $name = $configured === null ? $expected : (string) $configured;
        $this->paths->assertSafeSegment($name, 'control-root subdirectory config');

        if ($name !== $expected) {
            throw new ControlPlaneException(
                "Control-root subdirectory config for {$key} must be '{$expected}'; got {$name}.",
            );
        }

        return $name;
    }
}
